// Bosh sahifa dashboardi (egasi 2026-12-19, namunadagi «Sales Insights» uslubi):
// katta shisha blok ichida 4 ta vidjet (balans — shaftoli rangda), pastida oylik natija ustunlari.
// Raqamlar g'altakdek aylanib chiqadi (60fps effekti); kam harakat rejimida darhol.
import { useEffect, useState, type CSSProperties } from 'react';
import { accountApi } from '../state/account';
import type { Stats } from '../state/data';
import { RollNumber } from './fx60/RollNumber';
import { Ic, type IconName } from './Icons';
import './dashboard.css';

type W = { balance: number; premium: boolean };
let shown = false; // kirish harakati bir marta
const MONTHS = ['Yan', 'Fev', 'Mar', 'Apr', 'May', 'Iyn', 'Iyl', 'Avg', 'Sen', 'Okt', 'Noy', 'Dek'];

function Tile({ icon, label, children, sub, hot, k, onClick }: { icon: IconName; label: string; children: React.ReactNode; sub: string; hot?: boolean; k: number; onClick?: () => void }) {
  return (
    <button type="button" className={`db-t ${hot ? 'hot' : ''}`} style={{ '--k': k } as CSSProperties} onClick={onClick}>
      <span className="db-t-h"><span className="db-ic"><Ic name={icon} size={16} /></span>{label}</span>
      <span className="db-t-v">{children}</span>
      <small>{sub}</small>
    </button>
  );
}

export function Dashboard({ st }: { st: Stats | null }) {
  const [first] = useState(() => { const f = !shown; shown = true; return f; });
  const [w, setW] = useState<W | null>(null);
  const [at, setAt] = useState(Date.now());
  useEffect(() => {
    let live = true;
    accountApi<W>('wallet').then((r) => { if (live && r.ok && r.body && typeof r.body.balance === 'number') { setW(r.body); setAt(Date.now()); } }).catch(() => {});
    return () => { live = false; };
  }, []);
  const wk = st?.periods.week;
  const all = st?.periods.all;
  const months = (st?.months ?? []).slice(-7);
  const maxAbs = Math.max(1, ...months.map((m) => Math.abs(m.sum)));
  const cur = months.length - 1;
  const go = (h: string) => { location.hash = h; };
  return (
    <section className={`db ${first ? 'db-first' : ''}`} aria-label="Sizning tahlilingiz">
      <div className="db-box">
        <div className="db-top">
          <div>
            <small>Yangilandi {Math.max(0, Math.round((Date.now() - at) / 60000))} daqiqa oldin</small>
            <h2>Sizning tahlilingiz</h2>
          </div>
          <span className="db-count"><span className="panes" aria-hidden="true"><i /><i /><i /><i /></span><b>4</b> vidjet</span>
        </div>
        <div className="db-grid">
          <Tile k={0} hot icon="card" label="Balans" sub="Umumiy hisob" onClick={() => go('#/wallet')}>
            {w ? <RollNumber value={w.balance} prefix="$" /> : '—'}
          </Tile>
          <Tile k={1} icon="target" label="Win rate" sub="shu hafta" onClick={() => go('#/stats')}>
            {wk ? <RollNumber value={wk.wr} decimals={0} suffix="%" /> : '—'}
          </Tile>
          <Tile k={2} icon="bolt" label="Haftalik PnL" sub={`${wk?.n ?? 0} ta signal`} onClick={() => go('#/stats')}>
            {wk ? <span className={wk.sum < 0 ? 'neg' : 'pos'}><RollNumber value={wk.sum} decimals={1} prefix={wk.sum >= 0 ? '+' : ''} suffix="%" /></span> : '—'}
          </Tile>
          <Tile k={3} icon="clock" label="Ochiq signallar" sub={`jami ${all?.n ?? 0} ta yopilgan`}>
            <RollNumber value={st?.open ?? 0} decimals={0} />
          </Tile>
        </div>
      </div>
      {months.length > 1 && (
        <div className="db-bars-card">
          <div className="db-bars-h">
            <span className="db-ic"><Ic name="calendar" size={16} /></span>
            <span><b>Oylik natija</b><small>signallar foizi, oyma-oy</small></span>
          </div>
          <div className="db-bars">
            {months.map((m, i) => {
              const h = 18 + (Math.abs(m.sum) / maxAbs) * 82;
              const mi = Number(m.m.slice(5, 7)) - 1;
              return (
                <div key={m.m} className={`db-bar ${i === cur ? 'cur' : ''} ${m.sum < 0 ? 'neg' : ''}`} style={{ '--h': `${h}%`, '--k': i } as CSSProperties}>
                  {i === cur && <em>{m.sum >= 0 ? '+' : ''}{m.sum.toFixed(0)}%</em>}
                  <i />
                  <small>{MONTHS[mi] ?? m.m}</small>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
