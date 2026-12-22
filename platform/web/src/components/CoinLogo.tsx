// Kripto logotipi: avval serverdagi asl SVG (/static/coins), bo'lmasa tashqi rasm (Market),
import './fx60/fx60.css';
// u ham bo'lmasa harfli doira. USDT logotipi shu yerda chizilgan.
import { useState } from 'react';

const USDT = (
  <svg viewBox="0 0 32 32" aria-hidden="true">
    <circle cx="16" cy="16" r="16" fill="#26A17B" />
    <path fill="#fff" d="M17.9 17.4v0c-.1 0-.7.1-1.9.1-1 0-1.6 0-1.9-.1v0c-3.6-.2-6.3-.8-6.3-1.6s2.7-1.4 6.3-1.6v2.5c.3 0 .9.1 1.9.1 1.2 0 1.8-.1 1.9-.1v-2.5c3.6.2 6.3.8 6.3 1.6s-2.7 1.4-6.3 1.6zm0-3.4v-2.2h5.1V8.4H9v3.4h5.1V14c-4.1.2-7.2 1-7.2 2s3.1 1.8 7.2 2v7.1h3.8V18c4.1-.2 7.1-1 7.1-2s-3-1.8-7.1-2z" />
  </svg>
);

export function CoinLogo({ sym, src, size, className = '', remoteFirst = false }: { sym: string; src?: string; size?: number; className?: string; remoteFirst?: boolean }) {
  const s = sym.toLowerCase().replace(/^1000+(?=[a-z])/, ''); // Binance: 1000PEPE — belgisi PEPE'niki
  const [stage, setStage] = useState(remoteFirst && src ? 1 : 0); // 0 — mahalliy, 1 — tashqi, 2 — harf
  const st = size ? { width: size, height: size } : undefined;
  if (s === 'usdt') return <span className={`coin-logo ${className}`} style={st}>{USDT}</span>;
  const url = stage === 0 || stage === 0.5 ? `/static/coins/${s}.svg` : src;
  if (stage >= 2 || !url) {
    return <span className={`coin-logo letter ${className}`} style={st}>{s.slice(0, 3).toUpperCase()}</span>;
  }
  return (
    <img className={`coin-logo ${className}`} style={st} src={url} alt="" loading="lazy" decoding="async"
      onError={() => setStage((x) => (x === 0 && src ? 1 : x === 1 && remoteFirst ? 0.5 : 2))} />
  );
}
