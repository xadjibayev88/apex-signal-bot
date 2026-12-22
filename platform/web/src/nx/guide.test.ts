import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement, Fragment } from 'react';
import { GUIDE } from './BinanceGuide';

const text = (n: number) => renderToStaticMarkup(createElement(Fragment, null, ...GUIDE[n].do, GUIDE[n].warn)).replace(/<[^>]+>/g, '');

describe("Binance qo'llanmasi", () => {
  it('Futures hisobi kalitdan oldin ochiladi', () => {
    const t = GUIDE.map((g) => g.t);
    expect(t.findIndex((x) => x.startsWith('Futures hisobini'))).toBeLessThan(t.findIndex((x) => x.startsWith('API kalit')));
  });
  it("pul yechish o'chiq qolishi aytiladi va himoya haqida ogohlantiriladi", () => {
    const last = text(GUIDE.length - 1);
    expect(last).toMatch(/\[\[Enable Withdrawals\]\] ni: u o.+chiq qolsin/);
    expect(last).toContain('Default Security Controls');
    expect(last).toContain('himoyani kamaytiradi');
  });
});
