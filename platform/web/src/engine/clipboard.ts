// Binance kalitini nusxadan olish. Telegram ichida brauzer buferga ruxsat bermasligi mumkin: unda null qaytadi va odam qo'lda qo'yadi.

/** Nusxalangan matndan kalit(lar): ortiqcha bo'shliq va ko'rinmas belgilar olinadi, «API Key: …» kabi yozuvdan kalitning o'zi ajratiladi. */
export function pickKeys(raw: string): [string, string?] {
  const [a, b, c] = raw.split(/[^A-Za-z0-9]+/).filter((t) => t.length === 64);
  if (a && b && !c && a !== b) return [a, b];
  if (a && !b) return [a];
  return [raw.replace(/[\s\u200B-\u200F\u2060\uFEFF]+/g, '')];
}

type TgClip = { initData?: string; readTextFromClipboard?: (cb: (t: string | null) => void) => void };

export async function readClipboard(): Promise<string | null> {
  try {
    const t = (await navigator.clipboard.readText()).trim();
    if (t) return t;
  } catch { /* ruxsat yo'q */ }
  const tg = (window as unknown as { Telegram?: { WebApp?: TgClip } }).Telegram?.WebApp;
  if (!tg?.initData || !tg.readTextFromClipboard) return null;
  return new Promise((ok) => {
    const t = window.setTimeout(() => ok(null), 1200);
    try { tg.readTextFromClipboard!((v) => { clearTimeout(t); ok(v?.trim() || null); }); } catch { clearTimeout(t); ok(null); }
  });
}
