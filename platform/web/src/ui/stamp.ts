// Shisha tanganing (`token`) yuziga tushadigan logotip: serverdagi SVG → tashqi rasm → harflar. Natija — 256×256 doira.
import { LOCAL_COINS } from '../state/coin-list';
import { USDT_PATH, coinTint } from '../components/CoinLogo';

const SIZE = 256;
const picture = (src: string, cors = false): Promise<HTMLImageElement> => { const i = new Image(); if (cors) i.crossOrigin = 'anonymous'; i.src = src; return i.decode().then(() => i); };
/** Bir xil tanga: 1000PEPE — PEPE. */
export const plain = (sym: string): string => sym.toLowerCase().replace(/^1000+(?=[a-z])/, '');

function letters(g: CanvasRenderingContext2D, s: string): void {
  const c = coinTint(s), f = g.createLinearGradient(0, 0, SIZE, SIZE);
  f.addColorStop(0, c.from); f.addColorStop(1, c.to);
  g.fillStyle = f; g.fillRect(0, 0, SIZE, SIZE);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `600 ${s.length > 2 ? 84 : 108}px Onest, sans-serif`;
  g.fillText(s.slice(0, 3).toUpperCase(), SIZE / 2, SIZE / 2 + 6);
}
function tether(g: CanvasRenderingContext2D): void {
  g.fillStyle = '#26A17B'; g.fillRect(0, 0, SIZE, SIZE);
  g.scale(SIZE / 32, SIZE / 32); g.fillStyle = '#fff'; g.fill(new Path2D(USDT_PATH));
}

/** `key` — «belgi|tashqi rasm manzili». */
export async function drawStamp(key: string): Promise<HTMLCanvasElement> {
  const at = key.indexOf('|'), s = plain(key.slice(0, at)), src = key.slice(at + 1), c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = c.height = SIZE;
  g.beginPath(); g.arc(SIZE / 2, SIZE / 2, SIZE / 2 - 1, 0, 2 * Math.PI); g.clip();
  if (s === 'usdt') { tether(g); return c; }
  const img = await (LOCAL_COINS.has(s) ? picture(`/static/coins/${s}.svg`) : Promise.reject(new Error('none'))).catch(() => (src ? picture(src, true) : null)).catch(() => null);
  if (img) { g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, SIZE, SIZE); } else letters(g, s);
  return c;
}
