import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const DIR = new URL('.', import.meta.url).pathname;
const css = readdirSync(DIR).filter((f) => f.endsWith('.css')).map((f) => readFileSync(DIR + f, 'utf8')).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
/** Selektorning o'z qoidasidagi qatlam raqami. */
const layer = (sel: string): number => {
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!m[1].split(',').some((s) => s.trim() === sel)) continue;
    const z = /z-index:\s*(-?\d+)/.exec(m[2]);
    if (z) return Number(z[1]);
  }
  throw new Error(`qatlam topilmadi: ${sel}`);
};

describe('oynalar qatlami', () => {
  it('savol oynasi har qanday to\'liq ekranli oyna ustida: aks holda «Yopish» ishlamayotgandek ko\'rinadi (egasi 2026-12-26)', () => {
    const ask = layer('.modal-back.ask');
    for (const w of ['.modal-back', '.px-wiz', '.aur', '.vs', '.nx-ai', '.vault', '.nm-cp']) expect(ask, w).toBeGreaterThan(layer(w));
    expect(layer('.toast')).toBeGreaterThan(ask); // qisqa xabar savol ustida ham ko'rinadi
  });
});
