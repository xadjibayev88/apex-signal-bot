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
    expect(money(87_334, true)).toBe('sakson yetti ming uch yuz dollar');
    expect(money(87_334, false)).toBe('$87,300');
  });

  it('har qanday butun son so\'zdan aynan o\'ziga qaytadi', () => {
    for (let i = 1; i < 3000; i += 1) expect(parse(whole(i))).toBe(i);
    for (let n = 7; n < 9e12; n = Math.floor(n * 1.37) + 3) expect(parse(whole(n))).toBe(n);
  });

  it('o\'zbekchasi ham, raqami ham doim bir xil son', () => {
    for (let n = 113; n < 5e6; n = Math.floor(n * 1.21) + 7) {
      expect(parse(money(n, true).replace(' dollar', ''))).toBe(Number(money(n, false).replace(/[$,]/g, '')));
    }
  });

  it('narx: katta narx yaxlit, o\'rtachasi dollar va sent, kichigi sentda', () => {
    expect(money(126_200, true)).toBe('bir yuz yigirma olti ming ikki yuz dollar');
    expect(money(1579.2, true)).toBe('bir ming besh yuz sakson dollar');
    expect(money(60.07, true)).toBe('oltmish dollar yetti sent');
    expect(money(60.07, false)).toBe('$60.07');
    expect(money(1.999, true)).toBe('ikki dollar');
    expect(money(0.06601, true)).toBe("olti butun o'ndan olti sent");
    expect(money(0.0000082, true)).toBe('$0.0000082');
  });

  it('hisobdagi pul dollargacha aniq, manfiysi ham aytiladi', () => {
    expect(money(1292.14, true, true)).toBe("bir ming ikki yuz to'qson ikki dollar");
    expect(money(-7.62, true, true)).toBe('minus yetti dollar oltmish ikki sent');
    expect(money(-7.62, false, true)).toBe('-$7.62');
  });

  it('foiz: yarim, butun va o\'ndan', () => {
    expect(tenths(0.5)).toBe('yarim');
    expect(percent(1.5, true)).toBe('bir yarim foiz');
    expect(percent(-43.43, true)).toBe("minus qirq uch butun o'ndan to'rt foiz");
    expect(percent(-43.43, false)).toBe('-43.4%');
    expect(percent(3, true)).toBe('uch foiz');
    expect(percent(-0.04, true)).toBe("deyarli o'zgarmagan");
    expect(percent(2297.46, true)).toBe("ikki ming ikki yuz to'qson yetti foiz");
    expect(percent(2297.46, false)).toBe('2,297%');
  });

  it('vosita javobida faqat narx, pul va foiz o\'zgaradi, ikki ko\'rinish birga kelmaydi', () => {
    const say = { coin: 'BTC', price_now_usd: 49_360, history: { '1 year ago': { price_usd: 87_333, change_percent: -43.48 } }, list: [{ leverage: 20, targets_usd: [100, 250] }], rsi_14_days: 47.8, total_market_cap_billion_usd: 1890, wins: null, date: '2021-11-10' };
    expect(spoken(say, true)).toEqual({
      coin: 'BTC', price_now_usd: "qirq to'qqiz ming to'rt yuz dollar", history: { '1 year ago': { price_usd: 'sakson yetti ming uch yuz dollar', change_percent: 'minus qirq uch yarim foiz' } },
      list: [{ leverage: 20, targets_usd: ['bir yuz dollar', 'ikki yuz ellik dollar'] }], rsi_14_days: 47.8, total_market_cap_billion_usd: "bir trillion sakkiz yuz to'qson milliard dollar", wins: null, date: '2021-11-10',
    });
    expect(spoken(say, false)).toEqual({
      coin: 'BTC', price_now_usd: '$49,400', history: { '1 year ago': { price_usd: '$87,300', change_percent: '-43.5%' } },
      list: [{ leverage: 20, targets_usd: ['$100', '$250'] }], rsi_14_days: 47.8, total_market_cap_billion_usd: '$1,890 billion', wins: null, date: '2021-11-10',
    });
  });
});
