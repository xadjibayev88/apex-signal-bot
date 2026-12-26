// Ovozli Apex AI sahnasi (egasi 2026-12-26, namuna videodagidek): chetni aylanib oqadigan yorug'lik, jonli yozilayotgan gap,
// ovoz bilan birga ochiladigan javob va tepada ishlayotgan kartalar. Pastda jonli tomchi: bosib turib gapiriladi, qo'yib yuborilsa javob keladi;
// bir marta tez bosilsa — «qo'lsiz» tinglaydi. Dvigatel — talk.ts, yorug'lik — aura.ts, uslub — ui/voice.css.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent as RPointer } from 'react';
import { createPortal } from 'react-dom';
import { Ic } from '../components/Icons';
import { haptic } from '../engine/tgui';
import { reducedMotion } from '../engine/reduce-motion';
import { uiSound } from '../engine/uisound';
import { tr } from '../i18n';
import { useSkin } from '../nx/useSkin';
import { LiveDrop } from '../ui/Drop';
import { Aura } from './aura';
import { Cards } from './Cards';
import { askMic } from './mic';
import { agree, agreed, finger, markVoice, type VoiceOpen } from './open';
import { words } from './pace';
import { Talk, type Phase, type Trouble } from './talk';
import type { Page } from './tools';
import '../ui/voice.css';

/** Shundan qisqa bosish — «qo'lsiz» rejim. */
const TAP_MS = 280;
/** Menyuda bosgan barmoq ko'tarilganda ostiga tushib qolgan tugma bosilib ketmasin. */
const ARM_MS = 350;
const HINT: Record<Phase, string> = { idle: 'Bosib turib gapiring', listen: "Qo'yib yuborsangiz, javob beraman", think: "O'ylayapman", speak: "Bo'lish uchun bosib turing" };
const LATCHED = "Gapiring, jim bo'lsangiz javob beraman", WARMING = 'Mikrofon yoqilyapti';
const TROUBLE: Record<Trouble, string> = {
  denied: 'Mikrofonga ruxsat berilmagan. Telefon sozlamalarida shu ilova uchun mikrofonni yoqing.',
  nomic: 'Mikrofon ochilmadi. Uni boshqa ilova band qilgan bo\'lishi mumkin.',
  limit: 'Bu soatdagi ovozli vaqt tugadi. Savolingizni yozib yuborishingiz mumkin.',
  net: 'Aloqa uzildi. Yana bir marta bosib turib gapiring.',
  off: 'Ovozli suhbat hali ulanmagan. Savolingizni yozib yuborishingiz mumkin.',
  quiet: 'Ovozingiz eshitilmadi. Telefonga yaqinroq gapiring.',
};
const ASK = ['Bitkoin narxi qancha?', 'Ochiq signallar qanday?', 'Bu haftalik natija qanday?'];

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
  return <p className="vs-ai" ref={ref}>{words(text).map((w) => <span className={`w ${w.at < said ? 'on' : ''}`} key={w.at}>{w.w} </span>)}</p>;
}

export function VoiceScene({ from, onClose, onGo, onText }: { from: VoiceOpen; onClose: () => void; onGo: (p: Page) => void; onText: () => void }) {
  const talk = useMemo(() => new Talk(), []);
  const s = useSyncExternalStore(talk.sub, talk.get);
  const [consent, setConsent] = useState(() => !agreed());
  const [asking, setAsking] = useState(false);
  const [plain, setPlain] = useState(false);
  const cv = useRef<HTMLCanvasElement>(null), skin = useSkin(), day = useRef(skin === 'light');
  day.current = skin === 'light';
  const go = useRef(onGo);
  go.current = onGo;
  talk.onGo = useCallback((p: Page) => go.current(p), []);
  const level = useCallback(() => talk.level, [talk]);

  // Barmoq ko'tarildi: uzoq bosilgan bo'lsa — savol tugadi, tez bosilgan bo'lsa — «qo'lsiz» tinglash
  const held = useRef(0), armed = useRef(!finger.down);
  const release = useCallback(() => {
    if (!armed.current) window.setTimeout(() => { armed.current = true; }, ARM_MS);
    if (!held.current) return;
    const ms = performance.now() - held.current;
    held.current = 0;
    if (ms < TAP_MS) return talk.latch();
    if (talk.snap.phase === 'listen') { uiSound('off'); haptic('light'); }
    talk.stop();
  }, [talk]);
  const press = useCallback(() => {
    held.current = performance.now();
    if (talk.snap.phase === 'listen') { held.current = 0; uiSound('off'); talk.stop(); return; } // «qo'lsiz» rejimda ikkinchi bosish — yuborish
    haptic('medium');
    uiSound('on');
    markVoice();
    talk.start();
  }, [talk]);

  useEffect(() => {
    if (consent) return;
    if (from.hold && finger.down) { press(); held.current -= TAP_MS; } else { markVoice(); talk.start(true); } // menyuda allaqachon bosib turilgan
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    window.addEventListener('keydown', esc);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      window.removeEventListener('keydown', esc);
    };
  }, [release, onClose]);
  useEffect(() => () => talk.close(), [talk]);
  useEffect(() => {
    if (!cv.current || reducedMotion() || document.documentElement.classList.contains('lite')) return setPlain(true);
    const a = new Aura(cv.current, () => ({ phase: talk.snap.phase, level: talk.level, day: day.current }));
    void a.ready().then((ok) => (ok ? a.run() : setPlain(true)));
    return () => a.free();
  }, [talk]);

  const allow = async () => {
    setAsking(true);
    const bad = await askMic();
    setAsking(false);
    talk.warn(bad);
    if (bad) return;
    agree();
    setConsent(false);
    haptic('light');
  };
  const down = (e: RPointer) => { if (e.isPrimary && !e.button) press(); };
  const key = (e: React.KeyboardEvent, on: boolean) => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    if (on) { if (!e.repeat) press(); } else release();
  };

  const fresh = !consent && s.phase === 'idle' && !s.trouble && !s.ai && !s.cards.length;
  const note = s.trouble ? s.note || TROUBLE[s.trouble] : '';
  return createPortal(
    <div className={`vs ${s.phase} ${plain ? 'plain' : ''} ${consent ? 'ask' : ''}`} role="dialog" aria-modal="true" aria-label="Apex bilan ovozli suhbat"
      onClickCapture={(e) => { if (!armed.current) { e.stopPropagation(); e.preventDefault(); } }}>
      <canvas className="vs-aura" ref={cv} aria-hidden="true" />
      <Cards cards={s.cards} />

      {consent ? (
        <div className="vs-mid vs-consent">
          <h1>Apex bilan gaplashing</h1>
          <p>Bozor, signallar va hisobingiz haqida so'rang, Apex ovoz bilan javob beradi va kerakli raqamni ko'rsatadi.</p>
          <ul>
            <li><Ic name="mic" size={20} /><span>Mikrofon faqat tomchini bosib turganingizda yoqiladi</span></li>
            <li><Ic name="shield" size={20} /><span>Ovozingiz javob berish uchun Google Gemini'ga yuboriladi, biz uni saqlamaymiz</span></li>
          </ul>
          {note && <p className="neg" role="alert">{note}</p>}
          <button type="button" className="nx-btn" onClick={() => void allow()} disabled={asking}>Roziman, mikrofonni yoqish</button>
          <button type="button" className="nx-btn ghost" onClick={onText}>Yozib so'rash</button>
        </div>
      ) : fresh ? (
        <div className="vs-mid vs-fresh">
          <h1>Nimani bilmoqchisiz?</h1>
          {ASK.map((q) => <button key={q} type="button" onClick={() => { haptic('light'); talk.ask(tr(q)); }}>{q}</button>)}
        </div>
      ) : (
        <div className="vs-words">
          {note ? <p className="vs-note" role="alert"><Ic name="warning" size={22} /><span>{note}</span></p> : (
            <div data-no-i18n="" className={s.ai ? 'has-ai' : ''}>
              <div className={s.ai ? 'out' : ''} key={`y${s.turn}`}><You text={s.you} live={s.phase === 'listen' && s.hot} /></div>
              {s.ai && <Answer key={`a${s.turn}`} text={s.ai} said={s.said} />}
            </div>
          )}
        </div>
      )}
      <p className="sr-only" aria-live="polite" data-no-i18n="">{s.phase === 'idle' ? s.ai : ''}</p>

      {!consent && (
        <div className="vs-bar">
          <button type="button" className="nx-icon-btn" onClick={onText} aria-label="Yozib so'rash"><Ic name="pencil" size={22} /></button>
          <button
            type="button" className="vs-drop" data-no-press="" data-sfx="off" aria-label={s.phase === 'listen' ? 'Savolni yuborish' : 'Bosib turib gapiring'} aria-pressed={s.phase === 'listen'}
            onPointerDown={down} onKeyDown={(e) => key(e, true)} onKeyUp={(e) => key(e, false)} onContextMenu={(e) => e.preventDefault()}
          >
            <LiveDrop size={108} rich think={s.phase === 'think'} beat={s.turn} level={level} />
          </button>
          <button type="button" className="nx-icon-btn" onClick={onClose} data-sfx="close" aria-label="Yopish"><Ic name="close" size={24} /></button>
          <p className="vs-hint" key={s.phase + s.latched + s.hot}>{s.phase !== 'listen' ? HINT[s.phase] : !s.hot ? WARMING : s.latched ? LATCHED : HINT.listen}</p>
        </div>
      )}
      {consent && <button type="button" className="nx-icon-btn vs-x" onClick={onClose} data-sfx="close" aria-label="Yopish"><Ic name="close" size={22} /></button>}
    </div>,
    document.body,
  );
}
