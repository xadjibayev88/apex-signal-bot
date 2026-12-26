// Foydalanuvchi ilova tilini tanlaganda interfeys darhol shu tilga o'tadi.
import { ownLang, setLang, type Lang } from './index';

export async function chooseLanguage(lang: Lang): Promise<void> {
  ownLang();
  await setLang(lang);
  // Bot xabarlari ham shu tilda kelsin (kirmagan bo'lsa server 401 qaytaradi — e'tiborsiz)
  void fetch('./api/me/lang', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ lang }) }).catch(() => undefined);
}
