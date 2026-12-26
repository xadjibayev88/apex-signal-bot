// «Apex AI» yordamchisining server bilan aloqasi (mavjud /api/assistant/ask). Yangi imkoniyat qo'shilmaydi:
// server AI kaliti bo'lmasa — kalit so'z bo'yicha bo'limni ochish taklifi (eski zaxira yo'l).
import { currentLang } from '../i18n';
import type { ZiyoAsk } from '../shared/ziyo/ZiyoCard';

export type Go = 'signals' | 'stats' | 'wallet' | 'premium' | 'profile';

/** Javobdagi {{go:id}} teglarini ajratadi (tugmaga aylanadi); oqimdagi chala teg ko'rinmaydi. */
export function splitAnswer(raw: string): { text: string; go: string[] } {
  const go: string[] = [];
  const text = raw
    .replace(/\{\{\s*go:([a-z0-9_-]+)\s*\}\}/gi, (_, id: string) => {
      if (!go.includes(id.toLowerCase())) go.push(id.toLowerCase());
      return '';
    })
    .replace(/\{\{[^}]*$/, '')
    .trim();
  return { text, go };
}

/** Yozilgan so'rovdan bo'limni topadi (o'zbek, rus va ingliz so'zlari). */
export function routeAsk(text: string): Go | 'calc' | null {
  const t = text.toLowerCase();
  if (/risk|lot|hisobla|kalkul|marja|margin|leverage|плеч|риск/.test(t)) return 'calc';
  if (/natija|statist|foyda|zarar|win|pnl|результат|стат/.test(t)) return 'stats';
  if (/balans|hamyon|karta|pul|binance|wallet|баланс|кошел/.test(t)) return 'wallet';
  if (/premium|obuna|pro\b|подпис/.test(t)) return 'premium';
  if (/profil|sozlama|akkaunt|профил|настрой/.test(t)) return 'profile';
  if (/signal|long|short|btc|eth|usdt|сигнал/.test(t)) return 'signals';
  return null;
}

/** Javobdagi bo'lim tugmalari. */
export const GO_LABEL: Record<string, string> = {
  signals: 'Signallarni ochish', stats: 'Natijalarni ochish', wallet: 'Balansni ochish', profile: 'Profil', calc: 'Risk kalkulyatori',
};
export const GO_IDS = ['signals', 'stats', 'calc', 'wallet', 'premium', 'profile'] as const;

/** Serverdagi aql javob bera olmasa (kalit yo'q) — kalit so'z bo'yicha bo'lim taklif qilinadi. */
export function offlineAnswer(text: string): string {
  const where = routeAsk(text);
  return where
    ? `Hozircha savollarga to‘liq javob bera olmayman, lekin kerakli bo‘limni ochib beraman. {{go:${where}}}`
    : 'Hozircha savollarga to‘liq javob bera olmayman. Signallar, natijalar, balans yoki risk hisobini ochib bera olaman.';
}

export const askApex: ZiyoAsk = async (q, history, onDelta, signal) => {
  let res: Response;
  try {
    res = await fetch('./api/assistant/ask', {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ message: q, lang: currentLang(), history: history.map((t) => ({ role: t.role === 'user' ? 'user' : 'model', text: t.text })) }),
      signal,
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new Error('Internetga ulanib bo‘lmadi. Aloqani tekshirib, qayta urinib ko‘ring.');
  }
  const b = (await res.json().catch(() => null)) as { text?: string; code?: string; message?: string } | null;
  if (res.ok && b?.text) {
    onDelta(b.text);
    return;
  }
  if (b?.code === 'no_key') {
    onDelta(offlineAnswer(q));
    return;
  }
  throw new Error(b?.message || 'Apex hozir javob bera olmadi. Qayta urinib ko‘ring.');
};
