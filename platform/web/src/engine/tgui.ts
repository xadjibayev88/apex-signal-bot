// Telegram Mini App bezaklari (Aurora Obscura, 2026-12-21): sarlavha/fon rangi, «Orqaga» tugmasi va yengil tebranish.
// Telegram bo'lmasa (oddiy brauzer) hech narsa qilmaydi.
import { tr } from '../i18n';
import { uiSound } from './uisound';
import { useEffect, useRef } from 'react';
import { SKIN_BG, SKIN_EVENT, currentSkin } from './theme';

type Tg = {
  version?: string;
  isVersionAtLeast?: (v: string) => boolean;
  setHeaderColor?: (c: string) => void;
  setBackgroundColor?: (c: string) => void;
  BackButton?: { show: () => void; hide: () => void; onClick: (f: () => void) => void; offClick: (f: () => void) => void };
  showConfirm?: (msg: string, cb: (ok: boolean) => void) => void;
  HapticFeedback?: { selectionChanged?: () => void; notificationOccurred?: (s: 'success' | 'error') => void; impactOccurred?: (s: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void };
};

export const tg = (): Tg | null => {
  const w = (window as unknown as { Telegram?: { WebApp?: Tg & { initData?: string } } }).Telegram?.WebApp;
  return w && w.initData ? w : null;   // initData bo'sh — Telegram tashqarisida
};
const atLeast = (t: Tg, v: string) => { try { return !!t.isVersionAtLeast?.(v); } catch { return false; } };

type Haptic = 'select' | 'light' | 'medium' | 'success' | 'error';
let buzzedAt = 0;
let buzzedResult = false;

/** Yengil tebranish (faqat Telegram 6.1+ da). Umumiy bosish qatlami va sahifaning o'zi bir bosishga ikki marta tebratmaydi. */
export function haptic(kind: Haptic = 'select') {
  const t = tg();
  if (!t || !atLeast(t, '6.1')) return;
  const result = kind === 'success' || kind === 'error';
  const now = Date.now();
  if (now - buzzedAt < 60 && (!result || buzzedResult)) return;
  buzzedAt = now;
  buzzedResult = result;
  try {
    if (result) t.HapticFeedback?.notificationOccurred?.(kind);
    else if (kind === 'select') t.HapticFeedback?.selectionChanged?.();
    else t.HapticFeedback?.impactOccurred?.(kind);
  } catch { /* qo'llab-quvvatlanmasa — jim */ }
}

/** Muhim amal bajarildi yoki rad etildi: tebranish va ovoz birga. */
export const succeeded = () => { haptic('success'); uiSound('correct'); };
export const failed = () => { haptic('error'); uiSound('wrong'); };

/** Bosh bo'limdan boshqa joyda Telegram'ning «Orqaga» tugmasi ko'rinadi; ranglar fon bilan bir xil qilinadi. */
export function useTelegramChrome(canBack: boolean, onBack: () => void) {
  const back = useRef(onBack);
  back.current = onBack;
  useEffect(() => {
    const t = tg();
    if (!t || !atLeast(t, '6.1')) return;
    const paint = () => {
      const c = SKIN_BG[currentSkin()];
      try {
        t.setHeaderColor?.(c);
        t.setBackgroundColor?.(c);
      } catch { /* eski versiya */ }
    };
    paint();
    window.addEventListener(SKIN_EVENT, paint);
    return () => window.removeEventListener(SKIN_EVENT, paint);
  }, []);
  useEffect(() => {
    const t = tg();
    const bb = t && atLeast(t, '6.1') ? t.BackButton : undefined;
    if (!bb) return;
    const h = () => { haptic('light'); back.current(); };
    try {
      if (canBack) { bb.onClick(h); bb.show(); } else bb.hide();
    } catch { return; }
    return () => { try { bb.offClick(h); } catch { /* jim */ } };
  }, [canBack]);
}

/** Tasdiqlash oynasi: Telegram 6.2+ da o'zining oynasi, boshqa joyda brauzerniki. */
export function confirmAction(text: string): Promise<boolean> {
  const message = tr(text);
  const t = tg();
  if (t && atLeast(t, '6.2') && t.showConfirm) {
    return new Promise((res) => { try { t.showConfirm!(message, (ok) => res(!!ok)); } catch { res(window.confirm(message)); } });
  }
  return Promise.resolve(window.confirm(message));
}

/** Muhim ogohlantirish: Telegram oynasi yoki brauzer alert'i. */
export function alertUser(text: string): Promise<void> {
  const message = tr(text);
  const t = tg() as (ReturnType<typeof tg> & { showAlert?: (m: string, cb?: () => void) => void }) | undefined;
  if (t && atLeast(t, '6.2') && t.showAlert) {
    return new Promise((res) => { try { t.showAlert!(message, () => res()); } catch { window.alert(message); res(); } });
  }
  window.alert(message);
  return Promise.resolve();
}
