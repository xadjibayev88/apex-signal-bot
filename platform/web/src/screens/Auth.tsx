// Kirish / ro'yxatdan o'tish: Google, email + parol, yoki mehmon sifatida davom etish.
import { currentLang } from '../i18n';
import { useEffect, useRef, useState } from 'react';
import { useAccount } from '../state/account';
import { SocialLogin } from '../components/SocialLogin';
import { uiMotionAllowed as motionAllowed } from '../engine/motion';
import { createPortal } from 'react-dom';
import { Ic } from '../components/Icons';
import { AuroraSky, type SkyPhase } from '../components/AuroraSky';
import { Art3D } from '../nx/Art3D';
import { haptic } from '../engine/tgui';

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
function loadGisOnce(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) return resolve();
    const s = document.createElement('script');
    s.src = `https://accounts.google.com/gsi/client?hl=${currentLang()}${gisTry ? `&r=${gisTry}` : ''}`; // tugma yozuvi ilova tilida
    s.async = true;
    const t = window.setTimeout(() => { s.remove(); reject(new Error('gis-timeout')); }, 9000);
    s.onload = () => { clearTimeout(t); window.google?.accounts?.id ? resolve() : reject(new Error('gis-empty')); };
    s.onerror = () => { clearTimeout(t); s.remove(); reject(new Error('gis')); };
    document.head.appendChild(s);
  });
}
let gisTry = 0;
/** Google skripti: sekin internet yoki Telegram ichida birinchi urinish yiqilishi mumkin — 3 marta qayta urinadi. */
function loadGis(): Promise<void> {
  gisPromise ??= (async () => {
    for (;;) {
      try {
        await loadGisOnce();
        return;
      } catch (e) {
        gisTry += 1;
        if (gisTry >= 3) { gisPromise = null; gisTry = 0; throw e; }
        await new Promise((r) => setTimeout(r, 1200 * gisTry));
      }
    }
  })();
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

const MODES = [['login', 'Kirish'], ['register', "Ro'yxatdan o'tish"]] as const;

/**
 * To'liq ekranli kirish / ro'yxatdan o'tish. «Kirish» va «Ro'yxatdan o'tish» kartaning eng tepasidagi tanlovda:
 * pastdagi havola ko'rinmay qolgan edi (egasi 2026-12-23). Yozuv ortida shakl yo'q, shisha buqa kartaning ustki qirrasida turadi.
 * Ochiq turganda pastki va yuqori menyular ko'rinmaydi (portal + to'liq qoplama). Ko'rinish: ui/auth.css.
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
  const [gFail, setGFail] = useState(false);
  const [gTry, setGTry] = useState(0);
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

  /** To'g'ri parol: karta yo'qoladi, qisqa salomlashuv chiqadi va ilova ochiladi. */
  const finish = () => {
    clearTimeout(phaseTimer.current);
    setErrorRaw(null);
    setPhase('flood');
    setDone(true);
    timers.current.push(window.setTimeout(onDone, motionAllowed() ? 1600 : 0));
  };

  const pickMode = (m: 'login' | 'register') => {
    if (m === mode) return;
    haptic('light');
    setErrorRaw(null);
    setMode(m);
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
        window.google.accounts.id.renderButton(gBtn.current, { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', width: Math.min(360, gBtn.current.clientWidth || 320), locale: currentLang() });
      })
      .catch(() => alive && setGFail(true));
    return () => {
      alive = false;
    };
  }, [clientId, native, gTry]); // eslint-disable-line react-hooks/exhaustive-deps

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
  return createPortal(
    <div className={`aur ${done ? 'is-done' : ''} is-${phase}`} role="dialog" aria-modal="true" aria-label={login ? 'Kirish' : "Ro'yxatdan o'tish"}>
      <AuroraSky phase={phase} />
      <header className="aur-top">
        <span className="aur-brand">Apexory</span>
        {onSkip && !done && (
          <button type="button" className="nx-icon-btn aur-close" onClick={onSkip} aria-label="Yopish">
            <Ic name="close" size={22} />
          </button>
        )}
      </header>

      <main className="aur-stage">
        <div className="aur-hero" aria-hidden={done}>
          <div>
            <h1>{login ? 'Xush kelibsiz' : title ?? 'Profil yarating'}</h1>
            <p>{login ? "Signallarni ko'rish uchun hisobingizga kiring." : 'Bir daqiqada hisob oching va signallarni oling.'}</p>
          </div>
          <Art3D key={login ? 'b' : 'r'} kind={login ? 'bull' : 'rocket'} size={176} run={done} />
        </div>
        <div className="aur-card-wrap">
          <section className={`aur-card ${shake ? 'shake-' + (shake % 2) : ''}`}>
            <div className="nx-seg aur-seg" role="radiogroup" aria-label="Kirish yoki ro'yxatdan o'tish">
              {MODES.map(([k, l]) => (
                <button key={k} type="button" role="radio" aria-checked={mode === k} className={mode === k ? 'on' : ''} disabled={busy || done} onClick={() => pickMode(k)}>{l}</button>
              ))}
            </div>

            <form onSubmit={submit} className="aur-fields">
              {!login && (
                <label className="aur-field">
                  <span>Ism</span>
                  <input placeholder="Ismingiz" autoComplete="given-name" value={name} maxLength={40} onFocus={() => setFocus('name')} onBlur={() => setFocus(null)} onChange={(e) => setName(e.target.value)} />
                </label>
              )}
              <label className="aur-field">
                <span>Email</span>
                <input type="email" placeholder="name@example.com" autoComplete="email" required value={email} onFocus={() => setFocus('email')} onBlur={() => setFocus(null)} onChange={(e) => setEmail(e.target.value)} />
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
                      gFail ? (
                        <button type="button" className="btn-social ga-retry" onClick={() => { setGFail(false); setGTry((n) => n + 1); }}>
                          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="#4285F4" d="M23 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.2a5.3 5.3 0 0 1-2.3 3.5v2.9h3.7c2.2-2 3.4-5 3.4-8.5z"/><path fill="#34A853" d="M12 23.5c3.1 0 5.7-1 7.6-2.8l-3.7-2.9c-1 .7-2.3 1.1-3.9 1.1-3 0-5.5-2-6.4-4.7H1.8v3A11.5 11.5 0 0 0 12 23.5z"/><path fill="#FBBC05" d="M5.6 14.2a6.9 6.9 0 0 1 0-4.4v-3H1.8a11.5 11.5 0 0 0 0 10.4z"/><path fill="#EA4335" d="M12 4.6c1.7 0 3.2.6 4.4 1.7l3.3-3.3A11.5 11.5 0 0 0 1.8 6.8l3.8 3C6.5 7 9 4.6 12 4.6z"/></svg>
                          Google bilan kirish
                        </button>
                      ) : <div className="ga-slot gis-wrap" ref={gBtn} />
                    ))}
                  <SocialLogin onDone={finish} onError={setError} />
                </div>
              </>
            )}

            <p className="aur-legal">Davom etish bilan 18 yoshdan katta ekaningizni tasdiqlaysiz. <a href="/legal/terms" target="_blank" rel="noreferrer">Foydalanish shartlari</a> · <a href="/legal/privacy" target="_blank" rel="noreferrer">Maxfiylik</a> · <a href="/legal/risk" target="_blank" rel="noreferrer">Xavflar haqida</a></p>
            {onSkip && <p className="aur-switch"><button type="button" onClick={onSkip}>Keyinroq</button></p>}
          </section>
        </div>

        {done && (
          <div className="aur-welcome" role="status">
            <h2>{firstName ? `Apexoryga xush kelibsiz, ${firstName}` : 'Apexoryga xush kelibsiz'}</h2>
            <p>Siz tizimga kirdingiz. Bugungi signallar sizni kutmoqda.</p>
            <button type="button" onClick={onDone}>Davom etish</button>
          </div>
        )}
      </main>
    </div>,
    document.body,
  );
}
