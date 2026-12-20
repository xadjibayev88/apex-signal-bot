import { ResultDots } from '../components/fx/Watch';
import { BorderBeam } from '../components/fx/Fx';
import { RollNumber } from '../components/fx60/RollNumber';
import { FlipBadges } from '../components/fx60/FlipBadges';
// Natijalar: davrlar bo'yicha PnL, win rate, egri chiziq, o'z savdolaringiz va so'nggi yopilgan signallar.
import { useState } from 'react';
import { Ic } from '../components/Icons';
import { ago, sign, useStats } from '../state/data';

type P = 'day' | 'week' | 'month' | 'all';
const LBL: Record<P, string> = { day: 'Kun', week: 'Hafta', month: 'Oy', all: 'Hammasi' };

export function StatsPage() {
  const st = useStats();
  const [p, setP] = useState<P>('week');
  const d = st?.periods[p];
  return (
    <div className="page st-page">
      <div className="seg sig-seg" role="tablist">
        {(Object.keys(LBL) as P[]).map((k) => (
          <button key={k} type="button" className={p === k ? 'on' : ''} onClick={() => setP(k)}>
            {LBL[k]}
          </button>
        ))}
      </div>

      {(() => {
        // Ketma-ket foydali signallar seriyasi (yangisidan boshlab) — olov belgisi bilan
        let n = 0;
        for (const g of st?.recent ?? []) { if (g.result > 0) n += 1; else break; }
        return n >= 2 ? (
          <div className="f60-streak" role="status">
            <span className="f60-flame" aria-hidden="true"><i /><i /><i /></span>
            <b>{n} ta signal ketma-ket foyda bilan</b>
          </div>
        ) : null;
      })()}

      <section className="panel st-main" key={p}>
        <BorderBeam duration={8} />
        <small className="muted">Signallar natijasi</small>
        <div className={`st-big ${d && d.sum < 0 ? 'neg' : 'pos'}`}>
          <RollNumber value={d?.sum ?? 0} decimals={1} prefix={(d?.sum ?? 0) >= 0 ? '+' : ''} suffix="%" />
        </div>
        {p === 'all' && st?.spark && (
          <svg className="st-spark" viewBox="0 0 300 80" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id="st-g" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor={st.sparkUp ? '#34d399' : '#FF6B9A'} stopOpacity=".35" />
                <stop offset="1" stopColor={st.sparkUp ? '#34d399' : '#FF6B9A'} stopOpacity="0" />
              </linearGradient>
            </defs>
            <polygon points={`0,80 ${st.spark} 300,80`} fill="url(#st-g)" />
            <polyline points={st.spark} fill="none" stroke={st.sparkUp ? '#34d399' : '#FF6B9A'} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
          </svg>
        )}
        <FlipBadges key={p} items={[
          { top: 'Jami', big: String(d?.n ?? 0), bottom: 'signal' },
          { top: 'Win rate', big: `${Math.round(d?.wr ?? 0)}%`, bottom: LBL[p].toLowerCase() },
          { top: 'Foydali', big: String(d?.w ?? 0), bottom: 'signal', tone: 'pos' },
          { top: 'Stop', big: String(d?.l ?? 0), bottom: 'signal', tone: 'neg' },
          { top: 'Eng yaxshi', big: `${sign(d?.best ?? 0)}%`, bottom: 'bitta signal', tone: 'pos' },
          { top: 'Eng yomon', big: `${sign(d?.worst ?? 0)}%`, bottom: 'bitta signal', tone: 'neg' },
        ]} />
      </section>

      {st?.mine && (
        <section className="panel st-mine">
          <div className="panel-h"><b>Sizning savdolaringiz</b><span className="muted">USDT</span></div>
          <div className="st-grid">
            <div><small>Yopilgan PnL</small><b className={st.mine.realized < 0 ? 'neg' : 'pos'}>{sign(st.mine.realized, 2)}</b></div>
            <div><small>Ochiq PnL</small><b className={st.mine.unrealized < 0 ? 'neg' : 'pos'}>{sign(st.mine.unrealized, 2)}</b></div>
            <div><small>Savdolar</small><b>{st.mine.closed} <small className="muted">· ochiq {st.mine.open}</small></b></div>
            <div><small>Win rate</small><b>{Math.round(st.mine.winrate)}%</b></div>
          </div>
        </section>
      )}

      {st?.months && st.months.length > 0 && <Months rows={st.months} />}
      {st && st.recent.length > 0 && <ResultDots rows={st.recent} />}
      {st?.dist && <Dist d={st.dist} />}

      <h2 className="section-title">So'nggi natijalar</h2>
      {st && st.recent.length === 0 && (
        <div className="panel sig-empty">
          <Ic name="calendar" size={28} />
          <b>Hali yopilgan signal yo'q</b>
          <small className="muted">Birinchi signallar yopilishi bilan natijalar shu yerda chiqadi.</small>
        </div>
      )}
      <div className="panel st-list">
        {st?.recent.map((g) => (
          <div key={g.id} className="st-row">
            <span className={`st-dot ${g.result > 0 ? 'pos' : g.result < 0 ? 'neg' : ''}`} />
            <span className="st-name">
              <b>${g.base}</b>
              <small className="muted">{g.side} · {g.leverage}x{g.premium ? ' · ★' : ''} · {g.tp ? `TP${g.tp}` : g.result < -0.0001 ? 'Stop' : 'Zararsiz'} · {ago(g.closed)}</small>
            </span>
            <b className={g.result > 0 ? 'pos' : g.result < 0 ? 'neg' : ''}>{sign(g.result)}%</b>
          </div>
        ))}
      </div>
    </div>
  );
}

const MON = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];

/** Oylar bo'yicha natija: har oy ustuni (PnL %), signallar soni va win rate. */
function Months({ rows }: { rows: NonNullable<ReturnType<typeof useStats>>['months'] & object }) {
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.sum)));
  return (
    <section className="panel st-months">
      <div className="panel-h"><b>Oylar bo'yicha</b><span className="muted">PnL · win rate</span></div>
      <div className="st-bars">
        {rows.map((r) => {
          const h = Math.max(4, (Math.abs(r.sum) / max) * 100);
          return (
            <div key={r.m} className="st-bar-col">
              <b className={r.sum < 0 ? 'neg' : 'pos'}>{sign(r.sum, 0)}%</b>
              <div className="st-bar-track"><i className={r.sum < 0 ? 'neg' : 'pos'} style={{ height: `${h}%` }} /></div>
              <small>{MON[Number(r.m.slice(5)) - 1]}</small>
              <small className="muted">{r.n} · {r.wr}%</small>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** Signallar qayerda tugagani: TP1 / TP2 / TP3 / zararsiz / stop. */
function Dist({ d }: { d: { tp1: number; tp2: number; tp3: number; stop: number; be: number } }) {
  const items: [string, number, string][] = [['TP3', d.tp3, 'pos'], ['TP2', d.tp2, 'pos'], ['TP1', d.tp1, 'pos'], ['Zararsiz', d.be, ''], ['Stop', d.stop, 'neg']];
  const tot = items.reduce((a, [, n]) => a + n, 0);
  if (!tot) return null;
  return (
    <section className="panel st-dist">
      <div className="panel-h"><b>Signallar qayerda yopildi</b><span className="muted">{tot} ta</span></div>
      {items.map(([l, n, c]) => (
        <div key={l} className="st-dist-row">
          <span>{l}</span>
          <div className="st-dist-track"><i className={c} style={{ width: `${(n / tot) * 100}%` }} /></div>
          <b>{n}</b>
          <small className="muted">{Math.round((n / tot) * 100)}%</small>
        </div>
      ))}
    </section>
  );
}
