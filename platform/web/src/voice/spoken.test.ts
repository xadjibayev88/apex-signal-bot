import { describe, expect, it } from 'vitest';
import { money, percent, spoken, tenths, whole } from './spoken';

const ONES = ['', 'bir', 'ikki', 'uch', "to'rt", 'besh', 'olti', 'yetti', 'sakkiz', "to'qqiz"];
const TENS = ['', "o'n", 'yigirma', "o'ttiz", 'qirq', 'ellik', 'oltmish', 'yetmish', 'sakson', "to'qson"];
const BIG: Record<string, number> = { ming: 1e3, million: 1e6, milliard: 1e9, trillion: 1e12 };
/** So'zdan songa qaytaradi: yozilgani aynan o'sha son ekanini tekshirish uchun. */
function parse(text: string): number {
  let sum = 0, part = 0;
  for (const w of text.split(' ')) {
    if (w in BIG) { sum += part * BIG[w]; part = 0; } else if (w === 'yuz') part *= 100;
    else part += ONES.includes(w) ? ONES.indexOf(w) : TENS.indexOf(w) * 10;
  }
  return sum + part;
}

describe('raqamlarning o\'qilishi', () => {
  it('eshitilgan xato: 87 334 dollar sakkiz ming bo\'lib qolmaydi', () => {
    expect(whole(87_334)).toBe("sakson yetti ming uch yuz o'ttiz to'rt");
    expect(money(87_334)).toBe('sakson yetti ming uch yuz dollar ($87,300)');
  });

  it('har qanday butun son so\'zdan aynan o\'ziga qaytadi', () => {
    for (let i = 1; i < 3000; i += 1) expect(parse(whole(i))).toBe(i);
    for (let n = 7; n < 9e12; n = Math.floor(n * 1.37) + 3) expect(parse(whole(n))).toBe(n);
  });

  it('so\'z bilan raqam doim bir xil sonni aytadi', () => {
    for (let n = 113; n < 5e6; n = Math.floor(n * 1.21) + 7) {
      const [, read, shown] = /^(.+) dollar \(\$([\d,]+)\)$/.exec(money(n)) ?? [];
      expect(parse(read)).toBe(Number(shown.replace(/,/g, '')));
    }
  });

  it('narx: katta narx yaxlit, o\'rtachasi dollar va sent, kichigi sentda', () => {
    expect(money(126_200)).toBe('bir yuz yigirma olti ming ikki yuz dollar ($126,200)');
    expect(money(1579.2)).toBe('bir ming besh yuz sakson dollar ($1,580)');
    expect(money(60.07)).toBe('oltmish dollar yetti sent ($60.07)');
    expect(money(1.999)).toBe('ikki dollar ($1.999)');
    expect(money(0.06601)).toBe("olti butun o'ndan olti sent ($0.06601)");
    expect(money(0.0000082)).toBe('$0.0000082');
  });

  it('hisobdagi pul dollargacha aniq, manfiysi ham aytiladi', () => {
    expect(money(1292.14, true)).toBe("bir ming ikki yuz to'qson ikki dollar ($1,292)");
    expect(money(-7.62, true)).toBe('minus yetti dollar oltmish ikki sent (-$7.62)');
  });

  it('foiz: yarim, butun va o\'ndan', () => {
    expect(tenths(0.5)).toBe('yarim');
    expect(percent(1.5)).toBe('bir yarim foiz (1.5%)');
    expect(percent(-43.43)).toBe("minus qirq uch butun o'ndan to'rt foiz (-43.4%)");
    expect(percent(3)).toBe('uch foiz (3%)');
    expect(percent(-0.04)).toBe("deyarli o'zgarmagan (0%)");
    expect(percent(2297.46)).toBe("ikki ming ikki yuz to'qson yetti foiz (2,297%)");
  });

  it('vosita javobida faqat narx, pul va foiz o\'zgaradi', () => {
    const say = { coin: 'BTC', price_now_usd: 49_360, history: { '1 year ago': { price_usd: 87_333, change_percent: -43.48 } }, list: [{ leverage: 20, targets_usd: [100, 250] }], rsi_14_days: 47.8, total_market_cap_billion_usd: 1890, wins: null, date: '2021-11-10' };
    expect(spoken(say)).toEqual({
      coin: 'BTC', price_now_usd: "qirq to'qqiz ming to'rt yuz dollar ($49,400)",
      history: { '1 year ago': { price_usd: 'sakson yetti ming uch yuz dollar ($87,300)', change_percent: 'minus qirq uch yarim foiz (-43.5%)' } },
      list: [{ leverage: 20, targets_usd: ['bir yuz dollar ($100)', 'ikki yuz ellik dollar ($250)'] }], rsi_14_days: 47.8,
      total_market_cap_billion_usd: "bir trillion sakkiz yuz to'qson milliard dollar ($1,890 billion)", wins: null, date: '2021-11-10',
    });
  });
});
