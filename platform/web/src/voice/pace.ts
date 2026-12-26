// Javob so'zlari ovoz bilan birga ochiladi. Gemini matnni ham, ovozni ham gapirishdan tezroq yuboradi va ularni bog'lamaydi:
// avval o'rtacha gapirish tezligi bilan yuriladi, ovozning umumiy uzunligi ma'lum bo'lgach esa qolgan matn aynan ovoz tugashiga yetkaziladi.

/** Gapirish tezligi, soniyasiga belgi. */
export const CPS = 14;
/** Oxirgi so'z ovozdan shuncha oldin ochiladi. */
const TAIL = 0.25;

export class Pace {
  text = '';
  secs = 0;
  private over = false;
  private shown = 0;
  private at = 0;

  add(t: string) { this.text += t; }
  sound(s: number) { this.secs += s; }
  end() { this.over = true; }

  /** `t` — javobdan necha soniya eshitildi. Natija — matnning nechta belgisi aytilgan. */
  read(t: number): number {
    const dt = Math.max(0, t - this.at), rest = this.secs - TAIL - this.at;
    this.at = Math.max(this.at, t);
    const left = this.text.length - this.shown;
    if (this.over && rest <= dt) this.shown = this.text.length;
    else this.shown = Math.min(this.text.length, this.shown + dt * (this.over ? left / rest : CPS));
    return Math.floor(this.shown);
  }
}

/** So'zlar va har birining matndagi o'rni: `at` dan boshlab aytilgan bo'lsa, so'z ochiladi. */
export function words(text: string): { w: string; at: number }[] {
  return [...text.matchAll(/\S+/g)].map((m) => ({ w: m[0], at: m.index }));
}

/** Transkripsiyadagi texnik belgilar (<noise>, [laughs], *qalin*) ko'rinmaydi. */
export const clean = (t: string): string => t.replace(/<[^>]*>|\[[^\]]*\]|[*_`#]/g, '').replace(/[ \t\n]+/g, ' ');
