// Yangi foydalanuvchiga birinchi kirishda maskot bilan tanishuv sahnasi (egasi 2026-12-19, namunaga 1:1).
// Oq ekran → pastdan rangli nur ko'tariladi → kichik oq shar paydo bo'lib, ko'tariladi va maskotga aylanadi →
// sarlavha va matn xiralikdan tiniqlashib chiqadi → maskot ustida gap pufagi, gaplar navbat bilan almashadi.
// Maskot bitta joyda (IntroMascot) — egasi yangi maskot bersa, faqat shu almashtiriladi.
import { useEffect, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { type ZiyoVariant } from '../shared/ziyo/ZiyoMascot';
import { SceneMascot, faceVoice } from './Celebrate';
import type { PalMood } from './pal/pal-store';
import { cbSound } from './Celebrate';
import './intro.css';

type Props = {
  app: string;
  variant: ZiyoVariant;
  color: string;
  name: string;
  desc: string;
  lines: string[];
  note?: string;
  onDone?: () => void;
};

const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const INTRO_FACES: PalMood[] = ['cheer', 'wink', 'love', 'laugh', 'star', 'proud'];
function IntroMascot({ variant }: { variant: ZiyoVariant }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (reduced()) return;
    const id = window.setInterval(() => setI((n) => { const k = (n + 1) % INTRO_FACES.length; faceVoice(INTRO_FACES[k]); return k; }), 2600);
    return () => clearInterval(id);
  }, []);
  return <SceneMascot size={172} face={INTRO_FACES[i]} variant={variant} />;
}

export function introSeen(app: string): boolean {
  try { return !!localStorage.getItem(`${app}.introSeen`); } catch { return true; }
}

export function Intro({ app, variant, color, name, desc, lines, note, onDone }: Props) {
  const [open, setOpen] = useState(() => !introSeen(app));
  const [line, setLine] = useState(-1);
  const [leaving, setLeaving] = useState(false);
  const quick = reduced();

  useEffect(() => {
    if (!open || quick) { if (open) setLine(0); return; }
    const t = [
      window.setTimeout(() => cbSound('whoosh', 0.35, 0.8), 700),
      window.setTimeout(() => cbSound('chime', 0.4), 2500),
      window.setTimeout(() => setLine(0), 3900),
    ];
    return () => t.forEach(clearTimeout);
  }, [open, quick]);

  useEffect(() => {
    if (line < 0) return;
    if (!quick) cbSound('pop', 0.35, 1.1);
    const t = window.setTimeout(() => setLine((n) => (n + 1) % lines.length), 2600);
    return () => clearTimeout(t);
  }, [line, lines.length, quick]);

  if (!open) return null;
  const done = () => {
    try { localStorage.setItem(`${app}.introSeen`, '1'); } catch { /* yo'q */ }
    setLeaving(true);
    window.setTimeout(() => { setOpen(false); onDone?.(); }, quick ? 0 : 420);
  };

  return createPortal(
    <div className={`in ${quick ? 'in-quick' : ''} ${leaving ? 'in-out' : ''}`} style={{ '--in-c': color } as CSSProperties} role="dialog" aria-modal="true" aria-label={`Tanishing: ${name}`}>
      <div className="in-bloom" />
      <div className="in-sky" />
      <div className="in-stage">
        <div className="in-hero">
          {line >= 0 && (
            <div key={line} className="in-bubble" aria-live="polite">
              <span>{lines[line]}</span>
            </div>
          )}
          <div className="in-orb" />
          <div className="in-mascot"><div className="in-bob"><IntroMascot variant={variant} /></div></div>
        </div>
        <div className="in-copy">
          <h1>Tanishing: {name}</h1>
          <p>{desc}</p>
        </div>
        <div className="in-foot">
          {note && <small>{note}</small>}
          <button type="button" className="in-btn" onClick={done}>Davom etish</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
