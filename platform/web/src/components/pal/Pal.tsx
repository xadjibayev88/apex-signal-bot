// Egasining maskotlari (2026-12-19): GoTopic — oq mushukcha, ApexTrader — grafikli «tomchi»,
// Safar AI — uchuvchi qalpoqli yumaloq «Puf», Voilà — beretli yumaloq «Pufik».
// SVG'da chizilgan: ko'z, qosh, og'iz, qo'llar, qizarish va tana shakli hissiyotga qarab o'zgaradi.
import { useId, type CSSProperties } from 'react';
import { usePal, type PalMood } from './pal-store';
import './pal.css';

export type PalKind = 'cat' | 'blob' | 'pilot' | 'beret';

type Props = { kind: PalKind; size?: number; mood?: PalMood | 'auto'; level?: number; className?: string; style?: CSSProperties; label?: string };

const ROUND = 'M100 44C147 44 176 76 176 116C176 156 145 184 100 184S24 156 24 116C24 76 53 44 100 44Z';
const BODY: Record<PalKind, string> = {
  cat: 'M100 48C88 48 77 49.5 67 53L58 38C55 34 50 35 49 40L43 64C33 77 27 92 27 110C27 151 59 180 100 180S173 151 173 110C173 92 167 77 157 64L151 40C150 35 145 34 142 38L133 53C123 49.5 112 48 100 48Z',
  blob: 'M100 42C139 42 156 72 160 104C163 130 180 146 176 164C172 180 140 182 100 182S28 180 24 164C20 146 37 130 40 104C44 72 61 42 100 42Z',
  pilot: ROUND,
  beret: ROUND,
};
const EYES: Record<PalKind, [number, number, number]> = { cat: [70, 130, 116], blob: [80, 116, 100], pilot: [78, 122, 112], beret: [78, 122, 112] };
const ROUNDY = (k: PalKind) => k === 'pilot' || k === 'beret';
const ARMS = (_k: PalKind) => true;
// Qo'llar joyi va uchidagi rang: [chap cx, cy, o'ng cx, uch rangi]
const ARM_AT: Record<PalKind, [number, number, number, string]> = {
  pilot: [17, 134, 183, '#CFE0FF'], beret: [17, 134, 183, '#FFC9D4'], cat: [19, 136, 181, '#F7B5C4'], blob: [24, 146, 176, '#B9C8FF'],
};

const INK = '#151821';
const LIP = '#3A1F2B';

function Brows({ kind, mood }: { kind: PalKind; mood: PalMood }) {
  const [l, r, y] = EYES[kind];
  const by = y - 16;
  // [chap qosh, o'ng qosh] — har biri boshlanish va oxirgi nuqtaning y siljishi
  const shapes: Partial<Record<PalMood, [number, number, number]>> = {
    angry: [6, -2, 0], sad: [-3, 5, 0], nervous: [-3, 5, 0], shock: [-7, -7, -6], curious: [-6, 0, -3],
    proud: [-2, -6, -3], cool: [0, 0, -2], think: [-4, 2, -2], silly: [-5, -1, -2], star: [-6, -6, -5], laugh: [-3, -3, -3],
  };
  const s = shapes[mood];
  if (!s) return null;
  const [a, b, lift] = s;
  // chap qosh: ichki uchi (o'ngda) a ga siljiydi; o'ng qosh — ko'zgu
  return (
    <g className="pal-brows" fill="none" stroke={INK} strokeWidth="3.6" strokeLinecap="round">
      <path d={`M${l - 9} ${by + lift + b}L${l + 7} ${by + lift + a}`} />
      <path d={`M${r + 9} ${by + lift + b}L${r - 7} ${by + lift + a}`} />
    </g>
  );
}

function Star({ x, y }: { x: number; y: number }) {
  const p: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? 4.4 : 10;
    p.push(`${(x + Math.cos(a) * rr).toFixed(1)} ${(y + Math.sin(a) * rr).toFixed(1)}`);
  }
  return <path d={`M${p.join('L')}Z`} fill="#FFC83D" stroke="#E79B00" strokeWidth="1.4" strokeLinejoin="round" />;
}

function Eyes({ kind, mood }: { kind: PalKind; mood: PalMood }) {
  const [l, r, y] = EYES[kind];
  const arc = (x: number) => `M${x - 8} ${y + 2}q8-10 16 0`;
  const line = (x: number) => `M${x - 8} ${y + 1}h16`;
  const squint = (x: number, dir: 1 | -1) => `M${x - 8 * dir} ${y - 5}l${14 * dir} 5l${-14 * dir} 5`;
  if (mood === 'happy' || mood === 'cheer' || mood === 'love' || mood === 'proud') {
    return <g className="pal-eyes" fill="none" stroke={INK} strokeWidth="4.6" strokeLinecap="round"><path d={arc(l)} /><path d={arc(r)} /></g>;
  }
  if (mood === 'laugh') {
    return <g className="pal-eyes" fill="none" stroke={INK} strokeWidth="4.4" strokeLinecap="round" strokeLinejoin="round"><path d={squint(l, 1)} /><path d={squint(r, -1)} /></g>;
  }
  if (mood === 'sleep') {
    return <g className="pal-eyes" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round"><path d={line(l)} /><path d={line(r)} /></g>;
  }
  if (mood === 'star') {
    return <g className="pal-eyes pal-stareyes"><Star x={l} y={y} /><Star x={r} y={y} /></g>;
  }
  if (mood === 'cool') {
    return (
      <g className="pal-eyes">
        <path d={`M${l - 16} ${y - 7}H${r + 16}`} stroke={INK} strokeWidth="3.4" strokeLinecap="round" />
        <rect x={l - 15} y={y - 8} width="28" height="16" rx="7" fill={INK} />
        <rect x={r - 13} y={y - 8} width="28" height="16" rx="7" fill={INK} />
        <path d={`M${l - 9} ${y - 3}l6 0`} stroke="#fff" strokeWidth="2.4" strokeLinecap="round" opacity=".7" />
        <path d={`M${r - 7} ${y - 3}l6 0`} stroke="#fff" strokeWidth="2.4" strokeLinecap="round" opacity=".7" />
      </g>
    );
  }
  if (mood === 'wink' || mood === 'silly') {
    return (
      <g className="pal-eyes">
        <g className="pal-look"><circle cx={l} cy={y} r="7.6" fill={INK} /><circle cx={l - 2.4} cy={y - 2.6} r="2.2" fill="#fff" /></g>
        <path d={mood === 'silly' ? squint(r, -1) : arc(r)} fill="none" stroke={INK} strokeWidth="4.4" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    );
  }
  const big = mood === 'shock' || mood === 'listen' || mood === 'curious';
  const rr = mood === 'shock' ? 9.6 : big ? 8.6 : mood === 'angry' ? 6.6 : 7.6;
  const dy = mood === 'sad' || mood === 'shy' ? 4 : mood === 'think' ? -3 : 0;
  const dx = mood === 'think' ? 4 : mood === 'shy' ? -3 : 0;
  return (
    <g className="pal-eyes">
      <g className="pal-look"><g className="pal-blink">
        <circle cx={l + dx} cy={y + dy} r={rr} fill={INK} />
        <circle cx={r + dx} cy={y + dy} r={rr} fill={INK} />
        <circle cx={l + dx - 2.4} cy={y + dy - 2.8} r={mood === 'shock' ? 3 : 2.2} fill="#fff" />
        <circle cx={r + dx - 2.4} cy={y + dy - 2.8} r={mood === 'shock' ? 3 : 2.2} fill="#fff" />
      </g></g>
    </g>
  );
}

function Mouth({ kind, mood, level }: { kind: PalKind; mood: PalMood; level: number }) {
  const [l, r, y] = EYES[kind];
  const cx = (l + r) / 2;
  const my = y + 22;
  const st = { fill: 'none', stroke: LIP, strokeWidth: 3.2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (mood) {
    case 'shock': return <ellipse className="pal-mouth" cx={cx} cy={my + 2} rx="6" ry="7.5" fill={LIP} />;
    case 'talk': return <ellipse className="pal-mouth pal-talk" cx={cx} cy={my} rx="6.5" ry={2 + Math.min(6, level * 9)} fill={LIP} />;
    case 'happy': case 'love': return <path className="pal-mouth" d={`M${cx - 7} ${my - 2}q7 8 14 0`} {...st} strokeWidth={3.4} />;
    case 'cheer': case 'star': return <path className="pal-mouth" d={`M${cx - 8} ${my - 3}q8 13 16 0z`} fill={LIP} stroke={LIP} strokeWidth="2.4" strokeLinejoin="round" />;
    case 'laugh': return (
      <g className="pal-mouth">
        <path d={`M${cx - 11} ${my - 4}q11 17 22 0z`} fill={LIP} stroke={LIP} strokeWidth="2.4" strokeLinejoin="round" />
        <path d={`M${cx - 5} ${my + 4}q5 4 10 0`} fill="#FF7A93" />
      </g>
    );
    case 'angry': return <path className="pal-mouth" d={`M${cx - 7} ${my + 1}q7 -9 14 0z`} fill={LIP} stroke={LIP} strokeWidth="2.4" strokeLinejoin="round" />;
    case 'proud': case 'cool': return <path className="pal-mouth" d={`M${cx - 6} ${my}q8 5 13 -3`} {...st} />;
    case 'shy': return <path className="pal-mouth" d={`M${cx - 6} ${my + 1}q3 -3 6 0t6 0`} {...st} strokeWidth={2.8} />;
    case 'nervous': return <path className="pal-mouth" d={`M${cx - 9} ${my + 1}q3 -4 6 0t6 0t6 0`} {...st} strokeWidth={2.8} />;
    case 'silly': return (
      <g className="pal-mouth">
        <path d={`M${cx - 7} ${my - 2}q7 7 14 0`} {...st} />
        <path className="pal-tongue" d={`M${cx - 4} ${my + 2}v4a4 4 0 0 0 8 0v-4z`} fill="#FF6F8C" />
      </g>
    );
    case 'sad': return <path className="pal-mouth" d={`M${cx - 6} ${my + 3}q6 -6 12 0`} {...st} />;
    case 'think': return <path className="pal-mouth" d={`M${cx - 3} ${my + 1}h9`} {...st} />;
    case 'wink': case 'curious': return <path className="pal-mouth" d={`M${cx - 4} ${my}q4 4 8 0`} {...st} strokeWidth={3} />;
    case 'idle': case 'listen': return ARMS(kind) ? <path className="pal-mouth" d={`M${cx - 4} ${my}q4 3.5 8 0`} {...st} strokeWidth={2.8} /> : null;
    default: return null;
  }
}

/** Qalpoq/beret — yumaloq maskotlarni bir-biridan ajratadi. */
function Hat({ kind, g }: { kind: PalKind; g: (n: string) => string }) {
  if (kind === 'pilot') {
    return (
      <g className="pal-hat">
        <path d="M46 78C50 50 74 36 100 36S150 50 154 78C140 70 122 66 100 66S60 70 46 78Z" fill={`url(#${g('h')})`} />
        <path d="M46 78C60 70 80 66 100 66S140 70 154 78" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="2.4" />
        <rect x="58" y="60" width="84" height="9" rx="4.5" fill="#3B4A7A" />
        <g className="pal-goggles">
          <circle cx="82" cy="62" r="12" fill="#BFF4FF" stroke="#3B4A7A" strokeWidth="4.4" />
          <circle cx="118" cy="62" r="12" fill="#BFF4FF" stroke="#3B4A7A" strokeWidth="4.4" />
          <path d="M76 58l6-4M112 58l6-4" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
        </g>
      </g>
    );
  }
  if (kind === 'beret') {
    return (
      <g className="pal-hat">
        <path d="M44 66C44 46 72 32 104 34C136 36 160 48 158 62C156 72 136 70 100 70S44 76 44 66Z" fill="#26305E" />
        <path d="M50 62C70 56 96 54 126 56" fill="none" stroke="#fff" strokeOpacity=".22" strokeWidth="3" strokeLinecap="round" />
        <path d="M106 34c0-6 3-9 7-10" stroke="#26305E" strokeWidth="5" strokeLinecap="round" />
      </g>
    );
  }
  return null;
}

function Arms({ kind, g }: { kind: PalKind; g: (n: string) => string }) {
  if (!ARMS(kind)) return null;
  const [lx, cy, rx, tip] = ARM_AT[kind];
  return (
    <>
      <g className="pal-arm pal-arm-l">
        <ellipse cx={lx} cy={cy} rx="15" ry="12" fill={`url(#${g('b')})`} stroke="#C9D3E6" strokeWidth="1.6" />
        <ellipse cx={lx - 8} cy={cy + 2} rx="5.5" ry="5" fill={tip} />
      </g>
      <g className="pal-arm pal-arm-r">
        <ellipse cx={rx} cy={cy} rx="15" ry="12" fill={`url(#${g('b')})`} stroke="#C9D3E6" strokeWidth="1.6" />
        <ellipse cx={rx + 8} cy={cy + 2} rx="5.5" ry="5" fill={tip} />
      </g>
    </>
  );
}

export function Pal({ kind, size = 96, mood = 'auto', level = 0, className = '', style, label }: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const g = (n: string) => `pal${uid}${n}`;
  const live = usePal();
  const m: PalMood = mood === 'auto' ? live.mood : mood;
  const [l, r, y] = EYES[kind];
  const blush = ['happy', 'cheer', 'love', 'wink', 'shock', 'shy', 'laugh', 'proud', 'star', 'silly'].includes(m) || ROUNDY(kind);
  const shyBlush = m === 'shy' || m === 'love';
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
          <linearGradient id={g('h')} x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="#7C5CFF" />
            <stop offset=".55" stopColor="#3D6BF2" />
            <stop offset="1" stopColor="#2FD8E3" />
          </linearGradient>
          <clipPath id={g('c')}><path d={BODY[kind]} /></clipPath>
        </defs>
        <ellipse className="pal-shadow" cx="100" cy="192" rx="56" ry="7" fill={`url(#${g('s')})`} />
        <g className="pal-body">
          <path d={BODY[kind]} fill={`url(#${g('b')})`} />
          <g clipPath={`url(#${g('c')})`}>
            {kind === 'cat' && (
              <>
                <path d="M51 39L46 60L63 52Z" fill="#F7B5C4" opacity=".8" />
                <path d="M149 39L154 60L137 52Z" fill="#F7B5C4" opacity=".8" />
                <ellipse cx="100" cy="186" rx="42" ry="16" fill="#F7B8C6" />
              </>
            )}
            {kind === 'blob' && (
              <>
                <path className="pal-wave" d="M40 190C70 186 92 170 130 166C150 164 166 160 180 150L180 200L40 200Z" fill={`url(#${g('w')})`} opacity=".9" />
                <g className="pal-bars">
                  <rect x="124" y="142" width="9" height="16" rx="2.5" fill="#8B3DF0" style={{ ['--i' as string]: 0 }} />
                  <rect x="137" y="130" width="9" height="28" rx="2.5" fill="#3D6BF2" style={{ ['--i' as string]: 1 }} />
                  <rect x="150" y="114" width="9" height="44" rx="2.5" fill="#2FE3D0" style={{ ['--i' as string]: 2 }} />
                </g>
              </>
            )}
            {kind === 'pilot' && <ellipse cx="100" cy="190" rx="46" ry="14" fill={`url(#${g('w')})`} opacity=".35" />}
            {kind === 'beret' && (
              <g>
                <path d="M54 168C80 178 120 178 146 168L150 186H50Z" fill="#E8394B" />
                <path d="M58 172C84 180 116 180 142 172" fill="none" stroke="#fff" strokeWidth="3" strokeDasharray="7 6" opacity=".85" />
              </g>
            )}
            <ellipse cx="72" cy="66" rx="30" ry="16" fill="#fff" opacity=".7" />
          </g>
          <Hat kind={kind} g={g} />
          <Arms kind={kind} g={g} />
          {blush && (
            <g className="pal-blush" fill="#FF8FAB" opacity={shyBlush ? '.75' : '.45'}>
              <ellipse cx={l - 12} cy={y + 16} rx={shyBlush ? 11 : 9} ry={shyBlush ? 6 : 5} />
              <ellipse cx={r + 12} cy={y + 16} rx={shyBlush ? 11 : 9} ry={shyBlush ? 6 : 5} />
            </g>
          )}
          <Brows kind={kind} mood={m} />
          <Eyes kind={kind} mood={m} />
          <Mouth kind={kind} mood={m} level={level} />
          {m === 'love' && <path className="pal-heart" d="M160 50c-6-10-22-6-18 7 2 6 10 11 18 16 8-5 16-10 18-16 4-13-12-17-18-7z" fill="#FF5A79" />}
          {(m === 'sad' || m === 'laugh') && <path className="pal-tear" d={`M${l - 4} ${y + 12}q-5 9 0 12 5-3 0-12z`} fill="#7CC4FF" />}
          {m === 'nervous' && <path className="pal-sweat" d={`M${r + 18} ${y - 22}q-7 11 0 14 7-3 0-14z`} fill="#7CC4FF" />}
          {m === 'angry' && <path className="pal-vein" d="M150 54l6 6m0-6l-6 6m10-2l5 5m0-5l-5 5" stroke="#FF5A5A" strokeWidth="3.4" strokeLinecap="round" />}
          {m === 'think' && <g className="pal-dots" fill="#9AA7C2"><circle cx="160" cy="58" r="4" /><circle cx="172" cy="44" r="5.5" /><circle cx="186" cy="26" r="7" /></g>}
          {m === 'sleep' && <g className="pal-z" fill="#7C8DB5" fontWeight="900" fontFamily="system-ui"><text x="150" y="60" fontSize="18">z</text><text x="164" y="42" fontSize="24">z</text><text x="180" y="22" fontSize="30">Z</text></g>}
          {(m === 'cheer' || m === 'star' || m === 'proud') && <g className="pal-stars" fill="#FFC83D"><path d="M30 50l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" /><path d="M170 70l2.4 5.6 5.6 2.4-5.6 2.4-2.4 5.6-2.4-5.6-5.6-2.4 5.6-2.4z" /></g>}
        </g>
      </svg>
    </span>
  );
}
