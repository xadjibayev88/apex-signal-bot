// Bosh sahifa — Aurora Obsidian kompozitsiyasi (2026-12-22): Binance futures hisobi markazda, avto-savdo boshqaruvi,
// ochiq pozitsiyalar, ilova balansi, signallar natijasi. Oldingi izoh (2026-12-21): aurora kartasi markazida katta balans, bugungi PnL, avto-savdo holati,
// signallarning haqiqiy egri chizig'i va bitta asosiy tugma. Hamma raqam haqiqiy: balans va bugungi PnL — /api/wallet,
// qolgani — /api/stats. Kirmagan foydalanuvchiga balans o'rniga kirish taklifi ko'rsatiladi (soxta raqam yo'q).
import { memo, useEffect, useState, type CSSProperties } from 'react';
import { accountApi, useAccount } from '../state/account';
import { useBalance, type Stats } from '../state/data';
import { AutoTradePanel, ConnectCard, FuturesHero, Positions } from '../nx/Futures';
import { AiOrb } from '../nx/ApexAI';
import { openAi } from '../nx/Dock';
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
  const bal = useBalance();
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
  const curve = fromSpark(st?.spark);
  const futures = user && !!bal?.connected;
  const firstName = (me.user?.name ?? '').split(' ')[0];

  return (
    <section className={`nx-home ${first ? 'nx-first' : ''}`} aria-label="Asosiy">
      <header className="nx-top">
        <img src="./apex-mark.svg?v=4" alt="" width={36} height={36} className="nx-top-mark" />
        <span className="nx-top-t">
          <small className="nx-mono">{user ? 'Xush kelibsiz' : 'Futures signallari'}</small>
          <b>{user && firstName ? firstName : 'ApexTrader'}</b>
        </span>
        <span className="nx-live" title="Ma'lumot jonli yangilanadi"><i aria-hidden="true" />Live</span>
        <button type="button" className="nx-top-ai" onClick={openAi} aria-label="Apex AI yordamchisini ochish">
          <AiOrb size={30} />
        </button>
      </header>

      {futures && bal ? (
        <>
          <FuturesHero b={bal} />
          <AutoTradePanel />
          {bal.ok && <Positions b={bal} />}
        </>
      ) : (
        <div className="ao-hero nx-wallet-hero">
          <span className="ao-label">{user ? 'Ilova balansi · USDT' : 'Signallar bo\'yicha avto-savdo'}</span>
          {user ? (
            <div className="ao-balance">
              {w ? <Money value={w.balance} /> : err ? <span className="ao-dim">—</span> : <span className="ao-skel" aria-busy="true" />}
            </div>
          ) : (
            <h2 className="ao-title">Signal chiqadi —<br />bot o'zi savdo qiladi</h2>
          )}
          {user && err && <p className="ao-err"><Ic name="warning" size={14} /> Balansni yuklab bo'lmadi. Internetni tekshiring.</p>}
          {user && w && day !== null && (
            <div className="ao-chips">
              <span className={`ao-chip ${day > 0 ? 'pos' : day < 0 ? 'neg' : ''}`}>Bugun {day === 0 ? '$0.00' : usd(day)}</span>
            </div>
          )}
          <button type="button" className="ao-cta" onClick={() => go(user ? '#/wallet' : '#/profile')}>
            <span>{user ? 'Balansni boshqarish' : 'Kirish va boshlash'}</span>
            <span className="ao-cta-arrows" aria-hidden="true"><Ic name="arrow" size={16} /></span>
          </button>
        </div>
      )}
      {user && bal && !bal.connected && <ConnectCard />}

      {futures && (
        <button type="button" className="nx-card nx-mini" onClick={() => go('#/wallet')}>
          <span className="nx-mini-ic"><Ic name="card" size={18} /></span>
          <span className="nx-mini-t">
            <span className="nx-mono">Ilova balansi</span>
            <b>{w ? <Money value={w.balance} /> : err ? '—' : '…'}</b>
          </span>
          {day !== null && day !== 0 && <span className={`nx-pill ${day > 0 ? 'pos' : 'neg'}`}>Bugun {usd(day)}</span>}
          <Ic name="arrow" size={16} />
        </button>
      )}

      <section className="nx-card nx-perf" aria-label="Signallar natijasi">
        <header className="nx-card-h">
          <b>Signallar natijasi</b>
          <button type="button" className="nx-link" onClick={() => go('#/stats')}>Batafsil <Ic name="arrow" size={13} /></button>
        </header>
        {curve.length > 1 ? (
          <figure className="nx-perf-chart">
            <AuroraLine values={curve} height={70} />
            <figcaption className="nx-mono">egri chiziq · birinchi signaldan beri, marjaga nisbatan</figcaption>
          </figure>
        ) : st ? null : <span className="ao-skel nx-perf-skel" aria-busy="true" />}
        <div className="nx-perf-grid">
          <div style={{ '--k': 0 } as CSSProperties}>
            <span className="nx-mono">Hafta</span>
            <b className={wk && wk.sum < 0 ? 'neg' : 'pos'}>{wk ? <RollNumber value={wk.sum} decimals={1} prefix={wk.sum >= 0 ? '+' : ''} suffix="%" /> : '—'}</b>
            <em>{wk?.n ?? 0} signal</em>
          </div>
          <div style={{ '--k': 1 } as CSSProperties}>
            <span className="nx-mono">Ochiq</span>
            <b><RollNumber value={st?.open ?? 0} decimals={0} /></b>
            <em>hozir</em>
          </div>
          <div style={{ '--k': 2 } as CSSProperties}>
            <span className="nx-mono">Yopilgan</span>
            <b><RollNumber value={all?.n ?? 0} decimals={0} /></b>
            <em>jami</em>
          </div>
        </div>
        {months.length > 1 && (
          <div className="ao-caps nx-caps">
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
        )}
      </section>

      <a className="nx-card nx-mini" href="#/market">
        <span className="nx-mini-ic cyan"><Ic name="market" size={18} /></span>
        <span className="nx-mini-t"><span className="nx-mono">Kripto bozor</span><b className="nx-mini-b">Top 100 tanga narxlari</b></span>
        <Ic name="arrow" size={16} />
      </a>
    </section>
  );
});
