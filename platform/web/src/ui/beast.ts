// Jonli shisha shakllar sahnasi (buqa, ayiq, raketa, tanga, qalqon, shamlar…). WebGL tuval bitta: oxirgi paydo bo'lgan shakl uni o'z o'rniga
// oladi (nusxa olinmaydi, eng yengil yo'l). Ekranda yana shakl bo'lsa, o'sha tuvalda navbat bilan chizilib, o'z kichik tuvaliga ko'chiriladi.
// Shaklning o'zi nima qilishini engine/beastLife.ts, rocketLife.ts va thingLife.ts hal qiladi; bu yerda — vaqt, joy, quvvat. Ko'rinmasa — chizilmaydi.
import { WARM_EVENT, currentSkin } from '../engine/theme';
import { animal } from '../engine/beastLife';
import { clamp, type Life } from '../engine/life';
import { rocket } from '../engine/rocketLife';
import { thing } from '../engine/thingLife';
import { BeastPainter, OVER, isThing, type LiveKind } from './beastPaint';

/** Ilova tinchigach shu tartibda bittalab yuklanadi (ko'p ochiladigan sahifalarniki oldin). */
const KINDS: readonly LiveKind[] = ['coin', 'signal', 'halo', 'candles', 'gem', 'arrow', 'bull', 'bear', 'shield', 'token', 'talk', 'rocket', 'stack', 'gears', 'lock', 'key', 'bolt', 'star', 'plug'];
const MAX_PX = 760;
/** Telefon kuchi o'lchab boriladi: kadr cho'zilsa avval o'lcham, keyin (tinch turganda) kadr soni kamayadi. `side` — yonidagi shakllar oralig'i (ms). */
const TIERS = [{ dpr: 3, rest: 10, move: 0, side: 30 }, { dpr: 1.7, rest: 30, move: 0, side: 45 }, { dpr: 1.3, rest: 45, move: 30, side: 90 }] as const;
const SIDE_MOVE_MS = 14;
/** Tuval kerakligidan shuncha barobargacha katta bo'lsa qayta yaratilmaydi: sahifa almashganda silliq qoladi. */
const ROOMY = 1.2;
const SLOW_MS = 21;
/** Kun va tun almashayotganda: yorug'lik silliq yursin, shakl siyrakroq chiziladi. */
const REVEAL_MS = 80;
const PROBE_FRAMES = 36;
/** Sinov kadri shu o'lchamda chiziladi; shuncha ms dan uzoq chizgan telefon darrov yengilroq pog'onadan boshlaydi. */
const TRY_PX = 256;
const TRY_MS = [8, 16] as const;
const TRY_AFTER_MS = 600;
/** Shuncha vaqt ko'rinmay qaytsa (masalan, sahifaga qayta kirildi) shakl darrov biror ish ko'rsatadi. */
const AWAY_MS = 1500;
/** Shu blokning istalgan joyi bosilsa, ichidagi shakl javob beradi. */
const ZONE = '.px-pick, .px-strat, .sheet, .aur, .nx-card, .nx-guest, .px-wiz, .nx-top, .nm-cp-hero, .nx-id-ava, .ct-shield, .ch-h';

/** Sahifani yopib turadigan oynalar (hammasi body'ga qo'yiladi, engine/leave.ts): ortida qolgan shakl to'xtaydi, quvvat oynaga qoladi. */
const COVERS = ['.modal-back', '.px-wiz', '.nx-ai', '.vs', '.nm-cp', '.aur', '.vault'].map((c) => `body > ${c}:not(.bye)`).join(', ');

/** `box` — o'rnining eni (px), `at` — oxirgi hisob vaqti, `flat` — asosiy tuval boshqada bo'lgandagi o'z tuvali, `stamp` — tanga yuzidagi logotip. */
interface Show { host: HTMLElement; kind: LiveKind; stamp?: string; box: number; life: Life; seen: boolean; left: number; drawn: boolean; at: number; flat: HTMLCanvasElement | null }

let painter: BeastPainter | null = null;
let shows: Show[] = [];
/** Asosiy tuval shu shaklning o'rnida turibdi. */
let lead: Show | null = null;
/** Eng ustidagi oyna. */
let cover: Element | null = null;
let raf = 0;
let tick = 0;
let tier = 0;
let slow = 0;
let probe = 0;
let losses = 0;
let tried = false;
let askAt = 0;

/** `from` — necha px o'ngdan kirib keladi; 0 — joyida turibdi. */
export const life = (kind: LiveKind, from: number): Life => (isThing(kind) ? thing(kind, from) : kind === 'rocket' ? rocket(from) : animal(kind, from));

const dress = (c: HTMLCanvasElement, name: string): HTMLCanvasElement => {
  c.className = name;
  c.style.cssText = `position:absolute;left:${-(OVER - 1) * 50}%;top:${-(OVER - 1) * 50}%;width:${OVER * 100}%;height:${OVER * 100}%;max-width:none;pointer-events:none`;
  return c;
};

/** Yorug'lik va shader oldindan tayyorlanadi, keyin modellar bittalab keladi: oyna ochilganda shakl kutmasdan chiqadi. */
export async function warm(): Promise<void> {
  if (!painter) {
    const p = new BeastPainter();
    dress(p.canvas, 'beast-gl').addEventListener('webglcontextlost', (e) => { e.preventDefault(); drop(); });
    painter = p;
  }
  const p = painter, skin = currentSkin();
  await p.light(skin);
  void stock(p);
}

async function stock(p: BeastPainter): Promise<void> {
  for (const kind of KINDS) {
    if (p !== painter) return;
    await p.model(kind).catch(() => undefined);
    const skin = currentSkin();
    if (p !== painter || lead || !p.has(kind, skin)) continue;
    p.resize(96); // birinchi chizish sekin bo'ladi: uni ekranda emas, shu yerda o'tkazamiz
    p.draw(kind, skin, still(kind));
  }
  window.setTimeout(() => test(p), TRY_AFTER_MS); // videokarta navbatini tugatib olsin: sinov uni kutib turmaydi
}

const still = (kind: LiveKind): Float32Array => { const l = life(kind, 0); l.step(0, 96, false); return l.mats; };

/** Telefon kuchini bir marta, ekranda hech narsa chizilmayotganda o'lchaydi: kuchsizida birinchi sahifa almashishdayoq silliq bo'ladi. */
function test(p: BeastPainter): void {
  const kind = KINDS[0], skin = currentSkin();
  if (tried || p !== painter || lead || document.hidden || !p.has(kind, skin)) return;
  tried = true;
  p.resize(TRY_PX);
  const mats = still(kind), ms = Math.min(...[0, 1, 2].map(() => p.time(kind, skin, mats)));
  tier = Math.max(tier, TRY_MS.filter((lim) => ms > lim).length);
}

export const ready = (kind: LiveKind): boolean => !!painter?.has(kind, currentSkin());

/** Video karta tuvalni tortib oldi: asosiy shakl rasmiga qaytadi (yonidagilar oxirgi kadrida turadi), keyin qaytadan quriladi. */
function drop(): void {
  cancelAnimationFrame(raf);
  raf = 0;
  lead?.host.classList.remove('live');
  painter?.canvas.remove();
  painter = null;
  lead = null;
  if (++losses < 5) window.setTimeout(revive, 400);
}

/** Tuval yo'qolgan bo'lsa (ilova fondan qaytdi) qaytadan quradi; shu paytgacha rasm turadi. */
function revive(): void {
  if (!painter && shows.length && !document.hidden) void warm().then(() => shows.forEach(fetchModel)).catch(() => undefined);
}

const fetchModel = (s: Show): void => { void painter?.model(s.kind).then(() => pick()).catch(() => undefined); if (s.stamp) void painter?.stamp(s.stamp).catch(() => undefined); };

/** `enter` — birinchi ko'ringanda ekranga o'zi kirib kelsin (faqat hammasi tayyor bo'lsa). Qaytaradi: to'xtatuvchi. */
export function show(host: HTMLElement, kind: LiveKind, enter: boolean, stamp?: string): () => void {
  let s: Show | null = null;
  const io = new IntersectionObserver(([e]) => {
    if (!s) return;
    const back = e.isIntersecting && !s.seen;
    if (back && performance.now() - s.left > AWAY_MS) s.life.hello?.();
    if (!e.isIntersecting && s.seen) s.left = performance.now();
    s.seen = e.isIntersecting;
    pick(back && lead && shows.indexOf(s) > shows.indexOf(lead) ? s : undefined);
  }, { rootMargin: '40px' });
  // O'lchamni brauzer o'zi aytadi — joylashuv hisoblangach, lekin hali chizilmasdan: sahifa ikki marta hisoblanmaydi, shakl esa kechikmaydi
  const ro = new ResizeObserver(([e]) => {
    const box = Math.round(e.contentRect.width);
    if (s) { const turned = !s.box !== !box; s.box = box; if (turned) pick(); return; } // 0 — sahifasi yopildi
    if (!box) return;
    const come = enter && ready(kind);
    if (come) host.classList.add('in'); // CSS'dagi kirish harakati kerak emas
    s = { host, kind, stamp, box, life: life(kind, come ? Math.min(230, window.innerWidth - host.getBoundingClientRect().left + 30) : 0), seen: true, left: 0, drawn: false, at: 0, flat: null };
    shows.push(s);
    io.observe(host);
    if (painter?.owns(kind)) { if (stamp) void painter.stamp(stamp).catch(() => undefined); pick(s); } else fetchModel(s);
    revive();
  });
  ro.observe(host);
  return () => {
    ro.disconnect();
    io.disconnect();
    if (!s) return;
    shows = shows.filter((x) => x !== s);
    s.flat?.remove();
    if (lead === s) { lead = null; painter?.canvas.remove(); pick(); }
  };
}

/** Yopiq bo'lim DOM'da qoladi (App.tsx, `hidden`): undagi shakl ko'rinmaydi. */
const shown = (s: Show): boolean => s.seen && s.box > 0 && s.host.isConnected && !s.host.closest('[hidden]');
const open = (s: Show): boolean => !cover || cover.contains(s.host);

/** Asosiy tuval kimniki: yangi kelganniki, u ketguncha o'zgarmaydi. Eski egasi ko'rinib turgan bo'lsa o'z tuvalida davom etadi. */
function pick(fresh?: Show): void {
  const p = painter;
  if (!p) return;
  const seen = shows.filter((s) => shown(s) && p.owns(s.kind));
  const free = seen.filter(open), keep = lead && seen.includes(lead) ? lead : null;
  const next = fresh && free.includes(fresh) ? fresh : keep && open(keep) ? keep : free[free.length - 1] ?? keep;
  if (next !== lead) {
    const old = lead, at = performance.now();
    lead = next;
    if (old?.drawn && seen.includes(old)) paint(p, old, at); else old?.host.classList.remove('live');
    if (next) {
      next.host.append(p.canvas);
      if (next.flat) { paint(p, next, at); next.flat.remove(); next.flat = null; }
    } else p.canvas.remove();
  }
  wake();
}

function wake(): void {
  if (raf || !lead || !painter || document.hidden || !open(lead)) return;
  tick = performance.now();
  frame(tick);
}

/** Kadrlar orasi doim uzun chiqsa bir pog'ona yengilroq chiziladi. */
function weigh(gap: number): void {
  if (gap > 120 || tier === TIERS.length - 1) return; // bir martalik to'xtash hisobga kirmaydi
  slow += gap;
  if (++probe < PROBE_FRAMES) return;
  if (slow / probe > SLOW_MS) tier++;
  slow = probe = 0;
}

const leaving = (s: Show): boolean => s.host.dataset.run !== undefined;

function frame(at: number): void {
  raf = 0;
  const s = lead, p = painter;
  if (!s || !p || document.hidden || !open(s)) return;
  raf = requestAnimationFrame(frame);
  weigh(at - tick);
  tick = at;
  const skin = currentSkin(), { rest, move, side } = TIERS[tier];
  if (!p.has(s.kind, skin)) { // ko'rinish almashdi: yangi yorug'lik kelguncha oxirgi kadr turadi
    if (at >= askAt) { askAt = at + 4000; void p.light(skin).then(() => { askAt = 0; }).catch(() => undefined); }
    return;
  }
  if (document.documentElement.dataset.reveal && s.drawn && at - s.at < REVEAL_MS) return;
  // Har kadrda yonidagilardan ko'pi bilan bittasi, asosiysi har doim eng oxirida chiziladi (tuval uning o'rnida turibdi)
  const other = shows.filter((x) => x !== s && shown(x) && open(x) && p.owns(x.kind) && at - x.at >= (x.life.busy ? Math.max(move, SIDE_MOVE_MS) : side)).sort((a, b) => a.at - b.at)[0];
  if (other) paint(p, other, at);
  if (other || !s.drawn || at - s.at >= (s.life.busy || leaving(s) ? move : rest)) paint(p, s, at);
}

/** Bitta shaklning bitta kadri: asosiysi — o'z joyida, yonidagisi — chizilib, o'z tuvaliga ko'chiriladi. */
function paint(p: BeastPainter, s: Show, at: number): void {
  const { box } = s, off = leaving(s), main = s === lead;
  if (!box) return;
  // Kirishdan keyin 1.5 barobar kattalashadi (ui/auth.css): o'shanda ham tiniq qolsin
  let px = Math.min(off && !tier ? 1100 : MAX_PX, Math.round(box * OVER * (off ? 1.5 : 1) * Math.min(window.devicePixelRatio || 1, TIERS[tier].dpr)));
  const has = p.canvas.width;
  if (main) { if (has < px || has > px * ROOMY) p.resize(px); else px = has; } else px = Math.min(px, has);
  s.life.step(s.at ? clamp((at - s.at) / 1000, 0, 0.05) : 0, box, off);
  s.at = at;
  p.draw(s.kind, currentSkin(), s.life.mats, s.life.glow, px, Math.max(0, -s.life.place.y / box), s.stamp);
  let c = p.canvas;
  if (!main) {
    c = s.flat ??= dress(document.createElement('canvas'), 'beast-2d');
    if (c.width !== px) c.width = c.height = px;
    const g = c.getContext('2d')!;
    g.globalCompositeOperation = 'copy';
    g.drawImage(p.canvas, 0, p.canvas.height - px, px, px, 0, 0, px, px);
    if (c.parentNode !== s.host) s.host.append(c);
  }
  const { x, y, scale, alpha } = s.life.place;
  c.style.transform = Math.abs(x) + Math.abs(y) > 0.05 || scale !== 1 ? `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(3)})` : '';
  c.style.opacity = alpha < 1 ? alpha.toFixed(3) : '';
  s.drawn = true;
  if (!s.host.classList.contains('live')) s.host.classList.add('live');
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { wake(); revive(); });
  window.addEventListener(WARM_EVENT, () => { (['light', 'dark'] as const).forEach((skin) => void painter?.light(skin).catch(() => undefined)); });
  const look = () => { const all = document.querySelectorAll(COVERS); cover = all[all.length - 1] ?? null; if (shows.length) pick(); };
  look();
  new MutationObserver(look).observe(document.body, { childList: true });
  // Bo'lim almashgan zahoti: eskisining shakli to'xtaydi, yangisiniki o'sha kadrning o'zida chiziladi
  new MutationObserver(() => { if (shows.length) pick(); }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
  document.addEventListener('pointerdown', (e) => {
    const t = e.target as Element | null;
    if (!t?.closest) return;
    for (const s of shows) {
      if (!shown(s) || !open(s) || !s.host.closest(ZONE)?.contains(t)) continue;
      const r = s.host.getBoundingClientRect();
      s.life.poke(clamp((e.clientX - r.left - r.width / 2) / 160, -1, 1));
    }
  }, { passive: true, capture: true });
}
