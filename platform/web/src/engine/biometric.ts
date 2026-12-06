// Barmoq izi / Face ID bilan ochish (egasi buyrug'i, 2026-12-06). WebAuthn platforma autentifikatori:
// telefonning o'z biometrik tekshiruvi (Touch ID, Face ID, Android barmoq izi yoki Windows Hello).
// Bu PIN qulfi kabi qurilma darajasidagi maxfiylik qulfi: biometrik ma'lumot hech qachon ilovaga kelmaydi,
// localStorage'da faqat shu qurilmada yaratilgan kalitning identifikatori turadi. PIN har doim zaxira yo'l.

const KEY = 'applock.bio.v1';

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

const challenge = () => crypto.getRandomValues(new Uint8Array(32));

/** Yoqish: telefon barmoq izi yoki yuzni so'raydi va shu qurilmaga kalit yaratadi. */
export async function enableBio(appName: string): Promise<true | string> {
  if (!(await bioAvailable())) return 'Bu qurilma yoki brauzer barmoq izi / Face ID ni qo‘llamaydi.';
  try {
    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge: challenge(),
        rp: { name: appName, id: location.hostname },
        user: { id: crypto.getRandomValues(new Uint8Array(16)), name: `${appName} qulfi`, displayName: `${appName} qulfi` },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
        timeout: 60_000,
        attestation: 'none',
      },
    })) as PublicKeyCredential | null;
    if (!cred) return 'Bekor qilindi.';
    localStorage.setItem(KEY, JSON.stringify({ id: b64u(cred.rawId) } satisfies BioRecord));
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
    const got = await navigator.credentials.get({
      publicKey: {
        challenge: challenge(),
        rpId: location.hostname,
        allowCredentials: [{ type: 'public-key', id: unb64u(r.id), transports: ['internal'] }],
        userVerification: 'required',
        timeout: 60_000,
      },
    });
    return got ? true : 'Bekor qilindi.';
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
