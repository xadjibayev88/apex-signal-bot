// Kripto logotipi: avval serverdagi asl SVG (/static/coins), bo'lmasa tashqi rasm (Market),
// u ham bo'lmasa harfli doira. USDT logotipi shu yerda chizilgan.
import { useState, type CSSProperties } from 'react';
import { LOCAL_COINS } from '../state/coin-list';

export const USDT_PATH = 'M17.9 17.4v0c-.1 0-.7.1-1.9.1-1 0-1.6 0-1.9-.1v0c-3.6-.2-6.3-.8-6.3-1.6s2.7-1.4 6.3-1.6v2.5c.3 0 .9.1 1.9.1 1.2 0 1.8-.1 1.9-.1v-2.5c3.6.2 6.3.8 6.3 1.6s-2.7 1.4-6.3 1.6zm0-3.4v-2.2h5.1V8.4H9v3.4h5.1V14c-4.1.2-7.2 1-7.2 2s3.1 1.8 7.2 2v7.1h3.8V18c4.1-.2 7.1-1 7.1-2s-3-1.8-7.1-2z';
const USDT = (
  <svg viewBox="0 0 32 32" aria-hidden="true">
    <circle cx="16" cy="16" r="16" fill="#26A17B" />
    <path fill="#fff" d={USDT_PATH} />
  </svg>
);

/** Belgisi yo'q tanga uchun rang: har tanga doim o'z rangida turadi (aurora oralig'i: binafsha → moviy → yashil). */
export function coinTint(sym: string): { from: string; to: string } {
  let h = 0;
  for (const ch of sym) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const hue = 150 + (h % 130);
  return { from: `hsl(${hue} 62% 32%)`, to: `hsl(${hue + 34} 66% 25%)` };
}

type Source = 'local' | 'remote';
/** Qaysi rasm qaysi tartibda sinaladi. Bizda yo'q belgi so'ralmaydi: har ochilishda bekorga 404 bo'lardi. */
export function logoSources(coin: string, hasSrc: boolean, remoteFirst: boolean): Source[] {
  const local: Source[] = LOCAL_COINS.has(coin) ? ['local'] : [];
  const remote: Source[] = hasSrc ? ['remote'] : [];
  return remoteFirst ? [...remote, ...local] : [...local, ...remote];
}

export function CoinLogo({ sym, src, size, className = '', remoteFirst = false }: { sym: string; src?: string; size?: number; className?: string; remoteFirst?: boolean }) {
  const s = sym.toLowerCase().replace(/^1000+(?=[a-z])/, ''); // Binance: 1000PEPE — belgisi PEPE'niki
  const [failed, setFailed] = useState(0);
  const st: CSSProperties | undefined = size ? { width: size, height: size } : undefined;
  if (s === 'usdt') return <span className={`coin-logo ${className}`} style={st}>{USDT}</span>;
  const from = logoSources(s, Boolean(src), remoteFirst)[failed];
  if (!from) {
    const c = coinTint(s);
    return <span className={`coin-logo letter ${className}`} style={{ ...st, background: `linear-gradient(135deg, ${c.from}, ${c.to})` }}>{s.slice(0, 3).toUpperCase()}</span>;
  }
  return (
    <img key={from} className={`coin-logo ${className}`} style={st} src={from === 'local' ? `/static/coins/${s}.svg` : src} alt="" loading="lazy" decoding="async"
      onError={() => setFailed((n) => n + 1)} />
  );
}
