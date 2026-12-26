// Telegram Mini App bezaklari (Aurora Obscura, 2026-12-21): sarlavha/fon rangi, «Orqaga» tugmasi va yengil tebranish.
// Telegram bo'lmasa (oddiy brauzer) hech narsa qilmaydi.
import { tr } from '../i18n';
import { uiSound } from './uisound';
import { askGlass, tellGlass } from './dialog';
import { useEffect, useRef } from 'react';
import { SKIN_BG, SKIN_EVENT, currentSkin } from './theme';

type Tg = {
  version?: string;
  isVersionAtLeast?: (v: string) => boolean;
  setHeaderColor?: (c: string) => void;
  setBackgroundColor?: (c: string) => void;
  BackButton?: { show: () => void; hide: () => void; onClick: (f: () => void) => void; offClick: (f: () => void) => void };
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

const CHROME_AFTER_MS = { dark: 380, light: 760 } as const;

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
    // Rejim silliq almashayotganda Telegram panellari ham yorug'lik o'rtasiga yetganda o'zgaradi
    const later = () => { window.setTimeout(paint, document.documentElement.dataset.reveal ? CHROME_AFTER_MS[currentSkin()] : 0); };
    paint();
    window.addEventListener(SKIN_EVENT, later);
    return () => window.removeEventListener(SKIN_EVENT, later);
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

/** Tasdiqlash: ilovaning o'z shisha oynasi (hamma joyda bir xil, engine/dialog.ts). */
export function confirmAction(text: string): Promise<boolean> {
  return askGlass(tr(text));
}

/** Muhim ogohlantirish: shu oynaning bitta tugmali ko'rinishi. */
export function alertUser(text: string): Promise<void> {
  return tellGlass(tr(text));
}
