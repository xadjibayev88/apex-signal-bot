// Ilova qulfi darvozasi. Qulf holatini SERVER belgilaydi (me.pin.locked yoki 423 javob); ilova har
// ochilganda, fonda 15 soniyadan ko'p yoki 5 daqiqa tegilmay tursa — o'zimiz ham serverga «qulfla» deymiz. Birinchi ochilishda
// tarkib umuman chizilmaydi; keyingi qulflarda faqat yashiriladi (to'ldirilayotgan forma yo'qolmasin).
// Eski (faqat qurilmadagi) PIN bir marta tasdiqlanadi va serverga ko'chadi; server qabul qilmasa yangisi so'raladi.
// Eski 6 raqamli server PIN'i ochilgach, 4 raqamliga almashtirish taklif qilinadi; keyin Face ID / barmoq izi.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, Fragment, type ReactNode } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { clearPin as clearOldPin, hasPin as hasOldPin, lockedForMs, PIN_LENGTH as OLD_LEN, RELOCK_AFTER_MS, verifyPin as verifyOldPin } from '../engine/applock';
import { bioAvailable, bioEnabled, bioFace, bioLabel, disableBio, enableBio, forgetBio, verifyBio } from '../engine/biometric';
import { readNext } from '../engine/next';
import { PIN_LEN, lockNow, pinProblem, savePin, verifyPin } from '../engine/pin';
import { currentSkin } from '../engine/theme';
import { alertUser, confirmAction, tg } from '../engine/tgui';
import { useAccount } from '../state/account';
import { useStore } from '../state/store';
import { BioOffer, LockScreen, PinSetupSheet, VaultScreen } from './PinLock';
import { PinRecovery } from './PinRecovery';
import { warmPin } from '../ui/pinStage';

const ASKED = 'apex.bio.asked'; // Face ID taklifi shu qurilmada bir marta
const HINT = 'apex.pin.set'; // faqat «PIN bor» belgisi: holat kelguncha ilova ko'rinib qolmasin

const AWAY_MS = 15_000; // fonda shuncha tursa qaytganda PIN so'raladi

/** Yangi versiya uchun o'zimiz qilgan qayta yuklashmi (bir marta o'qiladi). */
function selfReload(): boolean {
  try {
    const y = Date.now() - Number(sessionStorage.getItem('apex.reload') || 0) < 10_000;
    sessionStorage.removeItem('apex.reload');
    return y;
  } catch {
    return false;
  }
}
const START_COLD = !selfReload();

function waitText(ms: number): string {
  const s = Math.ceil(ms / 1000);
  return s >= 60 ? `${Math.ceil(s / 60)} daqiqa` : `${s} soniya`;
}

function hint(set?: boolean): boolean {
  try {
    if (set === true) localStorage.setItem(HINT, '1');
    if (set === false) localStorage.removeItem(HINT);
    return localStorage.getItem(HINT) === '1';
  } catch {
    return false;
  }
}

if (hint()) warmPin(currentSkin()); // PIN bor: toshlar rasmi ekran ochilguncha kelib tursin

async function checkOld(pin: string): Promise<true | string> {
  const wait = lockedForMs();
  if (wait) return `Juda ko'p urinish. ${waitText(wait)}dan keyin qayta urining.`;
  const r = await verifyOldPin(pin);
  if (r.ok) return true;
  return r.waitMs ? `Noto'g'ri PIN. ${waitText(r.waitMs)} kuting.` : "Noto'g'ri PIN. Qayta urinib ko'ring.";
}

export function AppLockGate({ children }: { children: ReactNode }) {
  const { me, loaded, known, refresh, signOut } = useAccount();
  const { reset } = useStore();
  const [old, setOld] = useState(hasOldPin);
  const [oldLocked, setOldLocked] = useState(old);
  const [locked, setLocked] = useState(false);
  const [cold, setCold] = useState(START_COLD);     // ilova hozirgina ochildi: server ochiq desa ham PIN so'raladi
  const locking = useRef<Promise<unknown>>(Promise.resolve());  // «qulfla» so'rovi tekshiruvdan keyin yetib bormasin
  const mounted = useRef(false);
  const [recover, setRecover] = useState(false);
  const typed = useRef('');            // hozirgina terilgan PIN: almashtirish va biometriyani yoqish uchun, keyin o'chiriladi
  const adopted = useRef(false);
  const [next, setNext] = useState<null | 'shorter' | 'bio'>(null);
  const drop = useCallback(() => { typed.current = ''; setNext(null); }, []);
  const user = me.user;
  const uid = user?.id;
  // Hisobdan chiqildi yoki almashdi: qulf ostida turgan eski sahifalar noldan chiziladi
  const gen = useRef({ uid, n: 0 });
  if (gen.current.uid !== uid) gen.current = { uid, n: gen.current.n + (gen.current.uid ? 1 : 0) };
  useEffect(() => drop, [uid, drop]);                      // hisob almashsa — eski PIN xotirada qolmasin
  useEffect(() => { if (locked) drop(); }, [locked, drop]);
  useEffect(() => { if (!next) return; const t = window.setTimeout(drop, 120_000); return () => clearTimeout(t); }, [next, drop]);
  const set = !!user && !!me.pin?.set;
  const setRef = useRef(set);
  setRef.current = set;
  const closed = !!user && (locked || (cold && set));
  const closedRef = useRef(closed);
  closedRef.current = closed;
  const lock = useCallback(() => { setLocked(true); locking.current = Promise.race([lockNow(), new Promise((ok) => setTimeout(ok, 4000))]); }, []);
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('is-locked', closed);
    return () => document.documentElement.classList.remove('is-locked');
  }, [closed]);
  useEffect(() => {
    if (!known || !cold) return;
    if (set) lock();
    setCold(false);
  }, [known, cold, set, lock]);

  useEffect(() => {
    if (!loaded) return;
    if (user) hint(set);
    if (me.pin?.locked) setLocked(true);
    if (!user || (me.pin && !me.pin.set)) { setLocked(false); setRecover(false); }
    if (set && hasOldPin()) { clearOldPin(); setOld(false); } // boshqa qurilmada allaqachon yangilangan
  }, [loaded, user, set, me.pin?.locked]);

  useEffect(() => {
    const onServer = () => { if (closedRef.current) return; closedRef.current = true; setLocked(true); void refresh(); };
    window.addEventListener('apex:locked', onServer);
    return () => window.removeEventListener('apex:locked', onServer);
  }, [refresh]);

  useEffect(() => {
    let last = Date.now();
    let left = document.hidden ? Date.now() : 0;
    const relock = (after = RELOCK_AFTER_MS, since = last) => {
      if (closedRef.current || Date.now() - since < after) return false;
      if (setRef.current) { flushSync(() => setLocked(true)); lock(); }
      else if (hasOldPin()) setOldLocked(true);
      return true;
    };
    const touch = () => { if (!relock()) last = Date.now(); };
    const away = () => { left ||= Date.now(); };
    const back = () => { const t = left; left = 0; if (!(t && relock(AWAY_MS, t))) relock(); };
    const seen = () => (document.visibilityState === 'visible' ? back() : away());
    // Telegram'da ilova yig'ib qo'yilganda sahifa «ko'rinib» turishi mumkin — Telegram'ning o'z xabari
    type Ev = { onEvent?: (e: string, f: () => void) => void; offEvent?: (e: string, f: () => void) => void };
    let app: Ev | undefined;
    const attach = () => {
      if (app) return;
      app = tg() as unknown as Ev | undefined;
      app?.onEvent?.('deactivated', away);
      app?.onEvent?.('activated', back);
    };
    attach();
    window.addEventListener('load', attach);   // Telegram skripti kechroq yuklanishi mumkin
    const events = ['pointerdown', 'keydown', 'scroll'] as const;
    events.forEach((e) => window.addEventListener(e, touch, { capture: true, passive: true }));
    document.addEventListener('visibilitychange', seen);
    const id = window.setInterval(() => relock(), 20_000);
    const unlocked = () => { last = Date.now(); };
    window.addEventListener('apex:unlocked', unlocked);
    return () => {
      events.forEach((e) => window.removeEventListener(e, touch, { capture: true }));
      document.removeEventListener('visibilitychange', seen);
      window.removeEventListener('apex:unlocked', unlocked);
      window.removeEventListener('load', attach);
      app?.offEvent?.('deactivated', away);
      app?.offEvent?.('activated', back);
      clearInterval(id);
    };
  }, [lock]);

  const offerBio = useCallback(async () => {
    let asked = true;
    try { asked = localStorage.getItem(ASKED) === '1'; } catch { /* saqlash bloklangan */ }
    if (typed.current && !asked && !bioEnabled() && (await bioAvailable())) setNext('bio');
    else { typed.current = ''; setNext(null); }
  }, []);
  const opened = useCallback(async (len = PIN_LEN) => {
    window.dispatchEvent(new Event('apex:unlocked'));
    const page = readNext(location.search, location.origin);
    if (page) { typed.current = ''; location.replace(page); return; }   // PIN boshqa sahifa (Dashboard) uchun so'ralgan edi
    await refresh();   // avval server holati, keyin ekran — eski «qulflangan» holat qayta qulflamasin
    setRecover(false);
    setLocked(false);
    window.dispatchEvent(new Event('apex:sync'));   // qulf paytida yangilanmagan ma'lumotlar
    if (typed.current && len !== PIN_LEN) setNext('shorter'); else void offerBio();
  }, [refresh, offerBio]);

  const forgotOld = useCallback(async () => {
    const text = user
      ? "PIN o'chiriladi va hisobingizdan chiqasiz. Qayta kirishingiz kerak bo'ladi. Davom etamizmi?"
      : "PIN o'chiriladi va shu qurilmadagi sozlamalar tozalanadi. Davom etamizmi?";
    if (!(await confirmAction(text))) return;
    if (user) await signOut();
    else reset();
    clearOldPin();
    setOld(false);
    setOldLocked(false);
  }, [user, signOut, reset]);

  if (!loaded && (old || hint())) return <VaultScreen label="Yuklanmoqda" />;

  const wall = closed && createPortal(
    recover ? <PinRecovery kind={me.pin?.recovery ?? null} onDone={() => { disableBio(); void opened(); }} onCancel={() => setRecover(false)} /> : (
      <LockScreen
        length={me.pin?.len}
        verify={async (pin) => { await locking.current; const r = await verifyPin(pin); if (r === true) typed.current = pin; return r; }}
        onUnlock={() => void opened(me.pin?.len)}
        onForgot={() => setRecover(true)}
        onSignOut={async () => { if (await confirmAction('Shu qurilmada hisobdan chiqasizmi?')) await signOut(); }}
        bio={bioEnabled() ? { label: bioLabel(), face: bioFace(), run: async (alive) => { await locking.current; return verifyBio(alive); } } : undefined}
      />
    ), document.body);
  if (closed && !mounted.current) return wall;

  if (old && user && !set) {
    return (
      <PinSetupSheet
        mode="change"
        currentLength={OLD_LEN}
        currentText="PIN endi serverda himoyalanadi. Joriy kodni bir marta kiriting."
        cancelText="PINni unutdim"
        verifyCurrent={async (pin) => {
          const r = await checkOld(pin);
          if (r === true && !pinProblem(pin) && (await savePin(pin)).ok === true) { adopted.current = true; typed.current = pin; }
          return r;
        }}
        adopted={() => adopted.current}
        save={async (pin) => {
          const r = await savePin(pin);
          if (r.warn) window.setTimeout(() => void alertUser(r.warn!), 2600);
          if (r.ok === true) typed.current = pin;
          return r.ok;
        }}
        onClose={(changed) => {
          if (!changed) return void forgotOld();
          clearOldPin();
          setOld(false);
          void opened();
        }}
      />
    );
  }
  if (old && !user && oldLocked) {
    return <LockScreen length={OLD_LEN} verify={checkOld} onUnlock={() => { window.dispatchEvent(new Event('apex:unlocked')); setOldLocked(false); }} onForgot={() => void forgotOld()} />;
  }
  mounted.current = true;
  return (
    <>
      <Fragment key={gen.current.n}>{children}</Fragment>
      {wall}
      {user && !closed && next === 'shorter' && (
        <PinSetupSheet
          mode="set"
          cancelText="Keyinroq"
          verifyCurrent={verifyPin}
          save={async (pin) => {
            const r = await savePin(pin, typed.current);
            if (r.ok === true) { typed.current = pin; forgetBio(); }
            return r.ok;
          }}
          onClose={() => { setNext(null); void refresh(); void offerBio(); }}
        />
      )}
      {user && !closed && next === 'bio' && (
        <BioOffer label={bioLabel()} face={bioFace()} enable={() => enableBio('Apexory', typed.current)}
          onClose={() => { try { localStorage.setItem(ASKED, '1'); } catch { /* bloklangan */ } typed.current = ''; setNext(null); }} />
      )}
    </>
  );
}
