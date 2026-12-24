// Hisob holati: foydalanuvchi, obuna (Super), Google sozlamasi va progressni server bilan sinxronlash.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { tgInitData, tgWebApp } from '../engine/telegram';
import { tgUserId } from '../engine/launch';
import { clearPrivate } from './data';

export interface AccountUser {
  id: string;
  email: string | null;
  name: string;
  avatar: string | null;
  provider: 'email' | 'google' | 'telegram';
}

export type PlanId = 'month' | 'quarter' | 'year';
export interface PayCard { number: string; owner: string; bank: string }
export interface BillingInfo {
  plans: { id: PlanId; name: string; label?: string; uzs: number; usd: number; oldUsd?: number | null; oldUzs?: number; days: number; period: string; perMonth: number; save: number }[];
  providers: ('payme' | 'click' | 'paynet' | 'card' | 'visa' | 'visauzs' | 'usdt_trc20' | 'usdt_bep20')[];
  usdt?: { trc20?: string; bep20?: string };
  anchor?: { label: string; uzs: number };
  /** Narx oshishigacha (ms, epoch) — taymer uchun; oshgandan keyin null. */
  hike?: { at: number; factor: number } | null;
  usdRate?: number;
  card?: PayCard | null;
  visa?: PayCard | null;
  visauzs?: PayCard | null;
  /** Telegram to'lov boti ulangan bo'lsa true. */
  telegram?: boolean;
}

interface Me {
  user: AccountUser | null;
  plan: 'free' | PlanId;
  /** Ilova egasi / sinovchi (ADMIN_EMAILS). */
  admin?: boolean;
  expiresAt: number | null;
  googleClientId: string | null;
  auth?: { appleClientId: string | null; facebookAppId: string | null; telegramBot: string | null; telegramBotId?: number | null };
  billing: BillingInfo;
  telegram?: { id?: number | null; linked: boolean; notify: boolean };
  /** virtual — server birjaga real buyurtma yubormaydi. */
  mode?: 'virtual' | 'live';
  /** Serverdagi ilova qulfi. */
  pin?: { set: boolean; len?: number; locked: boolean; recovery: 'telegram' | 'password' | null };
}

interface AccountCtx {
  me: Me;
  loaded: boolean;
  /** /me kamida bir marta haqiqatan javob berdi (oflayn ochilish emas). */
  known: boolean;
  online: boolean;
  premium: boolean;
  refresh: () => Promise<void>;
  /** Pull-to-refresh: hisob holatini yangilaydi va serverdagi progressni oladi (kirgan bo'lsa). */
  sync: () => Promise<void>;
  signIn: (kind: 'login' | 'register', email: string, password: string, name?: string) => Promise<string | null>;
  signInGoogle: (credential: string) => Promise<string | null>;
  /** Facebook / Apple / Telegram: tayyor payload server yo'liga yuboriladi. */
  signInSocial: (provider: 'facebook' | 'apple' | 'telegram', payload: Record<string, unknown>) => Promise<string | null>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<boolean>;
}

const EMPTY: Me = { user: null, plan: 'free', expiresAt: null, googleClientId: null, billing: { plans: [], providers: [] } };
const Ctx = createContext<AccountCtx | null>(null);

async function api<T>(path: string, init?: RequestInit): Promise<{ ok: boolean; status: number; body: T }> {
  try {
    const res = await fetch(`./api/${path}`, {
      credentials: 'include',
      ...init,
      headers: { ...(init?.body ? { 'content-type': 'application/json' } : {}), ...init?.headers },
    });
    const body = (await res.json().catch(() => ({}))) as T;
    if (res.status === 423) window.dispatchEvent(new Event('apex:locked')); // server qulfladi — PIN ekrani
    return { ok: res.ok, status: res.status, body };
  } catch {
    return { ok: false, status: 0, body: {} as T };
  }
}

export function AccountProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me>(EMPTY);
  const [loaded, setLoaded] = useState(false);
  const [known, setKnown] = useState(false);
  const [online, setOnline] = useState(true);

  const refresh = useCallback(async () => {
    const r = await api<Me>('me');
    setOnline(r.status !== 0);
    if (r.ok) { setMe({ ...EMPTY, ...r.body }); setKnown(true); }
    setLoaded(true);
  }, []);

  useEffect(() => {
    void (async () => {
      await refresh();
      // Telegram ichida (Mini App) ochilgan bo'lsa — Telegram hisobi bilan avtomatik kirish.
      const initData = tgInitData();
      if (!initData) return;
      // Telegram skripti yuklangach — «tayyor» va to'liq ekran (kutib o'tirmaymiz).
      const sdk = () => {
        const tg = tgWebApp();
        if (!tg?.ready) return false;
        tg.ready();
        tg.expand?.();
        return true;
      };
      if (!sdk()) {
        let n = 0;
        const t = window.setInterval(() => (sdk() || ++n > 40) && clearInterval(t), 250);
      }
      const me0 = await api<Me>('me');
      // Bitta telefonda ikkita Telegram hisobi bo'lsa cookie umumiy: ochgan odam boshqasining hisobini ko'rib qolmasin.
      const mine = tgUserId(initData), linked = me0.body.telegram?.id;
      const other = !!me0.body.user && !!mine && !!linked && linked !== mine;
      if (other) { clearPrivate(); setMe(EMPTY); }
      if (me0.ok && (!me0.body.user || other)) {
        const r = await api('auth/telegram', { method: 'POST', body: JSON.stringify({ initData }) });
        // Almashganda sahifa qaytadan ochiladi: yo'lda qolgan so'rovlar eski cookie'ni qaytarib qo'ymasin, ekranda begona ma'lumot qolmasin.
        if (r.ok && other) { location.reload(); return; }
        if (r.ok || other) await refresh();
      }
    })();
  }, [refresh]);

  const uid = me.user?.id ?? null;
  const lastUid = useRef<string | null>(null);
  useEffect(() => {
    if (lastUid.current && lastUid.current !== uid) clearPrivate();
    lastUid.current = uid;
  }, [uid]);

  const afterAuth = async (r: { ok: boolean; status: number; body: { message?: string } }) => {
    if (!r.ok) return r.body.message ?? (r.status === 0 ? "Internetga ulanib bo'lmadi" : 'Xatolik yuz berdi');
    await refresh();
    return null;
  };

  const signIn = useCallback(
    async (kind: 'login' | 'register', email: string, password: string, name?: string) =>
      afterAuth(await api<{ message?: string }>(`auth/${kind}`, { method: 'POST', body: JSON.stringify({ email, password, name }) })),
    [refresh], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const signInGoogle = useCallback(
    async (credential: string) => afterAuth(await api<{ message?: string }>('auth/google', { method: 'POST', body: JSON.stringify({ credential }) })),
    [refresh], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const signInSocial = useCallback(
    async (provider: 'facebook' | 'apple' | 'telegram', payload: Record<string, unknown>) =>
      afterAuth(await api<{ message?: string }>(`auth/${provider}`, { method: 'POST', body: JSON.stringify(payload) })),
    [refresh], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const signOut = useCallback(async () => {
    await api('auth/logout', { method: 'POST' });
    try {
      (window as unknown as { google?: { accounts?: { id?: { disableAutoSelect?: () => void } } } }).google?.accounts?.id?.disableAutoSelect?.();
    } catch {
      /* e'tiborsiz */
    }
    await refresh();
  }, [refresh]);
  const deleteAccount = useCallback(async () => {
    const r = await api('account', { method: 'DELETE' });
    await refresh();
    return r.ok;
  }, [refresh]);

  useEffect(() => {
    const t = window.setInterval(() => document.visibilityState === 'visible' && void refresh(), 60_000);
    const on = () => document.visibilityState === 'visible' && void refresh();
    document.addEventListener('visibilitychange', on);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', on);
    };
  }, [refresh]);

  const premium = me.plan !== 'free' && (!me.expiresAt || me.expiresAt > Date.now());
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('apex:premium', { detail: premium }));
  }, [premium]);

  const sync = useCallback(async () => {
    await refresh();
    window.dispatchEvent(new Event('apex:sync'));
  }, [refresh]);

  return <Ctx.Provider value={{ me, loaded, known, online, premium, refresh, sync, signIn, signInGoogle, signInSocial, signOut, deleteAccount }}>{children}</Ctx.Provider>;
}

export function useAccount(): AccountCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('AccountProvider topilmadi');
  return c;
}

export const accountApi = api;
