// Tanlov kartalari (60fps «Melodic / Deep» effekti): tanlangan karta rangga kiradi,
// rangli logotip bir kartadan ikkinchisiga sakrab o'tadi, qolganlari kulrang chiziq bo'lib qoladi.
import type { ReactNode } from 'react';
import './fx60.css';

export type PickItem<T extends string> = { id: T; label: string; sub?: string; logo: ReactNode; ghost?: ReactNode };

export function NetPick<T extends string>({ items, value, onChange }: { items: PickItem<T>[]; value: T; onChange: (v: T) => void }) {
  const idx = Math.max(0, items.findIndex((x) => x.id === value));
  return (
    <div className="np" role="radiogroup" style={{ ['--n' as string]: items.length, ['--i' as string]: idx }}>
      <span className="np-fly" key={value} aria-hidden="true">{items[idx]?.logo}</span>
      {items.map((x) => (
        <button key={x.id} type="button" role="radio" aria-checked={x.id === value} className={`np-c ${x.id === value ? 'on' : ''}`} onClick={() => onChange(x.id)}>
          <span className="np-ghost" aria-hidden="true">{x.ghost ?? x.logo}</span>
          <b>{x.label}</b>
          {x.sub && <small>{x.sub}</small>}
        </button>
      ))}
    </div>
  );
}
