// Jonli 3D shaklning umumiy tili: sahna (ui/beast.ts) vaqtni beradi, shakl (beastLife, rocketLife) o'z holatini hisoblaydi.
export interface Life {
  /** Suyaklar matritsasi: har biriga 12 son (3×4, satr bo'yicha). */
  readonly mats: Float32Array;
  /** Dvigatel cho'g'ining kuchi (faqat raketa). */
  readonly glow?: number;
  /** Tuvalning o'z joyidan siljishi (px), kattaligi va ko'rinishi. */
  readonly place: { x: number; y: number; scale: number; alpha: number };
  /** Harakat ketyapti: kadr tushirib qoldirilmaydi. */
  readonly busy: boolean;
  /** `box` — qutining tomoni (px), `run` — kirish muvaffaqiyatli, shakl ekranni tark etyapti. */
  step(dt: number, box: number, run: boolean): void;
  /** Yonida ekran bosildi; `gaze` — barmoq qaysi tomonda, −1…1. */
  poke(gaze: number): void;
  /** Ancha vaqtdan keyin yana ko'rindi (sahifaga qaytildi). */
  hello?(): void;
}

/** Oyna ko'tarila boshlagach kiradi. */
export const WAIT_S = 0.16;
export const REACT_GAP_S = 2.4;
export const GAZE_S = 1.5;

export const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
export const smooth = (a: number, b: number, x: number): number => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
/** Kalit kadrlar [vaqt, qiymat] orasida silliq yuradi. */
export function track(u: number, ...keys: [number, number][]): number {
  if (u <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (u <= keys[i][0]) { const [a, x] = keys[i - 1], [b, y] = keys[i]; return x + (y - x) * smooth(a, b, u); }
  return keys[keys.length - 1][1];
}
