import { readFileSync } from 'node:fs';
// PIN tovushi: birinchi raqamdan eshitiladi — fayl kelmagan, brauzer ovozni hali ochmagan yoki internet uzilgan bo'lsa ham.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Src = { buffer: { from: string } | null; started: boolean };
let ctxs: FakeCtx[] = [];
let on: Record<string, (() => void)[]> = {};
let sound: string | null = null;

class FakeCtx {
  state = 'suspended'; sampleRate = 48000; currentTime = 0; baseLatency = 0; destination = {}; played: Src[] = []; resumed = 0;
  constructor() { ctxs.push(this); }
  resume() { this.resumed++; return Promise.resolve(); }
  createBuffer(_c: number, n: number) { const d = new Float32Array(n); return { from: 'zaxira', length: n, getChannelData: () => d }; }
  createGain() { return { gain: { value: 0 }, connect: (x: unknown) => x }; }
  createBufferSource() {
    const s = { buffer: null, started: false, playbackRate: { value: 1 }, connect: (x: unknown) => x, start() { s.started = true; } } as Src & Record<string, unknown>;
    this.played.push(s);
    return s;
  }
}
class FakeOffline { decodeAudioData() { return Promise.resolve({ from: 'fayl' }); } }

const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
const names = (f: ReturnType<typeof vi.fn>) => f.mock.calls.map((c) => String(c[0]).replace(/.*\/|\.wav/g, ''));
const never = () => new Promise<never>(() => undefined);
const wav = () => Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) });

beforeEach(() => {
  ctxs = []; on = {}; sound = null;
  vi.resetModules();
  vi.stubGlobal('window', { AudioContext: FakeCtx, OfflineAudioContext: FakeOffline, addEventListener: (e: string, f: () => void) => { (on[e] ??= []).push(f); } });
  vi.stubGlobal('localStorage', { getItem: () => sound, setItem: () => undefined });
});
afterEach(() => vi.unstubAllGlobals());

describe('PIN tovushi', () => {
  it('fayl hali kelmagan: birinchi raqamda zaxira «tiq» chalinadi', async () => {
    vi.stubGlobal('fetch', vi.fn(never));
    const { uiSound, warmPinSound } = await import('./uisound');
    warmPinSound();
    expect(uiSound('key')).toBe(true);
    expect(ctxs[0].played).toHaveLength(1);
    expect(ctxs[0].played[0]).toMatchObject({ started: true, buffer: { from: 'zaxira' } });
  });
  it('toshlar fayli kelmagan bo\'lsa ham zarba, tosh va yotish chalinadi', async () => {
    vi.stubGlobal('fetch', vi.fn(never));
    const { uiSound } = await import('./uisound');
    for (const k of ['strike', 'stone', 'rest'] as const) expect(uiSound(k, { delay: 170 })).toBe(true);
    expect(ctxs[0].played.map((s) => s.buffer?.from)).toEqual(['zaxira', 'zaxira', 'zaxira']);
    expect(uiSound('correct')).toBe(false);
  });
  it('har bir tosh alohida chalinadi; «Kam harakat»da bitta zarba qoladi', async () => {
    const { hitSounds } = await import('../ui/pinStage');
    for (const n of [4, 6]) {
      const all = hitSounds(n, false);
      expect(all.map(([k]) => k)).toEqual(['strike', ...new Array(n - 1).fill('stone'), 'rest']);
      const at = all.map(([, o]) => o.delay ?? 0);
      expect(at).toEqual([...at].sort((a, b) => a - b));
    }
    expect(hitSounds(4, true)).toEqual([['stone', {}]]);
  });
  it("PIN sahnasi yengil rejimga (`lite`) bog'lanmagan: sekin telefonda ham toshlar yiqiladi va ovoz beradi", () => {
    expect(readFileSync('src/components/PinLock.tsx', 'utf8')).not.toMatch(/uiMotionAllowed|engine\/motion'/);
  });
  it("PIN tovushlari ekran tinchishini kutmay so'raladi, klavish birinchi; kelgach fayl chalinadi", async () => {
    const f = vi.fn(wav);
    vi.stubGlobal('fetch', f);
    const { uiSound, warmPinSound } = await import('./uisound');
    warmPinSound(); warmPinSound();
    expect(names(f)).toEqual(['klavish', 'zarba', 'domino', 'yotdi', 'xato', 'yutuq']);
    await settle();
    uiSound('key');
    expect(ctxs[0].played[0].buffer?.from).toBe('fayl');
    expect(uiSound('stone')).toBe(true);
  });
  it("yuklanmay qolgan tovush keyingi PIN ekranida qayta so'raladi", async () => {
    const f = vi.fn(() => Promise.reject(new Error('internet')));
    vi.stubGlobal('fetch', f);
    const { warmPinSound } = await import('./uisound');
    warmPinSound(); await settle(); warmPinSound();
    expect(f).toHaveBeenCalledTimes(12);
  });
  it("«Ovoz effektlari» o'chiq: jim va hech narsa yuklanmaydi", async () => {
    sound = 'off';
    const f = vi.fn(never);
    vi.stubGlobal('fetch', f);
    const { uiSound, warmPinSound } = await import('./uisound');
    warmPinSound();
    expect(uiSound('key')).toBe(false);
    expect(f).not.toHaveBeenCalled();
    expect(ctxs).toHaveLength(0);
  });
  it("barmoq ko'tarilganda kutib turgan ovoz uyg'otiladi, ishlayotganiga tegilmaydi", async () => {
    vi.stubGlobal('fetch', vi.fn(never));
    vi.stubGlobal('document', { documentElement: { dataset: {} }, images: [], body: {}, querySelectorAll: () => [] });
    vi.stubGlobal('MutationObserver', class { observe() { /* sinovda kerak emas */ } });
    Object.assign(window, { setTimeout: () => 0, clearTimeout: () => undefined, removeEventListener: () => undefined });
    const { installUiSound, uiSound } = await import('./uisound');
    installUiSound();
    const up = () => on.pointerup.forEach((g) => g());
    up();
    expect(ctxs).toHaveLength(0);
    uiSound('key');
    const before = ctxs[0].resumed;
    up();
    expect(ctxs[0].resumed).toBe(before + 1);
    ctxs[0].state = 'running';
    up();
    expect(ctxs[0].resumed).toBe(before + 1);
  });
});
