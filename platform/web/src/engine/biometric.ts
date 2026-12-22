// Barmoq izi / Face ID bilan ochish. Telegram ichida — Telegram'ning o'z biometriyasi (7.2+): serverdan kelgan token telefonning
// himoyalangan xotirasida turadi va faqat barmoq izi / yuz tasdiqlangach qaytadi. Brauzerda — WebAuthn: maxfiy kalit telefonning o'zida qoladi, serverda faqat ochiq kalit turadi.
// Qulfni SERVER ochadi — bir martalik challenge imzosini tekshirib (app/applock.py). PIN har doim zaxira yo'l.
import { tr } from '../i18n';
import { accountApi } from '../state/account';

const KEY = 'applock.bio.v2';

const BIO_WAIT_MS = 12_000;

interface BioRecord { id: string; tg?: boolean; kind?: string }

interface TgBio {
  isInited: boolean; isBiometricAvailable: boolean; biometricType: string; isAccessRequested: boolean; isAccessGranted: boolean; isBiometricTokenSaved: boolean;
  init: (cb?: () => void) => void;
  requestAccess: (p: { reason?: string }, cb: (ok: boolean) => void) => void;
  authenticate: (p: { reason?: string }, cb: (ok: boolean, token?: string) => void) => void;
  updateBiometricToken: (token: string, cb?: (ok: boolean) => void) => void;
  openSettings: () => void;
}
let kind = '';   // Telegram aytgan tur: 'face' | 'finger' | 'unknown'

/** Telegram biometriyasi tayyor bo'lsa — o'zi, aks holda null (brauzer, eski Telegram yoki datchik yo'q). */
async function tgBio(): Promise<TgBio | null> {
  const w = (window as unknown as { Telegram?: { WebApp?: { initData?: string; platform?: string; isVersionAtLeast?: (v: string) => boolean; BiometricManager?: TgBio } } }).Telegram?.WebApp;
  const m = w && (w.initData || (w.platform && w.platform !== 'unknown')) && w.isVersionAtLeast?.('7.2') ? w.BiometricManager : undefined;
  if (!m) return null;
  if (!m.isInited) await new Promise<void>((ok) => { const t = window.setTimeout(ok, 2500); try { m.init(() => { clearTimeout(t); ok(); }); } catch { ok(); } });
  kind = m.biometricType || '';
  return m.isInited && m.isBiometricAvailable ? m : null;
}

const b64u = (buf: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

function read(): BioRecord | null {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) || 'null') as BioRecord | null;
    return r && typeof r.id === 'string' ? r : null;
  } catch {
    return null;
  }
}

export function bioEnabled(): boolean {
  return read() !== null;
}

export function disableBio(): void {
  const r = read();
  if (r?.tg) void tgBio().then((m) => m?.isAccessGranted && m.updateBiometricToken(''));
  if (r) void post('bio/off', { id: r.id });
  forgetBio();
}

/** Faqat shu qurilmadagi belgini o'chiradi. */
export function forgetBio(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* saqlash bloklangan */
  }
}

/** Qurilmada barmoq izi / Face ID (foydalanuvchini tekshiruvchi platforma autentifikatori) bormi. */
export async function bioAvailable(): Promise<boolean> {
  try {
    if (await tgBio()) return true;
    if (typeof window === 'undefined' || !window.PublicKeyCredential || !navigator.credentials) return false;
    if (!window.isSecureContext) return false;
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

/** Qurilma turiga qarab tugma nomi. */
/** Shu qurilmadagi kalit (boshqa kirishlar yopilganda saqlab qolinadi). */
export const bioId = () => read()?.id ?? '';
export function bioLabel(): string {
  kind ||= read()?.kind ?? '';   // qulf ekranida Telegram hali javob bermagan bo'lishi mumkin
  if (kind === 'face') return 'Face ID';
  if (kind === 'finger') return 'Barmoq izi';
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua)) return 'Face ID / Touch ID';
  if (/Macintosh/.test(ua)) return 'Touch ID';
  if (/Windows/.test(ua)) return 'Windows Hello';
  return 'Barmoq izi / Face ID';
}

export function bioFace(): boolean {
  kind ||= read()?.kind ?? '';
  return kind === 'face' || (kind !== 'finger' && /iPhone|iPad/.test(navigator.userAgent));
}

async function challenge(): Promise<Uint8Array> {
  const r = await accountApi<{ challenge?: string }>('bio/challenge', { method: 'POST', body: '{}' });
  if (!r.body.challenge) throw new Error('challenge');
  return unb64u(r.body.challenge);
}

const post = (path: string, body: Record<string, string>) =>
  accountApi<{ message?: string }>(path, { method: 'POST', body: JSON.stringify(body) });

/** Yoqish: telefon barmoq izi yoki yuzni so'raydi va shu qurilmaga kalit yaratadi. */
export async function enableBio(appName: string, pin: string): Promise<true | string> {
  const m = await tgBio();
  if (m) {
    try {
      if (!m.isAccessGranted) {
        const ok = await new Promise<boolean>((res) => m.requestAccess({ reason: tr(`${appName} ilovasini tez va xavfsiz ochish uchun`) }, res));
        if (!ok) return "Ruxsat berilmadi. Telegram'da bot sozlamalaridan biometriyaga ruxsat berib, qayta urining.";
      }
      const r = await accountApi<{ message?: string; id?: string; token?: string }>('bio/tg', { method: 'POST', body: JSON.stringify({ current: pin }) });
      if (!r.ok || !r.body.id || !r.body.token) return r.body.message ?? 'Yoqib bo‘lmadi.';
      const saved = await new Promise<boolean>((res) => m.updateBiometricToken(r.body.token!, res));
      if (!saved) { void post('bio/off', { id: r.body.id }); return 'Telefon kalitni saqlamadi. Qayta urining.'; }
      localStorage.setItem(KEY, JSON.stringify({ id: r.body.id, tg: true, kind } satisfies BioRecord));
      return true;
    } catch (e) {
      return errText(e);
    }
  }
  if (!(await bioAvailable())) return 'Bu qurilma yoki brauzer barmoq izi / Face ID ni qo‘llamaydi.';
  try {
    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge: await challenge(),
        rp: { name: appName, id: location.hostname },
        user: { id: crypto.getRandomValues(new Uint8Array(16)), name: `${appName} qulfi`, displayName: `${appName} qulfi` },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
        timeout: 60_000,
        attestation: 'none',
      },
    })) as PublicKeyCredential | null;
    if (!cred) return 'Bekor qilindi.';
    const res = cred.response as AuthenticatorAttestationResponse;
    const key = res.getPublicKey?.();
    if (!key) return 'Bu brauzer barmoq izi kalitini bera olmaydi.';
    const id = b64u(cred.rawId);
    const r = await post('bio', { current: pin, id, key: b64u(key), client: b64u(res.clientDataJSON) });
    if (!r.ok) return r.body.message ?? 'Yoqib bo‘lmadi.';
    localStorage.setItem(KEY, JSON.stringify({ id } satisfies BioRecord));
    return true;
  } catch (e) {
    return errText(e);
  }
}

/** Qulfni ochish: true — tekshiruv o'tdi; aks holda sabab matni. */
export async function verifyBio(alive: () => boolean = () => true): Promise<true | string> {
  const r = read();
  if (!r) return 'Barmoq izi yoqilmagan.';
  try {
    if (r.tg) {
      // Sekin internetda telegram.org skripti ekrandan ancha keyin yuklanadi: datchik javob berguncha kutamiz (PIN shu payt ham ishlaydi).
      const until = Date.now() + BIO_WAIT_MS;
      let m = await tgBio();
      while (!m && alive() && Date.now() < until) { await new Promise((ok) => setTimeout(ok, 400)); m = await tgBio(); }
      if (!alive()) return '';   // shu orada PIN bilan ochildi: ortiqcha barmoq izi oynasi chiqmasin
      if (!m) return 'Telegram barmoq izi bilan bog‘lanmadi. PIN bilan kiring yoki belgini qayta bosing.';
      if (!m.isAccessGranted) return 'Telegram bot sozlamalarida biometriyaga ruxsat bering.';
      const token = await new Promise<string | null>((res) => m.authenticate({ reason: tr('ApexTrader ilovasini ochish') }, (ok, t) => res(ok ? t ?? '' : null)));
      if (token === null) return 'Bekor qilindi. PIN bilan kiring yoki qayta urining.';
      if (!alive()) return '';
      const v = await post('bio/verify', { id: r.id, token });
      if (v.status === 403) forgetBio();   // serverda kalit almashgan: PIN bilan ochilgach qayta yoqiladi
      return v.ok ? true : v.body.message ?? 'Tekshirib bo‘lmadi. PIN bilan kiring.';
    }
    const ch = await challenge();
    if (!alive()) return '';
    const got = (await navigator.credentials.get({
      publicKey: {
        challenge: ch,
        rpId: location.hostname,
        allowCredentials: [{ type: 'public-key', id: unb64u(r.id), transports: ['internal'] }],
        userVerification: 'required',
        timeout: 60_000,
      },
    })) as PublicKeyCredential | null;
    if (!got) return 'Bekor qilindi.';
    if (!alive()) return '';
    const a = got.response as AuthenticatorAssertionResponse;
    const v = await post('bio/verify', { id: r.id, client: b64u(a.clientDataJSON), data: b64u(a.authenticatorData), sig: b64u(a.signature) });
    return v.ok ? true : v.body.message ?? 'Tekshirib bo‘lmadi — PIN bilan kiring.';
  } catch (e) {
    return errText(e);
  }
}

function errText(e: unknown): string {
  const n = (e as { name?: string })?.name;
  if (n === 'NotAllowedError' || n === 'AbortError') return 'Bekor qilindi — PIN bilan kiring yoki qayta urining.';
  if (n === 'InvalidStateError') return 'Bu qurilmada allaqachon yoqilgan.';
  if (n === 'SecurityError') return 'Xavfsizlik sababli ruxsat berilmadi.';
  return 'Tekshirib bo‘lmadi — PIN bilan kiring.';
}
