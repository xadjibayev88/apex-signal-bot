// Serverdagi 4 raqamli PIN. PIN qurilmada saqlanmaydi: tekshirish, urinish limiti va qulf — serverda (app/applock.py).
import { accountApi } from '../state/account';

export const PIN_LEN = 4;
/** Telegram'ga keladigan tiklash kodi. */
export const CODE_LEN = 6;
export type PinResult = true | string;

/** Istalgan 4 raqam mumkin, oson kod ham (egasi 2026-12-22). Taxmindan serverdagi urinishlar chegarasi himoya qiladi. */
export function pinProblem(pin: string): string | null {
  return /^\d{4}$/.test(pin) ? null : `PIN ${PIN_LEN} ta raqam bo'lishi kerak`;
}

async function post(path: string, body: Record<string, unknown> = {}): Promise<PinResult> {
  const r = await accountApi<{ message?: string }>(path, { method: 'POST', body: JSON.stringify(body) });
  return r.ok ? true : r.body.message ?? (r.status === 0 ? "Internetga ulanib bo'lmadi" : 'Xatolik yuz berdi');
}

export const verifyPin = (pin: string) => post('pin/verify', { pin });
/** Muvaffaqiyatda server ogohlantirishi bo'lishi mumkin (bot tiklash kodini yubora olmaydi). */
export async function savePin(pin: string, current?: string): Promise<{ ok: PinResult; warn?: string | null }> {
  const r = await accountApi<{ message?: string; warn?: string | null }>('pin', { method: 'POST', body: JSON.stringify({ pin, current }) });
  return r.ok ? { ok: true, warn: r.body.warn } : { ok: r.body.message ?? "Internetga ulanib bo'lmadi" };
}
export const removePin = (current: string) => post('pin/off', { current });
export const lockNow = () => post('pin/lock');
/** 'code' — Telegram'ga yuborildi; 'password' — bot yoza olmadi, parol so'raladi. */
export async function sendResetCode(): Promise<{ via: 'code' | 'password' } | { error: string }> {
  const r = await accountApi<{ message?: string; password?: boolean }>('pin/reset', { method: 'POST', body: '{}' });
  return r.ok ? { via: r.body.password ? 'password' : 'code' } : { error: r.body.message ?? "Internetga ulanib bo'lmadi" };
}
export const resetPin = (pin: string, proof: { code?: string; password?: string }) => post('pin/reset/confirm', { pin, ...proof });
