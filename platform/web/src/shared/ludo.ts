// Ludo o'yini qoidalari (sof funksiyalar: server ham, mijoz ham shu fayldan foydalanadi).
// 4 o'yinchi, har birida 4 ta tosh. Tosh holati — «progress»: -1 uy (baza), 0..50 umumiy yo'l,
// 51..55 o'z rangidagi uy yo'lagi, 56 — markazga yetib keldi.
// Qoidalar: bazadan faqat 6 bilan chiqiladi; 6, urish yoki markazga yetish qo'shimcha yurish beradi;
// ketma-ket uchta 6 — navbat kuyadi; markazga aniq son bilan kiriladi; yulduz va start kataklarida urib bo'lmaydi.

export const TRACK = 52;
export const LAST_TRACK = 50;
export const FINISH = 56;
export const BASE = -1;
export const START_GAP = 13;
export const SEATS = 4;
export const TOKENS = 4;
/** Xavfsiz kataklar (umumiy yo'l raqamlari): har rangning start katagi va yulduzlar. */
export const SAFE_CELLS: readonly number[] = [0, 8, 13, 21, 26, 34, 39, 47];

export type Phase = 'roll' | 'move' | 'done';
export interface Captured { seat: number; tok: number; from: number }
export interface LudoEvent {
  kind: 'roll' | 'move' | 'pass';
  seat: number;
  dice: number;
  tok?: number;
  from?: number;
  to?: number;
  captured?: Captured[];
  extra?: boolean;
  /** pass: nega navbat o'tdi. */
  reason?: 'no-move' | 'three-sixes';
}
export interface LudoState {
  tokens: number[][];
  active: boolean[];
  turn: number;
  dice: number | null;
  phase: Phase;
  sixes: number;
  /** Markazga to'liq yetib kelgan o'rindiqlar, kelish tartibida (oxirgisi — qolgan oxirgi o'yinchi). */
  places: number[];
}

/** Umumiy yo'ldagi katak raqami (0..51) yoki -1 (baza, uy yo'lagi, markaz). */
export const cellOf = (seat: number, p: number): number => (p < 0 || p > LAST_TRACK ? -1 : (p + seat * START_GAP) % TRACK);
export const isSafe = (cell: number) => SAFE_CELLS.includes(cell);

export function newGame(active: boolean[]): LudoState {
  const turn = active.findIndex(Boolean);
  return {
    tokens: Array.from({ length: SEATS }, () => Array<number>(TOKENS).fill(BASE)),
    active: [...active],
    turn: turn < 0 ? 0 : turn,
    dice: null,
    phase: 'roll',
    sixes: 0,
    places: [],
  };
}

export const canMove = (p: number, d: number) => (p === BASE ? d === 6 : p < FINISH && p + d <= FINISH);
export const target = (p: number, d: number) => (p === BASE ? 0 : p + d);

/** Hozirgi navbatdagi o'yinchi qaysi toshlarini yura oladi. */
export function legalMoves(st: LudoState): number[] {
  if (st.phase !== 'move' || st.dice == null) return [];
  const d = st.dice;
  return st.tokens[st.turn].flatMap((p, i) => (canMove(p, d) ? [i] : []));
}

const inGame = (st: LudoState, s: number) => st.active[s] && !st.places.includes(s);

export function nextSeat(st: LudoState, from: number): number {
  for (let k = 1; k <= SEATS; k++) {
    const s = (from + k) % SEATS;
    if (inGame(st, s)) return s;
  }
  return from;
}

function passTurn(st: LudoState): LudoState {
  return { ...st, turn: nextSeat(st, st.turn), phase: 'roll', sixes: 0 };
}

/** Zar tashlandi. Yurish imkoni bo'lmasa yoki uchinchi 6 bo'lsa — navbat keyingisiga o'tadi. */
export function roll(st: LudoState, d: number): { state: LudoState; ev: LudoEvent } | null {
  if (st.phase !== 'roll' || !Number.isInteger(d) || d < 1 || d > 6) return null;
  const seat = st.turn;
  const sixes = d === 6 ? st.sixes + 1 : 0;
  if (sixes >= 3) return { state: { ...passTurn(st), dice: d }, ev: { kind: 'pass', seat, dice: d, reason: 'three-sixes' } };
  const next: LudoState = { ...st, dice: d, sixes, phase: 'move' };
  if (legalMoves(next).length === 0) return { state: { ...passTurn(next), dice: d }, ev: { kind: 'pass', seat, dice: d, reason: 'no-move' } };
  return { state: next, ev: { kind: 'roll', seat, dice: d } };
}

/** Tosh yuriladi: urish, markazga yetish, o'rinlar va keyingi navbat hisoblanadi. */
export function move(st: LudoState, tok: number): { state: LudoState; ev: LudoEvent } | null {
  if (!legalMoves(st).includes(tok)) return null;
  const seat = st.turn;
  const d = st.dice as number;
  const from = st.tokens[seat][tok];
  const to = target(from, d);
  const tokens = st.tokens.map((row) => [...row]);
  tokens[seat][tok] = to;
  const captured: Captured[] = [];
  const cell = cellOf(seat, to);
  if (cell >= 0 && !isSafe(cell)) {
    for (let s = 0; s < SEATS; s++) {
      if (s === seat || !st.active[s]) continue;
      tokens[s].forEach((q, i) => {
        if (cellOf(s, q) === cell) {
          captured.push({ seat: s, tok: i, from: q });
          tokens[s][i] = BASE;
        }
      });
    }
  }
  const places = [...st.places];
  const seatDone = tokens[seat].every((p) => p === FINISH);
  if (seatDone) places.push(seat);
  const left = st.active.flatMap((a, s) => (a && !places.includes(s) ? [s] : []));
  let state: LudoState = { ...st, tokens, places, dice: null, phase: 'roll' };
  const extra = !seatDone && (d === 6 || captured.length > 0 || to === FINISH);
  if (left.length <= 1) {
    state = { ...state, places: [...places, ...left], phase: 'done' };
  } else if (extra) {
    state = { ...state, sixes: d === 6 ? st.sixes : 0 };
  } else {
    state = { ...state, turn: nextSeat(state, seat), sixes: 0 };
  }
  return { state, ev: { kind: 'move', seat, dice: d, tok, from, to, captured, extra: extra && state.phase !== 'done' } };
}

/** Katak xavfli: raqibning yo'ldagi toshi 1–6 qadam orqada turibdi. */
export function threatened(st: LudoState, seat: number, cell: number): boolean {
  if (cell < 0 || isSafe(cell)) return false;
  for (let s = 0; s < SEATS; s++) {
    if (s === seat || !inGame(st, s)) continue;
    for (const q of st.tokens[s]) {
      const c = cellOf(s, q);
      if (c < 0) continue;
      const gap = (cell - c + TRACK) % TRACK;
      // Raqib o'z uy yo'lagiga burilib ketadigan bo'lsa, u katakka yetmaydi.
      if (gap >= 1 && gap <= 6 && q + gap <= LAST_TRACK) return true;
    }
  }
  return false;
}

/** Bot (va vaqt tugaganda avtomatik yurish) uchun eng yaxshi tosh: oddiy, lekin aqlli baho. */
export function botPick(st: LudoState): number {
  const moves = legalMoves(st);
  if (moves.length <= 1) return moves[0] ?? -1;
  const seat = st.turn;
  const d = st.dice as number;
  let best = moves[0];
  let bestScore = -Infinity;
  for (const tok of moves) {
    const from = st.tokens[seat][tok];
    const to = target(from, d);
    const cell = cellOf(seat, to);
    let score = to / 10;
    if (to === FINISH) score += 100;
    if (from === BASE) score += 45;
    if (to > LAST_TRACK && from <= LAST_TRACK) score += 30;
    if (cell >= 0 && !isSafe(cell)) {
      for (let s = 0; s < SEATS; s++) {
        if (s === seat || !st.active[s]) continue;
        for (const q of st.tokens[s]) if (cellOf(s, q) === cell) score += 60 + q / 2;
      }
    }
    if (cell >= 0 && isSafe(cell)) score += 15;
    if (from >= 0 && threatened(st, seat, cellOf(seat, from))) score += 22;
    if (threatened(st, seat, cell)) score -= 28;
    if (score > bestScore) {
      bestScore = score;
      best = tok;
    }
  }
  return best;
}
