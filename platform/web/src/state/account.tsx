// Hisob holati: foydalanuvchi, obuna (Super), Google sozlamasi va progressni server bilan sinxronlash.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { inTgShell, mayHop, reopenAsMain, tgInitData, tgWebApp, wentOut } from '../engine/telegram';
import { launchPage, tgUserId } from '../engine/launch';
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
  /** `telegramApp` — botda asosiy Mini App yoqilgan: t.me/<bot>?startapp havolasi ilovani hisob bilan ochadi. */
  auth?: { appleClientId: string | null; facebookAppId: string | null; telegramBot: string | null; telegramBotId?: number | null; telegramApp?: boolean };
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
  refresh: () => Promise<Me | null>;
  /** Pull-to-refresh: hisob holatini yangilaydi va serverdagi progressni oladi (kirgan bo'lsa). */
  sync: () => Promise<void>;
  signIn: (kind: 'login' | 'register', email: string, password: string, name?: string) => Promise<string | null>;
  signInGoogle: (credential: string) => Promise<string | null>;
  /** Facebook / Apple / Telegram: tayyor payload server yo'liga yuboriladi. */
  signInSocial: (provider: 'facebook' | 'apple' | 'telegram', payload: Record<string, unknown>) => Promise<string | null>;
  /** Telegram ichida, lekin hisob noma'lum: ilovani bot orqali qayta ochadi va kirishni kutadi. false — bo'lmadi. */
  rejoin: () => Promise<boolean>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<boolean>;
}

/** Telegram skriptini kutish (250 ms lik qadam) va yangi oynada kirilishini kutish (soniya). */
const SDK_WAIT = 24, JOIN_WAIT_S = 14;
const sleep = (ms: number) => new Promise<void>((ok) => { window.setTimeout(ok, ms); });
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
  const meRef = useRef(me);
  meRef.current = me;
  const [loaded, setLoaded] = useState(false);
  const [known, setKnown] = useState(false);
  const [online, setOnline] = useState(true);

  const refresh = useCallback(async (): Promise<Me | null> => {
    const r = await api<Me>('me');
    setOnline(r.status !== 0);
    if (r.ok) { setMe({ ...EMPTY, ...r.body }); setKnown(true); }
    setLoaded(true);
    return r.ok ? r.body : null;
  }, []);

  /** Yangi oyna ochiladi va kiradi; cookie umumiy, shuning uchun eski oyna kirilganini ko'rib o'zi yopiladi. Yangisi ochilmasa eskisi ishlayveradi. */
  const rejoin = useCallback(async () => {
    const bot = meRef.current.auth?.telegramBot;
    for (let i = 0; i < SDK_WAIT && !tgWebApp()?.openTelegramLink; i++) await sleep(250);
    if (!bot || !reopenAsMain(bot, launchPage(/^#\/(\w+)/.exec(location.hash)?.[1]) ?? 'signals')) return false;
    for (let i = 0; i < JOIN_WAIT_S; i++) {
      await sleep(1000);
      const now = await api<Me>('me');
      if (!now.ok || !now.body.user) continue;
      await refresh();
      window.setTimeout(() => tgWebApp()?.close?.(), 400);
      return true;
    }
    return false;
  }, [refresh]);

  useEffect(() => {
    void (async () => {
      const first = await refresh();
      // Telegram ichida (Mini App) ochilgan bo'lsa — Telegram hisobi bilan avtomatik kirish.
      const initData = tgInitData();
      if (!initData) {
        // Botning pastki klaviatura tugmasidan ochilgan: Telegram hisobni aytmagan. Kirilmagan bo'lsa ilova o'zini bir marta qayta ochadi.
        if (first && !first.user && first.auth?.telegramApp && inTgShell() && !wentOut() && mayHop()) { meRef.current = first; void rejoin(); }
        return;
      }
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
      if (!first) return;
      // Bitta telefonda ikkita Telegram hisobi bo'lsa cookie umumiy: ochgan odam boshqasining hisobini ko'rib qolmasin.
      const mine = tgUserId(initData), linked = first.telegram?.id;
      const other = !!first.user && !!mine && !!linked && linked !== mine;
      if (other) { clearPrivate(); setMe(EMPTY); }
      if (other || (!first.user && !wentOut())) {
        const r = await api('auth/telegram', { method: 'POST', body: JSON.stringify({ initData }) });
        // Almashganda sahifa qaytadan ochiladi: yo'lda qolgan so'rovlar eski cookie'ni qaytarib qo'ymasin, ekranda begona ma'lumot qolmasin.
        if (r.ok && other) { location.reload(); return; }
        if (r.ok || other) await refresh();
      }
    })();
  }, [refresh, rejoin]);

  const uid = me.user?.id ?? null;
  const lastUid = useRef<string | null>(null);
  useEffect(() => {
    if (lastUid.current && lastUid.current !== uid) clearPrivate();
    lastUid.current = uid;
  }, [uid]);

  const afterAuth = async (r: { ok: boolean; status: number; body: { message?: string } }) => {
    if (!r.ok) return r.body.message ?? (r.status === 0 ? "Internetga ulanib bo'lmadi" : 'Xatolik yuz berdi');
    wentOut(false);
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
    wentOut(true);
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

  return <Ctx.Provider value={{ me, loaded, known, online, premium, refresh, sync, signIn, signInGoogle, signInSocial, rejoin, signOut, deleteAccount }}>{children}</Ctx.Provider>;
}

export function useAccount(): AccountCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('AccountProvider topilmadi');
  return c;
}

export const accountApi = api;
