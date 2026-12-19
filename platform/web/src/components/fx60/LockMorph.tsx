// Yashirish effekti (60fps «seed phrase» effekti): karta kichrayib tepadagi qulf belgisiga
// yig'iladi; qulf bosilsa, qaytadan ochiladi. Holat shu qurilmada eslab qolinadi.
import { useState, type ReactNode } from 'react';
import { Ic } from '../Icons';
import './fx60.css';

export function useHidden(key: string): [boolean, (v: boolean) => void] {
  const [v, setV] = useState(() => { try { return localStorage.getItem(key) === '1'; } catch { return false; } });
  return [v, (n: boolean) => { setV(n); try { localStorage.setItem(key, n ? '1' : '0'); } catch { /* yo'q */ } }];
}

export function LockMorph({ locked, onUnlock, label = 'Yashirilgan', children }: { locked: boolean; onUnlock: () => void; label?: string; children: ReactNode }) {
  return (
    <div className={`lm ${locked ? 'locked' : ''}`}>
      <button type="button" className="lm-chip" onClick={onUnlock} aria-label={`${label} — ochish`} tabIndex={locked ? 0 : -1}>
        <Ic name="lock" size={14} /><span>{label}</span>
      </button>
      <div className="lm-body" aria-hidden={locked}>{children}</div>
    </div>
  );
}
