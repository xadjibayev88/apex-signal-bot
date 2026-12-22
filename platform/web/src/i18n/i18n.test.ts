import { describe, expect, it } from 'vitest';
import source from './source.json';
import { compile, LANGUAGES, translateText } from './index';

const dicts = import.meta.glob<Record<string, string>>('./locales/*.json', { eager: true, import: 'default' });
const keys: string[] = Array.isArray(source) ? source : Object.keys(source);
const marks = (s: string) => (s.match(/\{\d+\}|\[\[.+?\]\]/g) ?? []).sort().join('|');

describe('tarjimalar', () => {
  for (const { id } of LANGUAGES.filter((l) => l.id !== 'uz')) {
    const d = dicts[`./locales/${id}.json`];
    it(`${id}: hamma matn tarjima qilingan`, () => {
      expect(keys.filter((k) => !d[k])).toEqual([]);
    });
    it(`${id}: qiymatlar va Binance tugma nomlari saqlangan`, () => {
      expect(keys.filter((k) => marks(k) !== marks(d[k]))).toEqual([]);
      expect(keys.filter((k) => (k.match(/\*\*/g)?.length ?? 0) !== (d[k].match(/\*\*/g)?.length ?? 0))).toEqual([]);
    });
    it(`${id}: foyda va'dasi qo'shilmagan`, () => {
      const bad = /risk-free|risksiz|без риска|garantili kazan|guaranteed profit|гарантированн\S+ (прибыл|доход)|тәуекелсіз|тобокелсиз/i;
      const claims = keys.filter((k) => bad.test(d[k]) && !bad.test(k));
      expect(claims.map((k) => `${k} → ${d[k]}`)).toEqual([]);
    });
  }

  it("shablon ichidagi gap ham tarjima bo'ladi, bo'sh qiymat xato bermaydi", () => {
    const t = compile({ '{0}bugun {1} ta': '{0}сегодня {1}', 'Xato: {0}': 'Ошибка: {0}', 'Internet aloqasi yo\'q': 'Нет связи' });
    expect(translateText("Xato: Internet aloqasi yo'q", t)).toBe('Ошибка: Нет связи');
    expect(translateText('bugun 3 ta', t)).toBe('сегодня 3');
  });
  it('vaqt birligi faqat songa mos keladi, nomlar ro\'yxati ham tarjima bo\'ladi', () => {
    const t = compile({ '{0} kun': '{0} дн.', 'Ali': 'Али', 'Vali': 'Вали', '{0} · limit {1}%': '{0} · лимит {1}%' });
    expect(translateText('2.5 kun', t)).toBe('2.5 дн.');
    expect(translateText('Bugun yaxshi kun', t)).toBeNull();
    expect(translateText('Ali, Vali · limit 5%', t)).toBe('Али, Вали · лимит 5%');
  });
});
