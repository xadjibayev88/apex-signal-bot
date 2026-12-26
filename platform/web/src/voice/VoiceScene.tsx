// Ovozli Apex AI (egasi 2026-12-26): ilovadagi yagona AI oynasi. Chetni aylanib oqadigan yorug'lik, jonli yozilayotgan gap, ovoz bilan birga
// ochiladigan javob va tepada ishlayotgan kartalar. Pastda jonli tomchi: bir marta bosilsa jonli suhbat (o'zi tinglaydi va javobdan keyin davom etadi),
// bosib turilsa savol qo'yib yuborilganda tugaydi. Qalam tugmasi shu oynaning o'zida yozish qatorini ochadi.
// Dvigatel — talk.ts, mikrofon — mic.ts, yorug'lik — aura.ts, uslub — ui/voice.css.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent as RPointer } from 'react';
import { createPortal } from 'react-dom';
import { Ic } from '../components/Icons';
import { sayGlass } from '../engine/dialog';
import { haptic } from '../engine/tgui';
import { reducedMotion } from '../engine/reduce-motion';
import { uiSound } from '../engine/uisound';
import { tr } from '../i18n';
import { GO_LABEL } from '../nx/aiApi';
import { useSkin } from '../nx/useSkin';
import { LiveDrop } from '../ui/Drop';
import { freeDrop, popDrop, pullDrop } from '../ui/dropLive';
import { Aura } from './aura';
import { Cards } from './Cards';
import { dropAway, foldScene, landDrop, liftDrop } from './fold';
import { askMic, keepsMic, warm } from './mic';
import { agree, agreed, finger, markVoice, tellKept, type VoiceOpen } from './open';
import { words } from './pace';
import { Talk, type Phase, type Trouble } from './talk';
import type { Page } from './tools';
import '../ui/voice.css';

/** Shundan qisqa bosish — jonli suhbat, uzog'i — bosib turib gapirish. */
const TAP_MS = 280;
/** Menyuda bosgan barmoq ko'tarilganda ostiga tushib qolgan tugma bosilib ketmasin. */
const ARM_MS = 350;
const HINT: Record<Phase, string> = { idle: 'Gapirish uchun bosing', listen: "Qo'yib yuborsangiz, javob beraman", think: "O'ylayapman", speak: "Bo'lish uchun bosing" };
const LATCHED = "Gapiring, jim bo'lsangiz javob beraman", WARMING = 'Mikrofon yoqilyapti';
const TROUBLE: Record<Trouble, string> = {
  denied: "Mikrofonga ruxsat berilmadi. Yana bosib ruxsat bering. So'ralmasa, uni telefon sozlamalaridan yoqing.",
  nomic: 'Mikrofon ochilmadi. Uni boshqa ilova band qilgan bo\'lishi mumkin.',
  limit: 'Bu soatdagi ovozli vaqt tugadi. Savolingizni yozib yuborishingiz mumkin.',
  busy: 'Ovozli yordamchi hozir band. Savolingizni yozib yuboring yoki bir daqiqadan keyin gapiring.',
  net: 'Aloqa uzildi. Yana bir marta bosib gapiring.',
  off: 'Ovozli suhbat hali ulanmagan. Savolingizni yozib yuborishingiz mumkin.',
  quiet: 'Ovozingiz eshitilmadi. Telefonga yaqinroq gapiring.',
};
/** Ovoz bilan davom etib bo'lmaydi: yozish qatori o'zi ochiladi. */
const TYPE_FOR: readonly (Trouble | null)[] = ['denied', 'nomic', 'limit', 'busy', 'off'];
const ASK = ['Bitkoin narxi qancha?', "Bozor bir oyda qanday o'zgardi?", 'Ochiq signallar qanday?', 'Bugun qanday yangiliklar bor?'];
const BYE_MS = 240;
/** Boshqa bo'limga o'tilsa: avval sahifa oyna ortida almashadi, keyin oyna yig'iladi. */
const SWAP_MS = 90;

/** Matn bo'yi o'zgarganda qatorlar sakramaydi, yangi joyiga sirg'alib chiqadi. */
function useGlide(dep: unknown) {
  const ref = useRef<HTMLParagraphElement>(null), was = useRef(0);
  useLayoutEffect(() => {
    const el = ref.current, h = el?.offsetHeight ?? 0, d = h - was.current;
    if (el && was.current && d > 1 && !reducedMotion()) el.animate([{ translate: `0 ${d}px` }, { translate: '0 0' }], { duration: 360, easing: 'cubic-bezier(.23, 1, .32, 1)' });
    was.current = h;
  }, [dep]);
  return ref;
}

function You({ text, live }: { text: string; live: boolean }) {
  const ref = useGlide(text);
  return <p className="vs-you" ref={ref}>{words(text).map((w, i) => <span className="w" key={i}>{w.w} </span>)}{live && <i className="caret" />}</p>;
}
function Answer({ text, said }: { text: string; said: number }) {
  const ref = useGlide(text);
  useEffect(() => { // uzun javob: aytilayotgan so'z doim ko'rinib turadi
    const on = ref.current?.querySelectorAll<HTMLElement>('.w.on'), w = on?.[on.length - 1], box = ref.current?.closest<HTMLElement>('.vs-words');
    if (!w || !box || box.scrollHeight - box.clientHeight < 4) return;
    const y = w.getBoundingClientRect().bottom - box.getBoundingClientRect().top - box.clientHeight * 0.64;
    if (y > 8) box.scrollBy({ top: y, behavior: reducedMotion() ? 'auto' : 'smooth' });
  }, [said, ref]);
  return <p className="vs-ai" ref={ref}>{words(text).map((w) => <span className={`w ${w.at < said ? 'on' : ''}`} key={w.at}>{w.w} </span>)}</p>;
}

/** Yozish qatori: ovozli oynaning o'zida ochiladi. Bo'sh turganda o'ngdagi tugma — mikrofon. */
function Typing({ focus, onSend, onMic, onClose }: { focus: boolean; onSend: (q: string) => void; onMic: () => void; onClose: () => void }) {
  const [text, setText] = useState('');
  const send = () => {
    const q = text.trim();
    if (!q) return;
    haptic('light');
    setText('');
    onSend(q);
  };
  return (
    <form className="vs-type" onSubmit={(e) => { e.preventDefault(); send(); }}>
      <button type="button" className="nx-icon-btn" onClick={onClose} data-sfx="close" aria-label="Yopish"><Ic name="close" size={22} /></button>
      <div className="nx-ai-input">
        <textarea rows={1} value={text} maxLength={500} placeholder="Savolingizni yozing" autoFocus={focus} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
        {text.trim()
          ? <button type="submit" className="nx-send" onPointerDown={(e) => e.preventDefault()} aria-label="Yuborish"><Ic name="up" size={24} /></button>
          : <button type="button" className="nx-send" onClick={onMic} data-sfx="off" aria-label="Ovoz bilan so'rash"><Ic name="mic" size={24} /></button>}
      </div>
    </form>
  );
}

export function VoiceScene({ from, onClose, onGo }: { from: VoiceOpen; onClose: () => void; onGo: (p: Page) => void }) {
  const talk = useMemo(() => { const t = new Talk(); t.mute = !agreed(); return t; }, []);
  const now = useSyncExternalStore(talk.sub, talk.get), kept = useRef<typeof now | null>(null);
  const s = kept.current ?? now; // yopilayotganda ekrandagi yozuv almashmaydi
  const [consent, setConsent] = useState(() => !agreed());
  const [asking, setAsking] = useState(false);
  const [typing, setTyping] = useState<'' | 'open' | 'focus'>('');
  const [plain, setPlain] = useState(false);
  const root = useRef<HTMLDivElement>(null), light = useRef<Aura | null>(null), done = useRef(onClose);
  done.current = onClose;
  const cv = useRef<HTMLCanvasElement>(null), skin = useSkin(), day = useRef(skin === 'light');
  day.current = skin === 'light';
  /** Mikrofon va ovoz darhol to'xtaydi, oyna esa menyudagi tomchiga yig'iladi. */
  const close = useCallback(() => {
    const el = root.current;
    if (kept.current) return;
    kept.current = talk.snap;
    talk.still();
    if (warm() && keepsMic() && tellKept()) sayGlass(tr("Mikrofon jim turibdi, hech narsa tinglanmaydi. Ilovani yopsangiz, u ham o'chadi."));
    (document.activeElement as HTMLElement | null)?.blur?.();
    if (!el || reducedMotion()) return done.current();
    light.current?.fold();
    void foldScene(el).then((flew) => { el.dataset.gone = '1'; done.current(); if (flew) landDrop(); });
  }, [talk]);
  useLayoutEffect(() => {
    dropAway(true);
    if (root.current) liftDrop(root.current);
    return () => dropAway(false);
  }, []);
  const go = useRef(onGo);
  go.current = onGo;
  const leaveTo = useCallback((p: Page) => { go.current(p); window.setTimeout(close, SWAP_MS); }, [close]);
  talk.onGo = leaveTo;
  const level = useCallback(() => talk.level, [talk]);

  // Tomchi: tez bosish — jonli suhbat (tinglab turgan bo'lsa yuboradi yoki to'xtatadi), uzoq bosish — savol qo'yib yuborilganda tugaydi
  const held = useRef(0), before = useRef<'' | 'quiet' | 'spoke'>(''), armed = useRef(!finger.down);
  const release = useCallback(() => {
    if (!armed.current) window.setTimeout(() => { armed.current = true; }, ARM_MS);
    freeDrop();
    if (!held.current) return;
    const tap = performance.now() - held.current < TAP_MS;
    held.current = 0;
    if (tap && !before.current) return talk.latch();
    if (talk.snap.phase === 'listen') { uiSound('off'); haptic('light'); }
    if (tap && before.current === 'quiet') talk.pause(); else talk.stop();
  }, [talk]);
  const press = useCallback(() => {
    held.current = performance.now();
    before.current = talk.snap.phase !== 'listen' ? '' : talk.snap.spoke ? 'spoke' : 'quiet';
    haptic('medium');
    if (before.current) return talk.hold();
    uiSound('on');
    markVoice();
    talk.start();
  }, [talk]);
  const converse = useCallback(() => { markVoice(); talk.start(true); }, [talk]);

  useEffect(() => {
    if (consent) return;
    if (from.hold && finger.down) { press(); held.current -= TAP_MS; } else converse(); // menyuda allaqachon bosib turilgan
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (!consent && TYPE_FOR.includes(s.trouble)) setTyping((t) => t || 'open'); }, [s.trouble, consent]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && close();
    const back = (e: Event) => { e.preventDefault(); close(); }; // Telegram'ning «orqaga» tugmasi
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    window.addEventListener('keydown', esc);
    window.addEventListener('apex:back', back);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      window.removeEventListener('keydown', esc);
      window.removeEventListener('apex:back', back);
    };
  }, [release, close]);
  useEffect(() => () => talk.close(), [talk]);
  useEffect(() => {
    if (!cv.current || reducedMotion() || document.documentElement.classList.contains('lite')) return setPlain(true);
    const el = cv.current, lost = () => setPlain(true);
    const a = new Aura(el, () => ({ phase: talk.snap.phase, level: talk.level, day: day.current }));
    light.current = a;
    void a.ready().then((ok) => (ok ? a.run() : setPlain(true)));
    el.addEventListener('webglcontextlost', lost);
    return () => { el.removeEventListener('webglcontextlost', lost); light.current = null; a.free(); };
  }, [talk]);

  const allow = async () => {
    setAsking(true);
    const bad = await askMic();
    setAsking(false);
    talk.warn(bad);
    if (bad) return;
    agree();
    talk.mute = false;
    setConsent(false);
    haptic('light');
    converse();
  };
  const write = () => { talk.pause(); talk.warn(null); setConsent(false); setTyping('focus'); };
  const speak = () => {
    setTyping('');
    if (!agreed()) return setConsent(true);
    haptic('medium');
    uiSound('on');
    converse();
  };
  const follow = (e: RPointer) => { // tomchi barmoqqa ergashib cho'ziladi
    if (!e.buttons) return;
    const r = e.currentTarget.getBoundingClientRect();
    pullDrop(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
  };
  const down = (e: RPointer) => { if (!e.isPrimary || e.button) return; press(); popDrop(0.5); follow(e); };
  const key = (e: React.KeyboardEvent, on: boolean) => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    if (on) { if (!e.repeat) press(); } else release();
  };

  // Tayyor savollar gap boshlanguncha turadi
  const fresh = !consent && !s.trouble && !s.ai && !s.cards.length && (s.phase === 'idle' || (s.phase === 'listen' && s.latched && !s.spoke));
  const [hello, setHello] = useState(fresh);
  useEffect(() => {
    if (fresh) return setHello(true);
    const t = window.setTimeout(() => setHello(false), BYE_MS);
    return () => window.clearTimeout(t);
  }, [fresh]);
  const note = s.trouble ? s.note || TROUBLE[s.trouble] : '';
  return createPortal(
    <div ref={root} className={`vs ${s.phase} ${plain ? 'plain' : ''} ${consent ? 'ask' : ''}`} role="dialog" aria-modal="true" aria-label="Apex bilan ovozli suhbat"
      onClickCapture={(e) => { if (!armed.current) { e.stopPropagation(); e.preventDefault(); } }}>
      <i className="vs-bg" aria-hidden="true" />
      <canvas className="vs-aura" ref={cv} aria-hidden="true" />
      <Cards cards={s.cards} />

      {consent ? (
        <div className="vs-mid vs-consent">
          <h1>Apex bilan gaplashing</h1>
          <p>Bozor, signallar va hisobingiz haqida so'rang, Apex ovoz bilan javob beradi va kerakli raqamni ko'rsatadi.</p>
          <ul>
            <li><Ic name="mic" size={20} /><span>{keepsMic() ? "Apex faqat shu oyna ochiqligida tinglaydi. Telegram ruxsatni qayta-qayta so'ramasligi uchun ilova ochiq turganda mikrofon jim holatda tayyor turadi" : 'Mikrofon faqat shu oyna ochiq paytda yoqiladi'}</span></li>
            <li><Ic name="shield" size={20} /><span>Ovozingiz javob berish uchun Google Gemini'ga yuboriladi, biz uni saqlamaymiz</span></li>
          </ul>
          {note && <p className="neg" role="alert">{note}</p>}
          <button type="button" className="nx-btn" onClick={() => void allow()} disabled={asking}>Roziman, mikrofonni yoqish</button>
          <button type="button" className="nx-btn ghost" onClick={write}>Yozib so'rash</button>
        </div>
      ) : (
        <>
          {(fresh || hello) && (
            <div className={`vs-mid vs-fresh ${fresh ? '' : 'bye'}`} aria-hidden={!fresh}>
              <h1>Nimani bilmoqchisiz?</h1>
              {ASK.map((q) => <button key={q} type="button" tabIndex={fresh ? 0 : -1} onClick={() => { haptic('light'); if (typing) talk.write(tr(q)); else talk.ask(tr(q)); }}>{q}</button>)}
            </div>
          )}
          {!fresh && (
            <div className="vs-words">
              {note ? <p className="vs-note" role="alert"><Ic name="warning" size={22} /><span>{note}</span></p> : (
                <div data-no-i18n="" className={s.ai ? 'has-ai' : ''}>
                  <div className={s.ai ? 'out' : ''} key={`y${s.turn}`}><You text={s.you} live={s.phase === 'listen' && s.hot} /></div>
                  {s.ai && <Answer key={`a${s.turn}`} text={s.ai} said={s.said} />}
                </div>
              )}
              {s.phase === 'idle' && s.go.some((g) => GO_LABEL[g]) && (
                <p className="vs-go">{s.go.filter((g) => GO_LABEL[g]).map((g) => <button key={g} type="button" onClick={() => leaveTo(g as Page)}>{GO_LABEL[g]} <Ic name="arrow" size={16} /></button>)}</p>
              )}
            </div>
          )}
        </>
      )}
      <p className="sr-only" aria-live="polite" data-no-i18n="">{s.phase === 'idle' ? s.ai : ''}</p>

      {!consent && (typing ? <Typing focus={typing === 'focus'} onSend={(q) => talk.write(q)} onMic={speak} onClose={close} /> : (
        <div className="vs-bar">
          <button type="button" className="nx-icon-btn" onClick={write} aria-label="Yozib so'rash"><Ic name="pencil" size={22} /></button>
          <button
            type="button" className="vs-drop" data-no-press="" data-sfx="off" aria-label={s.phase === 'listen' ? 'Savolni yuborish' : 'Gapirish uchun bosing'} aria-pressed={s.phase === 'listen'}
            onPointerDown={down} onPointerMove={follow} onKeyDown={(e) => key(e, true)} onKeyUp={(e) => key(e, false)} onContextMenu={(e) => e.preventDefault()}
          >
            <LiveDrop size={108} think={s.phase === 'think'} beat={s.turn} level={level} />
          </button>
          <button type="button" className="nx-icon-btn" onClick={close} data-sfx="close" aria-label="Yopish"><Ic name="close" size={24} /></button>
          <p className="vs-hint" key={s.phase + s.latched + s.hot}>{s.phase !== 'listen' ? HINT[s.phase] : !s.hot ? WARMING : s.latched ? LATCHED : HINT.listen}</p>
        </div>
      ))}
      {consent && <button type="button" className="nx-icon-btn vs-x" onClick={close} data-sfx="close" aria-label="Yopish"><Ic name="close" size={22} /></button>}
    </div>,
    document.body,
  );
}
