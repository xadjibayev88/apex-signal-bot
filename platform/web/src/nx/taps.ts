// Ikki marta bosishni sezish. Brauzerning `dblclick` hodisasi Telegram ichidagi oynada har doim ham kelmaydi, shuning uchun o'zimiz sanaymiz.
export interface Tap { at: number; x: number; y: number }
export const TAP_GAP_MS = 340;
const TAP_FAR_PX = 44;

/** Ikkinchi bosish birinchisiga yetarlicha yaqinmi (vaqt va joy bo'yicha). */
export const taps = (a: Tap | null, b: Tap): boolean => !!a && b.at - a.at <= TAP_GAP_MS && Math.hypot(b.x - a.x, b.y - a.y) <= TAP_FAR_PX;
