// Egasining maskotlari (2026-12-19): GoTopic — oq mushukcha, ApexTrader — grafikli «tomchi».
// SVG'da chizilgan, shuning uchun ko'z, qosh, og'iz, qizarish va tana shakli hissiyotga qarab o'zgaradi.
import { useId, type CSSProperties } from 'react';
import { usePal, type PalMood } from './pal-store';
import './pal.css';

export type PalKind = 'cat' | 'blob';

type Props = { kind: PalKind; size?: number; mood?: PalMood | 'auto'; level?: number; className?: string; style?: CSSProperties; label?: string };

const BODY: Record<PalKind, string> = {
  cat: 'M100 48C88 48 77 49.5 67 53L58 38C55 34 50 35 49 40L43 64C33 77 27 92 27 110C27 151 59 180 100 180S173 151 173 110C173 92 167 77 157 64L151 40C150 35 145 34 142 38L133 53C123 49.5 112 48 100 48Z',
  blob: 'M100 42C139 42 156 72 160 104C163 130 180 146 176 164C172 180 140 182 100 182S28 180 24 164C20 146 37 130 40 104C44 72 61 42 100 42Z',
};
const EYES: Record<PalKind, [number, number, number]> = { cat: [70, 130, 116], blob: [80, 116, 100] };

function Eyes({ kind, mood }: { kind: PalKind; mood: PalMood }) {
  const [l, r, y] = EYES[kind];
  const arc = (x: number) => `M${x - 8} ${y + 2}q8-10 16 0`;
  const line = (x: number) => `M${x - 8} ${y + 1}h16`;
  if (mood === 'happy' || mood === 'cheer' || mood === 'love') {
    return <g className="pal-eyes" fill="none" stroke="#151821" strokeWidth="4.6" strokeLinecap="round"><path d={arc(l)} /><path d={arc(r)} /></g>;
  }
  if (mood === 'sleep') {
    return <g className="pal-eyes" fill="none" stroke="#151821" strokeWidth="4" strokeLinecap="round"><path d={line(l)} /><path d={line(r)} /></g>;
  }
  if (mood === 'wink') {
    return (
      <g className="pal-eyes">
        <g className="pal-look"><circle cx={l} cy={y} r="7.6" fill="#151821" /><circle cx={l - 2.4} cy={y - 2.6} r="2.2" fill="#fff" /></g>
        <path d={arc(r)} fill="none" stroke="#151821" strokeWidth="4.6" strokeLinecap="round" />
      </g>
    );
  }
  const big = mood === 'shock' || mood === 'listen' || mood === 'curious';
  const rr = mood === 'shock' ? 9.6 : big ? 8.6 : 7.6;
  const dy = mood === 'sad' ? 4 : mood === 'think' ? -3 : 0;
  const dx = mood === 'think' ? 4 : 0;
  return (
    <g className="pal-eyes">
      <g className="pal-look"><g className="pal-blink">
        <circle cx={l + dx} cy={y + dy} r={rr} fill="#151821" />
        <circle cx={r + dx} cy={y + dy} r={rr} fill="#151821" />
        <circle cx={l + dx - 2.4} cy={y + dy - 2.8} r={mood === 'shock' ? 3 : 2.2} fill="#fff" />
        <circle cx={r + dx - 2.4} cy={y + dy - 2.8} r={mood === 'shock' ? 3 : 2.2} fill="#fff" />
      </g></g>
      {mood === 'sad' && <g fill="none" stroke="#151821" strokeWidth="3.2" strokeLinecap="round" opacity=".75"><path d={`M${l - 10} ${y - 13}l14 -4`} /><path d={`M${r + 10} ${y - 13}l-14 -4`} /></g>}
    </g>
  );
}

function Mouth({ kind, mood, level }: { kind: PalKind; mood: PalMood; level: number }) {
  const [l, r, y] = EYES[kind];
  const cx = (l + r) / 2;
  const my = y + 22;
  if (mood === 'shock') return <ellipse className="pal-mouth" cx={cx} cy={my + 2} rx="6" ry="7.5" fill="#3A1F2B" />;
  if (mood === 'talk') return <ellipse className="pal-mouth pal-talk" cx={cx} cy={my} rx="6.5" ry={2 + Math.min(6, level * 9)} fill="#3A1F2B" />;
  if (mood === 'happy' || mood === 'cheer' || mood === 'love') return <path className="pal-mouth" d={`M${cx - 7} ${my - 2}q7 ${mood === 'cheer' ? 11 : 8} 14 0`} fill={mood === 'cheer' ? '#3A1F2B' : 'none'} stroke="#3A1F2B" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />;
  if (mood === 'sad') return <path className="pal-mouth" d={`M${cx - 6} ${my + 3}q6 -6 12 0`} fill="none" stroke="#3A1F2B" strokeWidth="3.2" strokeLinecap="round" />;
  if (mood === 'think') return <path className="pal-mouth" d={`M${cx - 3} ${my + 1}h9`} fill="none" stroke="#3A1F2B" strokeWidth="3.2" strokeLinecap="round" />;
  if (mood === 'wink' || mood === 'curious') return <path className="pal-mouth" d={`M${cx - 4} ${my}q4 4 8 0`} fill="none" stroke="#3A1F2B" strokeWidth="3" strokeLinecap="round" />;
  return null;
}

export function Pal({ kind, size = 96, mood = 'auto', level = 0, className = '', style, label }: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const g = (n: string) => `pal${uid}${n}`;
  const live = usePal();
  const m: PalMood = mood === 'auto' ? live.mood : mood;
  const [l, r, y] = EYES[kind];
  const blush = m === 'happy' || m === 'cheer' || m === 'love' || m === 'wink' || m === 'shock';
  return (
    <span className={`pal pal-${kind} pal-m-${m} ${className}`} style={{ width: size, height: size, ...style }} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <svg viewBox="0 0 200 200" width={size} height={size}>
        <defs>
          <radialGradient id={g('b')} cx="38%" cy="30%" r="78%">
            <stop offset="0" stopColor="#FFFFFF" />
            <stop offset=".55" stopColor="#F6F8FC" />
            <stop offset=".85" stopColor="#E3E9F3" />
            <stop offset="1" stopColor="#CFD8E8" />
          </radialGradient>
          <radialGradient id={g('s')} cx="50%" cy="50%" r="50%">
            <stop offset="0" stopColor="#5D78C9" stopOpacity=".38" />
            <stop offset="1" stopColor="#5D78C9" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={g('w')} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#8B3DF0" />
            <stop offset=".5" stopColor="#3D6BF2" />
            <stop offset="1" stopColor="#2FE3D0" />
          </linearGradient>
          <clipPath id={g('c')}><path d={BODY[kind]} /></clipPath>
        </defs>
        <ellipse className="pal-shadow" cx="100" cy="192" rx="56" ry="7" fill={`url(#${g('s')})`} />
        <g className="pal-body">
          <path d={BODY[kind]} fill={`url(#${g('b')})`} />
          <g clipPath={`url(#${g('c')})`}>
            {kind === 'cat' ? (
              <>
                <path d="M51 39L46 60L63 52Z" fill="#F7B5C4" opacity=".8" />
                <path d="M149 39L154 60L137 52Z" fill="#F7B5C4" opacity=".8" />
                <ellipse cx="100" cy="186" rx="42" ry="16" fill="#F7B8C6" />
              </>
            ) : (
              <>
                <path className="pal-wave" d="M40 190C70 186 92 170 130 166C150 164 166 160 180 150L180 200L40 200Z" fill={`url(#${g('w')})`} opacity=".9" />
                <g className="pal-bars">
                  <rect x="124" y="142" width="9" height="16" rx="2.5" fill="#8B3DF0" style={{ ['--i' as string]: 0 }} />
                  <rect x="137" y="130" width="9" height="28" rx="2.5" fill="#3D6BF2" style={{ ['--i' as string]: 1 }} />
                  <rect x="150" y="114" width="9" height="44" rx="2.5" fill="#2FE3D0" style={{ ['--i' as string]: 2 }} />
                </g>
              </>
            )}
            <ellipse cx="72" cy="62" rx="30" ry="16" fill="#fff" opacity=".7" />
          </g>
          {blush && (
            <g className="pal-blush" fill="#FF8FAB" opacity=".45">
              <ellipse cx={l - 12} cy={y + 16} rx="9" ry="5" />
              <ellipse cx={r + 12} cy={y + 16} rx="9" ry="5" />
            </g>
          )}
          <Eyes kind={kind} mood={m} />
          <Mouth kind={kind} mood={m} level={level} />
          {m === 'love' && <path className="pal-heart" d="M160 50c-6-10-22-6-18 7 2 6 10 11 18 16 8-5 16-10 18-16 4-13-12-17-18-7z" fill="#FF5A79" />}
          {m === 'sad' && <path className="pal-tear" d={`M${l - 4} ${y + 12}q-5 9 0 12 5-3 0-12z`} fill="#7CC4FF" />}
          {m === 'think' && <g className="pal-dots" fill="#9AA7C2"><circle cx="160" cy="58" r="4" /><circle cx="172" cy="44" r="5.5" /><circle cx="186" cy="26" r="7" /></g>}
          {m === 'sleep' && <g className="pal-z" fill="#7C8DB5" fontWeight="900" fontFamily="system-ui"><text x="150" y="60" fontSize="18">z</text><text x="164" y="42" fontSize="24">z</text><text x="180" y="22" fontSize="30">Z</text></g>}
          {m === 'cheer' && <g className="pal-stars" fill="#FFC83D"><path d="M30 50l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" /><path d="M170 70l2.4 5.6 5.6 2.4-5.6 2.4-2.4 5.6-2.4-5.6-5.6-2.4 5.6-2.4z" /></g>}
        </g>
      </svg>
    </span>
  );
}
