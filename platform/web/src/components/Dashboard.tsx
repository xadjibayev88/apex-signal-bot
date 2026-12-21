// Bosh sahifa (Aurora, 2026-12-21): aurora kartasi markazida katta balans, bugungi PnL, avto-savdo holati,
// signallarning haqiqiy egri chizig'i va bitta asosiy tugma. Hamma raqam haqiqiy: balans va bugungi PnL — /api/wallet,
// qolgani — /api/stats. Kirmagan foydalanuvchiga balans o'rniga kirish taklifi ko'rsatiladi (soxta raqam yo'q).
import { memo, useEffect, useState, type CSSProperties } from 'react';
import { accountApi, useAccount } from '../state/account';
import type { Stats } from '../state/data';
import { RollNumber } from './fx60/RollNumber';
import { Ic } from './Icons';
import { Money } from './ao/Money';
import { AuroraLine, fromSpark } from './ao/AuroraLine';
import './dashboard.css';

type Tx = { kind: 'deposit' | 'withdraw' | 'pnl'; amount: number; status: string; created: number };
type W = { balance: number; premium: boolean; pendingDeposit?: number; history?: Tx[] };
let shown = false; // kirish harakati bir marta
const MONTHS = ['Yan', 'Fev', 'Mar', 'Apr', 'May', 'Iyn', 'Iyl', 'Avg', 'Sen', 'Okt', 'Noy', 'Dek'];

/** Bugun (qurilma vaqti bo'yicha) yozilgan haqiqiy savdo natijalari yig'indisi. */
export function todayPnl(history: Tx[] | undefined, now = new Date()): number | null {
  if (!history) return null;
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return history.filter((x) => x.kind === 'pnl' && x.status !== 'rejected' && x.created >= start).reduce((s, x) => s + x.amount, 0);
}

const usd = (v: number) => `${v < 0 ? '−' : '+'}$${Math.abs(v).toFixed(2)}`;

export const Dashboard = memo(function Dashboard({ st }: { st: Stats | null }) {
  const { me } = useAccount();
  const [first] = useState(() => { const f = !shown; shown = true; return f; });
  const [w, setW] = useState<W | null>(null);
  const [err, setErr] = useState(false);
  const user = !!me.user;
  useEffect(() => {
    if (!user) { setW(null); return; }
    let live = true;
    accountApi<W>('wallet')
      .then((r) => {
        if (!live) return;
        if (r.ok && r.body && typeof r.body.balance === 'number') { setW(r.body); setErr(false); } else setErr(true);
      })
      .catch(() => live && setErr(true));
    return () => { live = false; };
  }, [user]);
  const wk = st?.periods.week;
  const all = st?.periods.all;
  const months = (st?.months ?? []).slice(-6);
  const maxAbs = Math.max(1, ...months.map((m) => Math.abs(m.sum)));
  const cur = months.length - 1;
  const go = (h: string) => { location.hash = h; };
  const day = todayPnl(w?.history);
  const active = !!w && w.balance > 0;
  const curve = fromSpark(st?.spark);

  return (
    <section className={`ao-home ${first ? 'ao-first' : ''}`} aria-label="Umumiy ko'rinish">
      <header className="ao-top">
        <img src="./apex-mark.svg?v=4" alt="" width={34} height={34} className="ao-top-mark" />
        <span className="ao-top-name"><b>ApexTrader</b><small className="ao-label">Futures · avto-savdo</small></span>
        <span className="ao-live" title="Signallar jonli yangilanadi"><i aria-hidden="true" />Live</span>
      </header>

      <div className="ao-hero">
        <span className="ao-label">{user ? 'Umumiy balans' : 'Signallar bo\'yicha avto-savdo'}</span>
        {user ? (
          <div className="ao-balance">
            {w ? <Money value={w.balance} /> : err ? <span className="ao-dim">—</span> : <span className="ao-skel" aria-busy="true" />}
          </div>
        ) : (
          <h2 className="ao-title">Signal chiqadi —<br />bot o'zi savdo qiladi</h2>
        )}
        {user && err && <p className="ao-err"><Ic name="warning" size={14} /> Balansni yuklab bo'lmadi. Internetni tekshiring.</p>}
        {user && w && (
          <div className="ao-chips">
            <span className={`ao-chip ${active ? 'on' : ''}`}>
              <i className="ao-dot" aria-hidden="true" />
              {active ? 'Avto-savdo faol' : 'Avto-savdo kutmoqda'}
            </span>
            {day !== null && (
              <span className={`ao-chip ${day > 0 ? 'pos' : day < 0 ? 'neg' : ''}`}>Bugun {day === 0 ? '$0.00' : usd(day)}</span>
            )}
          </div>
        )}
        {curve.length > 1 && (
          <figure className="ao-hero-chart">
            <AuroraLine values={curve} height={64} />
            <figcaption className="ao-label">Signallar egri chizig'i · boshidan</figcaption>
          </figure>
        )}
        <button type="button" className="ao-cta" onClick={() => go('#/wallet')}>
          <span>{user ? (active ? 'Balansni boshqarish' : "Balansni to'ldirish") : 'Boshlash'}</span>
          <span className="ao-cta-arrows" aria-hidden="true"><Ic name="arrow" size={16} /></span>
        </button>
      </div>

      <div className="ao-strip">
        <button type="button" className="ao-cell" style={{ '--k': 0 } as CSSProperties} onClick={() => go('#/stats')}>
          <small className="ao-label">Hafta</small>
          <b className={wk && wk.sum < 0 ? 'neg' : 'pos'}>{wk ? <RollNumber value={wk.sum} decimals={1} prefix={wk.sum >= 0 ? '+' : ''} suffix="%" /> : '—'}</b>
          <em>{wk?.n ?? 0} signal</em>
        </button>
        <span className="ao-cell" style={{ '--k': 1 } as CSSProperties}>
          <small className="ao-label">Ochiq</small>
          <b><RollNumber value={st?.open ?? 0} decimals={0} /></b>
          <em>hozir</em>
        </span>
        <button type="button" className="ao-cell" style={{ '--k': 2 } as CSSProperties} onClick={() => go('#/stats')}>
          <small className="ao-label">Yopilgan</small>
          <b><RollNumber value={all?.n ?? 0} decimals={0} /></b>
          <em>jami</em>
        </button>
      </div>

      {months.length > 1 && (
        <div className="ao-months">
          <div className="ao-months-h">
            <b>Oylik natija</b>
            <small className="ao-label">% marjaga nisbatan</small>
          </div>
          <div className="ao-caps">
            {months.map((m, i) => {
              const h = 14 + (Math.abs(m.sum) / maxAbs) * 86;
              const mi = Number(m.m.slice(5, 7)) - 1;
              return (
                <div key={m.m} className={`ao-cap ${i === cur ? 'cur' : ''} ${m.sum < 0 ? 'neg' : ''}`} style={{ '--h': `${h}%`, '--k': i } as CSSProperties}>
                  <em>{m.sum >= 0 ? '+' : ''}{m.sum.toFixed(0)}%</em>
                  <span className="ao-cap-track"><i /></span>
                  <small>{MONTHS[mi] ?? m.m}</small>
                </div>
              );
            })}
          </div>
        </div>
      )}
      <a className="ao-link" href="#/market">
        <span className="ao-link-ic"><Ic name="market" size={18} /></span>
        <span><b>Kripto bozor</b><small>Top 100 tanga narxlari</small></span>
        <Ic name="arrow" size={16} />
      </a>
    </section>
  );
});
