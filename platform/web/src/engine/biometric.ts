// Barmoq izi / Face ID bilan ochish. WebAuthn: maxfiy kalit telefonning o'zida qoladi, serverda faqat ochiq kalit turadi.
// Qulfni SERVER ochadi — bir martalik challenge imzosini tekshirib (app/applock.py). PIN har doim zaxira yo'l.
import { accountApi } from '../state/account';

const KEY = 'applock.bio.v2';

interface BioRecord { id: string }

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
    if (typeof window === 'undefined' || !window.PublicKeyCredential || !navigator.credentials) return false;
    if (!window.isSecureContext) return false;
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

/** Qurilma turiga qarab tugma nomi. */
export function bioLabel(): string {
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua)) return 'Face ID / Touch ID';
  if (/Macintosh/.test(ua)) return 'Touch ID';
  if (/Windows/.test(ua)) return 'Windows Hello';
  return 'Barmoq izi / Face ID';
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
export async function verifyBio(): Promise<true | string> {
  const r = read();
  if (!r) return 'Barmoq izi yoqilmagan.';
  try {
    const got = (await navigator.credentials.get({
      publicKey: {
        challenge: await challenge(),
        rpId: location.hostname,
        allowCredentials: [{ type: 'public-key', id: unb64u(r.id), transports: ['internal'] }],
        userVerification: 'required',
        timeout: 60_000,
      },
    })) as PublicKeyCredential | null;
    if (!got) return 'Bekor qilindi.';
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
