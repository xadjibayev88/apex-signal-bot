// Kirish / ro'yxatdan o'tish: Google, email + parol, yoki mehmon sifatida davom etish.
import { useEffect, useRef, useState } from 'react';
import { useAccount } from '../state/account';
import { SocialLogin } from '../components/SocialLogin';
import { uiMotionAllowed as motionAllowed } from '../engine/motion';
import { createPortal } from 'react-dom';
import { Ic } from '../components/Icons';
import { AuroraSky, type SkyPhase } from '../components/AuroraSky';
import './aurora-login.css';

type GoogleId = {
  initialize: (o: { client_id: string; callback: (r: { credential: string }) => void; ux_mode?: string; auto_select?: boolean; itp_support?: boolean }) => void;
  renderButton: (el: HTMLElement, o: Record<string, unknown>) => void;
};
type AndroidAuth = { googleSignIn: (requestId: string, clientId: string) => void };
declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleId } };
    AndroidAuth?: AndroidAuth;
    __salutAuthResolve?: (id: string, token: string) => void;
    __salutAuthReject?: (id: string, message: string) => void;
  }
}

let gisPromise: Promise<void> | null = null;
function loadGis(): Promise<void> {
  gisPromise ??= new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) return resolve();
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      gisPromise = null;
      reject(new Error('gis'));
    };
    document.head.appendChild(s);
  });
  return gisPromise;
}

/** Android ilovada: telefondagi Google hisobidan (Credential Manager) ID token. */
function androidGoogle(clientId: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const id = String(Date.now());
    window.__salutAuthResolve = (rid, token) => rid === id && resolve(token);
    window.__salutAuthReject = (rid, message) => rid === id && reject(new Error(message));
    window.AndroidAuth!.googleSignIn(id, clientId);
  });
}

const Icon = {
  user: <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="8" r="3.6" /><path d="M4.8 20c.9-3.6 3.7-5.6 7.2-5.6s6.3 2 7.2 5.6" /></svg>,
  mail: <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><rect x="3.5" y="5.5" width="17" height="13" rx="2.5" /><path d="m4.5 7 7.5 6 7.5-6" /></svg>,
  lock: <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><rect x="5" y="10.5" width="14" height="10" rx="2.5" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" /></svg>,
  eye: <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.8" /></svg>,
  eyeOff: <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3 3l18 18M10.6 5.6A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-3.2 3.9M6.4 6.9C3.9 8.6 2.5 12 2.5 12S6 18.5 12 18.5c1.6 0 3-.4 4.2-1" /></svg>,
  arrow: <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>,
};

type Field = 'name' | 'email' | 'pass' | null;

/**
 * To'liq ekranli kirish / ro'yxatdan o'tish. Tepada jonli Vivi bilan gradient panel, pastda forma;
 * rejim almashganda panel sirpanib qarama-qarshi tomonga o'tadi (videodagi «sliding panel», vertikal).
 * Ochiq turganda pastki va yuqori menyular ko'rinmaydi (portal + to'liq qoplama), sahifa bir ekranga sig'adi.
 */
export function AuthScreen({ initial = 'register', onDone, onSkip, title }: { initial?: 'login' | 'register'; onDone: () => void; onSkip?: () => void; title?: string; backdrop?: boolean }) {
  const { me, signIn, signInGoogle } = useAccount();
  const [mode, setMode] = useState(initial);
  const [agree] = useState(true);
  const agreeRef = useRef(false);
  agreeRef.current = agree;
  const modeRef = useRef(initial);
  modeRef.current = mode;
  const [showPass, setShowPass] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setErrorRaw] = useState<string | null>(null);
  const [phase, setPhase] = useState<SkyPhase>('idle');
  const [shake, setShake] = useState(0);
  const phaseTimer = useRef(0);
  /** Xato: osmon qizaradi, karta silkinadi, so'ng yana yashil. */
  const setError = (m: string | null) => {
    setErrorRaw(m);
    if (!m) return;
    setPhase('error');
    setShake((n) => n + 1);
    clearTimeout(phaseTimer.current);
    phaseTimer.current = window.setTimeout(() => setPhase((p) => (p === 'error' ? 'idle' : p)), 1700);
  };
  const [, setFocus] = useState<Field>(null);
  const [done, setDone] = useState(false);
  const gBtn = useRef<HTMLDivElement>(null);
  const timers = useRef<number[]>([]);
  useEffect(() => () => (timers.current.forEach(clearTimeout), clearTimeout(phaseTimer.current)), []);
  const clientId = me.googleClientId;
  const native = !!window.AndroidAuth;
  const login = mode === 'login';

  // Ochiq turganda orqadagi sahifa aylanmasin.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.classList.add('auth-open');
    return () => {
      document.body.style.overflow = prev;
      document.documentElement.classList.remove('auth-open');
    };
  }, []);

  /** To'g'ri parol: aurora ekranni bosadi, karta zarrachalarga sochiladi, so'ng salomlashuv. */
  const finish = () => {
    clearTimeout(phaseTimer.current);
    setErrorRaw(null);
    setPhase('flood');
    setDone(true);
    timers.current.push(window.setTimeout(onDone, motionAllowed() ? 3600 : 0));
  };

  const switchMode = () => {
    setErrorRaw(null);
    setMode(login ? 'register' : 'login');
  };

  useEffect(() => {
    if (!clientId || native) return;
    let alive = true;
    loadGis()
      .then(() => {
        if (!alive || !gBtn.current || !window.google?.accounts?.id) return;
        window.google.accounts.id.initialize({
          client_id: clientId,
          itp_support: true,
          callback: async (r) => {
            setBusy(true);
            const err = await signInGoogle(r.credential);
            setBusy(false);
            if (err) setError(err);
            else finish();
          },
        });
        window.google.accounts.id.renderButton(gBtn.current, { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', width: Math.min(360, gBtn.current.clientWidth || 320), locale: 'uz' });
      })
      .catch(() => alive && setError("Google bilan kirish yuklanmadi — email orqali kiring"));
    return () => {
      alive = false;
    };
  }, [clientId, native, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const nativeGoogle = async () => {
    if (!clientId) return;
    setBusy(true);
    setError(null);
    try {
      const token = await androidGoogle(clientId);
      const err = await signInGoogle(token);
      if (err) setError(err);
      else finish();
    } catch (e) {
      if (!/cancel/i.test(String((e as Error).message))) setError('Google bilan kirib bo\'lmadi — email orqali urinib ko\'ring');
    } finally {
      setBusy(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!login && !agree) {
      setError("Ro'yxatdan o'tish uchun Foydalanish shartlari va savdo xavfi haqidagi ogohlantirishga rozilik bering.");
      return;
    }
    setBusy(true);
    setError(null);
    const err = await signIn(mode, email, password, name);
    setBusy(false);
    if (err) setError(err);
    else finish();
  };

  const hasSocial = !!(clientId || me.auth?.facebookAppId || me.auth?.appleClientId || me.auth?.telegramBot);
  const locked = !login && !agree;
  const firstName = (me.user?.name || name || '').trim().split(/\s+/)[0];
  // Karta sochilganda zarrachalar (bir marta yaratiladi).
  const bits = useRef(
    Array.from({ length: 70 }, () => ({
      x: Math.random() * 100,
      y: Math.random() * 100,
      dx: (Math.random() - 0.5) * 260,
      dy: -60 - Math.random() * 260,
      d: Math.random() * 0.35,
      s: 2 + Math.random() * 4,
    })),
  ).current;
  return createPortal(
    <div className={`aur ${done ? 'is-done' : ''} is-${phase}`} role="dialog" aria-modal="true" aria-label={login ? 'Kirish' : "Ro'yxatdan o'tish"}>
      <AuroraSky phase={phase} />
      <header className="aur-top">
        <span className="aur-brand">APEXTRADER</span>
        {onSkip && !done && (
          <button type="button" className="aur-close" onClick={onSkip} aria-label="Yopish">
            <Ic name="close" size={16} />
          </button>
        )}
      </header>

      <main className="aur-stage">
        <div className="aur-card-wrap">
          <section className={`aur-card ${shake ? 'shake-' + (shake % 2) : ''}`} key={mode}>
            <img className="aur-logo" src="./apex-badge.svg" alt="" width={36} height={36} />
            <h1>{login ? 'Xush kelibsiz' : title ?? 'Profil yarating'}</h1>
            <p className="aur-sub">{login ? "Signallar osmonini ochish uchun hisobingizga kiring." : 'Bir daqiqada hisob oching va signallarni oling.'}</p>

            <form onSubmit={submit} className="aur-fields">
              {!login && (
                <label className="aur-field">
                  <span>Ism</span>
                  <input placeholder="Ismingiz" autoComplete="given-name" value={name} maxLength={40} onFocus={() => setFocus('name')} onBlur={() => setFocus(null)} onChange={(e) => setName(e.target.value)} />
                </label>
              )}
              <label className="aur-field">
                <span>Email</span>
                <input type="email" placeholder="siz@example.com" autoComplete="email" required value={email} onFocus={() => setFocus('email')} onBlur={() => setFocus(null)} onChange={(e) => setEmail(e.target.value)} />
              </label>
              <label className="aur-field">
                <span>Parol</span>
                <div className="aur-pass">
                  <input
                    type={showPass ? 'text' : 'password'}
                    placeholder={login ? '••••••••' : 'Kamida 8 ta belgi'}
                    autoComplete={login ? 'current-password' : 'new-password'}
                    required
                    minLength={login ? 1 : 8}
                    value={password}
                    onFocus={() => setFocus('pass')}
                    onBlur={() => setFocus(null)}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button type="button" className="aur-eye" aria-label={showPass ? 'Parolni yashirish' : "Parolni ko'rsatish"} onClick={() => setShowPass((v) => !v)}>
                    {showPass ? Icon.eyeOff : Icon.eye}
                  </button>
                </div>
              </label>
              {error && <p className="aur-error" role="alert">{error}</p>}
              <button type="submit" className="aur-submit" disabled={busy || locked || done}>
                {busy ? 'Kuting…' : login ? 'Kirish' : 'Profil yaratish'}
              </button>
            </form>

            {hasSocial && (
              <>
                <div className="aur-or"><span>yoki</span></div>
                <div className="aur-social">
                  {clientId &&
                    (native ? (
                      <button type="button" className="ga-social-btn" disabled={busy} onClick={nativeGoogle}>
                        <span className="g-logo">G</span> Google
                      </button>
                    ) : (
                      <div className="ga-slot gis-wrap" ref={gBtn} />
                    ))}
                  <SocialLogin onDone={finish} onError={setError} />
                </div>
              </>
            )}

            <p className="aur-switch">
              {login ? "Hisobingiz yo'qmi?" : 'Hisobingiz bormi?'}{' '}
              <button type="button" onClick={switchMode} disabled={busy || done}>
                {login ? "Ro'yxatdan o'tish" : 'Kirish'}
              </button>
              {onSkip && (
                <>
                  <i aria-hidden="true">·</i>
                  <button type="button" onClick={onSkip}>Keyinroq</button>
                </>
              )}
            </p>
          </section>
          {done && (
            <div className="aur-bits" aria-hidden="true">
              {bits.map((b, i) => (
                <i key={i} style={{ left: `${b.x}%`, top: `${b.y}%`, width: b.s, height: b.s, '--dx': `${b.dx}px`, '--dy': `${b.dy}px`, animationDelay: `${b.d}s` } as React.CSSProperties} />
              ))}
            </div>
          )}
        </div>

        {done && (
          <div className="aur-welcome" role="status">
            <h2>{firstName ? `Osmonga xush kelibsiz, ${firstName}` : 'Osmonga xush kelibsiz'}</h2>
            <p>Siz tizimga kirdingiz. Bugungi signallar sizni kutmoqda.</p>
            <button type="button" onClick={onDone}>Davom etish</button>
          </div>
        )}
      </main>
    </div>,
    document.body,
  );
}
