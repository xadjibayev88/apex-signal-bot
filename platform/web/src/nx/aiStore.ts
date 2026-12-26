// Apex AI suhbati qurilmada saqlanadi: yozma va ovozli suhbat bitta tarixni davom ettiradi.
import type { ZiyoTurn } from '../shared/ziyo/ZiyoCard';

const KEY = 'apex.ai.v1';
const MAX_TURNS = 30;

export function loadTurns(): ZiyoTurn[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]') as ZiyoTurn[];
    return Array.isArray(raw) ? raw.filter((t) => t && (t.role === 'user' || t.role === 'bot') && typeof t.text === 'string' && !t.error).slice(-MAX_TURNS) : [];
  } catch {
    return [];
  }
}
export function saveTurns(t: ZiyoTurn[]) {
  try { localStorage.setItem(KEY, JSON.stringify(t.filter((x) => !x.error).slice(-MAX_TURNS))); } catch { /* saqlanmasa ham bo'ladi */ }
}
