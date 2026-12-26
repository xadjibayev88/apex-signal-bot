import { describe, expect, it } from 'vitest';
import { phase } from '../ui/skinDial';
import { around } from './aura';
import { clean, CPS, Pace, words } from './pace';
import { fromBase64, loudness, toBase64, toPcm16 } from './pcm';
import { symOf } from './tools';

describe('ovoz bo\'laklari', () => {
  it('48 kHz ovoz 16 kHz PCM16 ga tushadi va base64 dan o\'zgarmay qaytadi', () => {
    const x = Float32Array.from({ length: 4800 }, (_, i) => Math.sin((i / 48000) * 2 * Math.PI * 200) * 0.5);
    const pcm = toPcm16(x, 48000), back = fromBase64(toBase64(pcm));
    expect(back.length).toBe(1600);
    expect(Math.max(...back) / 0x7fff).toBeCloseTo(0.5, 1);
    expect(toPcm16(Float32Array.of(2, -2, 2, -2), 16000)).toEqual(new Uint8Array(Int16Array.of(0x7fff, -0x7fff, 0x7fff, -0x7fff).buffer));
  });
  it('balandlik 0…1 oralig\'ida', () => {
    expect(loudness(0)).toBe(0);
    expect(loudness(1)).toBe(1);
    expect(loudness(0.05)).toBeGreaterThan(0.5);
  });
});

describe('javob so\'zlari ovoz bilan birga ochiladi', () => {
  const text = 'Bitkoin hozir to\'qson sakkiz ming dollar atrofida.';
  it('ovoz tugashi bilan matn ham to\'liq ochiladi, hech qachon orqaga qaytmaydi', () => {
    const p = new Pace();
    p.add(text); p.sound(3.2); p.end();
    let last = 0;
    for (let t = 0; t <= 3.2; t += 0.05) { const n = p.read(t); expect(n).toBeGreaterThanOrEqual(last); last = n; }
    expect(last).toBe(text.length);
  });
  it('uzunlik noma\'lum paytda o\'rtacha gapirish tezligi bilan yuradi', () => {
    const p = new Pace();
    p.add(text.repeat(3)); p.sound(1);
    expect(p.read(1)).toBe(CPS);
  });
  it('kechikkan matn ham yo\'qolmaydi', () => {
    const p = new Pace();
    p.sound(2);
    expect(p.read(1.5)).toBe(0);
    p.add('Kechikdi'); p.end();
    expect(p.read(2)).toBe(8);
  });
  it('so\'zlar o\'rni va texnik belgilar', () => {
    expect(words('Bir  ikki uch').map((w) => w.at)).toEqual([0, 5, 10]);
    expect(clean('<noise> *Bitkoin* [laughs]\nko\'tarildi')).toBe(' Bitkoin ko\'tarildi');
  });
});

describe('yorug\'lik va tugma', () => {
  it('nuqta ekran chetidan chiqmaydi va pastki o\'rtadan boshlanadi', () => {
    expect(around(0, 390, 844)).toEqual([195, 0]);
    expect(around(0.5, 390, 844)).toEqual([195, 844]);
    for (let k = -1; k < 2; k += 0.013) { const [x, y] = around(k, 390, 844); expect(x === 0 || x === 390 || y === 0 || y === 844).toBe(true); expect(x >= 0 && x <= 390 && y >= 0 && y <= 844).toBe(true); }
  });
  it('kun/tun tugmasi: bosh va oxirgi holat aniq', () => {
    const day = phase(0), night = phase(1);
    expect(day.x).toBeCloseTo(-1); expect(night.x).toBeCloseTo(1);
    expect(day.light).toBeGreaterThan(night.light);
    expect(night.moon).toBeCloseTo(1); expect(day.moon).toBeCloseTo(0);
    expect(phase(0.5).ring).toBeGreaterThan(0.5); // o'rtada — quyosh tutilishi
  });
});

it('tanga belgisi: nomi, juftligi va belgisi bitta tangaga keladi', () => {
  expect(['BTC', 'btcusdt', 'Bitcoin', '$BTC', 'BTC/USDT'].map(symOf)).toEqual(['BTC', 'BTC', 'BTC', 'BTC', 'BTC']);
  expect(symOf('USDT')).toBe('USDT');
  expect(symOf(undefined)).toBe('');
});
