import { readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { soundFor } from './uisound';

/** DOM'siz element: `is` — o'zi mos keladigan, `inside` — ota-onasi mos keladigan selektor bo'laklari. */
const el = (is: string[], attrs: Record<string, string> = {}, inside: string[] = []): Element => {
  const hit = (sel: string, list: string[]) => sel.split(',').some((s) => list.includes(s.trim()));
  return { matches: (s: string) => hit(s, is), closest: (s: string) => (hit(s, [...is, ...inside]) ? {} : null), getAttribute: (n: string) => attrs[n] ?? null } as unknown as Element;
};

describe('interfeys ovozlari', () => {
  it('oddiy tugma, bo\'lim, tanlov va menyu har xil ovoz beradi', () => {
    expect(soundFor(el([]))).toBe('tap');
    expect(soundFor(el([], {}, ['.nx-dock']))).toBe('tab');
    expect(soundFor(el(['.nx-seg button']))).toBe('select');
    expect(soundFor(el(['[role="tab"]']))).toBe('select');
    expect(soundFor(el(['.nx-btn:not(.ghost)']))).toBe('main');
  });
  it('almashtirgich keyingi holatining ovozini beradi', () => {
    expect(soundFor(el(['[role="switch"]'], { 'aria-checked': 'false' }))).toBe('on');
    expect(soundFor(el(['[role="switch"]'], { 'aria-checked': 'true' }))).toBe('off');
  });
  it('bosib turish tugmasi va kiritish maydoni jim', () => {
    expect(soundFor(el(['[data-sfx="off"]']))).toBeNull();
    expect(soundFor(el(['input']))).toBeNull();
  });
  it('hamma ovoz fayli joyida va yengil', () => {
    const files = readdirSync('public/sfx/ui');
    for (const f of ['bosish', 'asosiy', 'tanlov', 'bolim', 'yoqish', 'ochirish', 'ochildi', 'yopildi', 'klavish', 'domino', 'zarba', 'yotdi', 'yutuq', 'xato']) expect(files).toContain(`${f}.wav`);
    expect(files.reduce((n, f) => n + statSync(`public/sfx/ui/${f}`).size, 0)).toBeLessThan(160_000);
  });
});
