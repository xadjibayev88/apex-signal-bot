// Bosh sahifa (Aurora Obscura, 2026-12-21): markazda katta balans, bugungi PnL, avto-savdo holati va bitta asosiy tugma.
// Hamma raqam haqiqiy: balans va bugungi PnL — /api/wallet (tarixdagi «pnl» yozuvlari), qolgani — /api/stats.
// Kirmagan foydalanuvchiga balans o'rniga kirish taklifi ko'rsatiladi (soxta raqam yo'q).
import { memo, useEffect, useState, type CSSProperties } from 'react';
import { accountApi, useAccount } from '../state/account';
import type { Stats } from '../state/data';
import { RollNumber } from './fx60/RollNumber';
import { Ic } from './Icons';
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
  const months = (st?.months ?? []).slice(-7);
  const maxAbs = Math.max(1, ...months.map((m) => Math.abs(m.sum)));
  const cur = months.length - 1;
  const go = (h: string) => { location.hash = h; };
  const day = todayPnl(w?.history);
  const active = !!w && w.balance > 0;

  return (
    <section className={`db ao-home ${first ? 'db-first' : ''}`} aria-label="Umumiy ko'rinish">
      <div className="ao-hero">
        <span className="ao-hero-glow" aria-hidden="true" />
        <svg className="ao-ribbon" viewBox="0 0 360 160" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="ao-rib" x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" stopColor="#7557F6" stopOpacity="0" />
              <stop offset=".35" stopColor="#7557F6" />
              <stop offset=".7" stopColor="#35D9FF" />
              <stop offset="1" stopColor="#16D6B0" />
            </linearGradient>
          </defs>
          <path className="r1" d="M-10 128 C 70 118, 110 64, 180 70 S 290 30, 370 18" />
          <path className="r2" d="M-10 148 C 80 140, 140 96, 200 98 S 300 66, 370 54" />
        </svg>
        <small className="ao-eyebrow">{user ? 'Umumiy balans' : 'ApexTrader · avto-savdo'}</small>
        {user ? (
          <div className="ao-balance">
            {w ? <RollNumber value={w.balance} prefix="$" group=" " /> : err ? <span className="ao-dim">—</span> : <span className="ao-skel" aria-busy="true" />}
          </div>
        ) : (
          <h2 className="ao-title">Signallar bo'yicha<br />avtomatik savdo</h2>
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
        <button type="button" className="ao-cta" onClick={() => go('#/wallet')}>
          {user ? (active ? 'Balansni boshqarish' : "Balansni to'ldirish") : 'Boshlash'}
          <Ic name="arrow" size={16} />
        </button>
      </div>

      <div className="ao-stats">
        <button type="button" className="ao-stat" style={{ '--k': 0 } as CSSProperties} onClick={() => go('#/stats')}>
          <small>Haftalik natija</small>
          <b className={wk && wk.sum < 0 ? 'neg' : 'pos'}>{wk ? <RollNumber value={wk.sum} decimals={1} prefix={wk.sum >= 0 ? '+' : ''} suffix="%" /> : '—'}</b>
          <em>{wk?.n ?? 0} ta signal</em>
        </button>
        <span className="ao-stat" style={{ '--k': 1 } as CSSProperties}>
          <small>Ochiq signallar</small>
          <b><RollNumber value={st?.open ?? 0} decimals={0} /></b>
          <em>jami {all?.n ?? 0} ta yopilgan</em>
        </span>
      </div>

      {months.length > 1 && (
        <div className="db-bars-card">
          <div className="db-bars-h">
            <span><b>Oylik natija</b><small>signallar foizi, marjaga nisbatan</small></span>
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
      <a className="ao-link" href="#/market"><Ic name="market" size={16} /> Kripto bozor narxlari <Ic name="arrow" size={14} /></a>
    </section>
  );
});
