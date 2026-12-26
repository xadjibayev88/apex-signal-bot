import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** Soxta ovoz tuguni: ulangan-uzilgani ko'rinadi. */
const node = () => ({ on: false, gain: { value: 1 }, connect(x: unknown) { this.on = true; return x; }, disconnect() { this.on = false; } });
let src: ReturnType<typeof node>, proc: ReturnType<typeof node> & { onaudioprocess?: (e: unknown) => void };
const ctx = {
  sampleRate: 48000, destination: {},
  createMediaStreamSource: () => (src = node()), createGain: node, createScriptProcessor: () => (proc = node()),
};
vi.mock('../engine/uisound', () => ({ audioCtx: () => ctx }));

const track = () => { const f: Record<string, () => void> = {}; return { enabled: true, stopped: false, muted: false, readyState: 'live', stop() { this.stopped = true; }, addEventListener: (k: string, x: () => void) => { f[k] = x; }, fire: (k: string) => f[k]?.() }; };
let tracks: ReturnType<typeof track>[], ask: ReturnType<typeof vi.fn>;
const sound = () => proc.onaudioprocess?.({ inputBuffer: { getChannelData: () => Float32Array.of(0.1, 0.2) } });

/** Telegram ichi: u har so'rovda ruxsat oynasini qaytadan chiqaradi. */
function telegram() {
  const doc = Object.assign(new EventTarget(), { hidden: false });
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.stubGlobal('document', doc);
  vi.stubGlobal('window', Object.assign(new EventTarget(), { TelegramWebviewProxy: {}, setTimeout: (f: () => void, ms: number) => setTimeout(f, ms) }));
  return { hide: (on: boolean) => { doc.hidden = on; doc.dispatchEvent(new Event('visibilitychange')); }, leave: () => window.dispatchEvent(new Event('pagehide')) };
}

describe('mikrofon: bir marta berilgan ruxsat butun ochilishga yetadi', () => {
  let m: typeof import('./mic');
  beforeEach(async () => {
    vi.resetModules();
    tracks = [];
    ask = vi.fn(async () => { const t = track(); tracks.push(t); return { getTracks: () => [t] }; });
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: ask } });
    m = await import('./mic');
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('Telegram ichida oyna yopilib ochilsa ruxsat qayta so\'ralmaydi, orada ovoz olinmaydi (egasi 2026-12-26)', async () => {
    telegram();
    const hear = vi.fn();
    for (let i = 0; i < 4; i++) {
      await m.openMic(hear, () => true);
      sound();
      m.restMic(); // oyna yopildi
      sound();
      expect(tracks[0].enabled).toBe(false);
      expect(tracks[0].stopped).toBe(false);
      expect(src.on).toBe(false);
    }
    expect(ask).toHaveBeenCalledTimes(1);
    expect(hear).toHaveBeenCalledTimes(4);
  });

  it('ilova orqada qolsa, uzoq ishlatilmasa yoki yopilsa, saqlangan mikrofon ham butunlay yopiladi', async () => {
    const tg = telegram();
    const kept = async () => { await m.askMic(); m.restMic(); expect(m.warm()).toBe(true); };
    await kept(); tg.hide(true); vi.advanceTimersByTime(5000); tg.hide(false); vi.advanceTimersByTime(60_000);
    expect(m.warm()).toBe(true); // bir zum chiqib qaytdi
    tg.hide(true); vi.advanceTimersByTime(13_000);
    expect(m.warm()).toBe(false);
    tg.hide(false);
    await kept(); vi.advanceTimersByTime(16 * 60_000);
    expect(m.warm()).toBe(false);
    await kept(); tg.leave();
    expect(m.warm()).toBe(false);
    expect(tracks.every((t) => t.stopped)).toBe(true);
  });

  it('saqlab turilganda boshqa ilova olib qo\'ygan bo\'lsa, yangi oqim ochiladi', async () => {
    telegram();
    await m.askMic();
    m.restMic();
    tracks[0].muted = true;
    await m.openMic(() => undefined, () => true);
    expect(ask).toHaveBeenCalledTimes(2);
    expect(tracks[0].stopped).toBe(true);
  });

  it('oddiy brauzer ruxsatni o\'zi eslaydi: oyna yopilishi bilan mikrofon ham yopiladi', async () => {
    await m.askMic();
    m.restMic();
    expect(tracks[0].stopped).toBe(true);
  });

  it('savollar orasida ruxsat qayta so\'ralmaydi, tinglanmayotganda ovoz olinmaydi', async () => {
    const hear = vi.fn();
    for (let i = 0; i < 3; i++) {
      const mic = await m.openMic(hear, () => true);
      if (!mic || typeof mic === 'string') throw new Error('ochilmadi');
      expect(tracks[0].enabled).toBe(true);
      sound();
      mic.stop();
      sound(); // o'chirilgan: hech kimga bormaydi
      expect(tracks[0].enabled).toBe(false);
      expect(src.on).toBe(false);
    }
    expect(ask).toHaveBeenCalledTimes(1);
    expect(hear).toHaveBeenCalledTimes(3);
  });

  it('ruxsat so\'ralgach birinchi savol ham o\'sha oqimda ketadi', async () => {
    expect(await m.askMic()).toBeNull();
    expect(tracks[0].enabled).toBe(false); // hali tinglanmayapti
    await m.openMic(() => undefined, () => true);
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('oyna yopilsa mikrofon butunlay yopiladi, keyin qayta ochiladi', async () => {
    await m.askMic();
    m.closeMic();
    expect(tracks[0].stopped).toBe(true);
    expect(m.warm()).toBe(false);
    await m.askMic();
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it('ruxsat oynasi turganda ekran yopilsa, kelgan oqim darhol yopiladi va keyingi ochilishga xalaqit bermaydi', async () => {
    let give = () => undefined as void;
    const late = track();
    ask.mockImplementationOnce(() => new Promise((ok) => { give = () => ok({ getTracks: () => [late] }); }));
    const first = m.openMic(() => undefined, () => false);
    expect(m.asking()).not.toBeNull();
    m.closeMic();
    expect(await m.askMic()).toBeNull(); // yangi oyna: o'z so'rovi bilan
    give();
    expect(await first).toBeNull();
    expect(late.stopped).toBe(true);
    expect(m.warm()).toBe(true);
  });

  it('rad etilsa sababi aytiladi va yana so\'rash mumkin', async () => {
    ask.mockImplementationOnce(async () => { throw Object.assign(new Error('yo\'q'), { name: 'NotAllowedError' }); });
    expect(await m.askMic()).toBe('denied');
    expect(await m.askMic()).toBeNull();
  });

  it('qo\'ng\'iroq mikrofonni olsa, keyingi savol yangi oqim ochadi', async () => {
    await m.askMic();
    tracks[0].fire('ended');
    expect(m.warm()).toBe(false);
  });
});
