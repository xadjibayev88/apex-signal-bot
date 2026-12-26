// Ovozli Apex AI'ni ochish: menyudagi tomchi. Bir marta bosilsa — jonli suhbat, bosib turilsa — qo'yib yuborilguncha gapiriladi.
export const VOICE_EVENT = 'apex:voice';
/** Shuncha bosib turilsa — savol qo'yib yuborilganda tugaydi, qisqa bosish — jonli suhbat. */
export const HOLD_MS = 260;
/** `hold` — barmoq hali ekranda (qo'yib yuborilganda savol tugaydi), aks holda jonli suhbat boshlanadi. */
export interface VoiceOpen { hold: boolean }
/** Barmoq hali ekrandami: sahna ochilib ulgurmasdan qo'yib yuborilgan bo'lsa ham bilinadi. */
export const finger = { down: false };
export function openVoice(hold: boolean) {
  if (hold) {
    finger.down = true;
    const up = () => { finger.down = false; window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', up, true); };
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', up, true);
  }
  window.dispatchEvent(new CustomEvent<VoiceOpen>(VOICE_EVENT, { detail: { hold } }));
}
export const loadVoice = () => import('./VoiceScene').then((m) => ({ default: m.VoiceScene }));

const OK = 'apex.voice.ok', USED = 'apex.voice.used';
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* xotira yopiq */ } };
/** Ovoz Google'ga ketishiga rozilik (bir marta so'raladi). */
export const agreed = () => read(OK) === '1';
export const agree = () => write(OK, '1');
/** Ovozli suhbat bir marta ishlatilgan bo'lsa, menyu ustidagi eslatma boshqa chiqmaydi. */
export const usedVoice = () => read(USED) === '1';
export const markVoice = () => write(USED, '1');
const KEPT = 'apex.voice.mic';
/** Mikrofon oyna yopilganda ham jim turib qolishi bir marta aytiladi. Natija — hali aytilmaganmi. */
export function tellKept(): boolean {
  if (read(KEPT) === '1') return false;
  write(KEPT, '1');
  return true;
}
const TIP = 'apex.voice.tip', TIPS = 3;
/** Eslatma ko'pi bilan uch ochilishda, ovozli suhbat ishlatilguncha chiqadi. */
export function takeTip(): boolean {
  const n = Number(read(TIP)) || 0;
  if (usedVoice() || n >= TIPS) return false;
  write(TIP, String(n + 1));
  return true;
}
