// Foydalanuvchi ilova tilini tanlaganda interfeys darhol shu tilga o'tadi.
import { setLang, type Lang } from './index';

export async function chooseLanguage(lang: Lang): Promise<void> {
  await setLang(lang);
}
