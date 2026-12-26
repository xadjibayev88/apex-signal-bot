// Natijalar — shisha (egasi 2026-12-26): davr tanlovi, signallar natijasi (idishdagi suyuqlik — jamlangan natija,
// foydali/stop nisbati), ko'rsatkichlar, o'z savdolaringiz, oylar, signallar qayerda yopilgani va so'nggi natijalar.
// Hamma raqam /api/stats dan; hisob-kitob o'zgarmagan.
import { dateText, monthShort, tr } from '../i18n';
import { T } from '../i18n/T';
import { months, weeks, type Bar } from '../nx/weeks';
import { Art3D } from '../nx/Art3D';
import { useMemo, useState, type CSSProperties } from 'react';
import { GlassNum } from '../ui/GlassNum';
import { AreaChart } from '../nx/AreaChart';
import type { Pt } from '../nx/chart';
import { cumulative, fromSpark } from '../components/ao/AuroraLine';
import { CoinLogo } from '../components/CoinLogo';
import { Ic } from '../components/Icons';
import { ago, sign, useStats, type Stats } from '../state/data';
import { AccountDays } from '../nx/Portfolio';
import { ClosedSignal, warmClosed } from '../nx/ClosedSignal';
import { StrategiesView } from '../nx/Strategies';
import { ControlView } from '../nx/Control';
import { TradeStats } from '../nx/TradeStats';

type P = 'day' | 'week' | 'month' | 'all';
const LBL: Record<P, string> = { day: 'Kun', week: 'Hafta', month: 'Oy', all: 'Hammasi' };
const SPAN: Record<P, number> = { day: 86400e3, week: 7 * 86400e3, month: 30 * 86400e3, all: Infinity };
const DOTS = 24;
let shown = false;
type View = 'res' | 'str' | 'ctl';
const VIEWS: [View, string][] = [['res', 'Natijalar'], ['str', 'Strategiya'], ['ctl', 'Nazorat']];
let goView: View = 'res';
/** Boshqa sahifadan to'g'ridan-to'g'ri «Nazorat» bo'limiga. */
export function openControl() { goView = 'ctl'; location.hash = '#/stats'; }

/** Egri chiziq: «Hammasi» — serverdagi to'liq egri; qolganlari — davrdagi so'nggi yopilgan signallar (eskisidan yangisiga). */
function curveFor(p: P, st: Stats | undefined): number[] {
  if (!st) return [];
  if (p === 'all') { const v = fromSpark(st.spark); if (v.length > 1) return v; }
  const since = Date.now() - SPAN[p];
  return cumulative(st.recent.filter((g) => g.closed >= since).slice().reverse().map((g) => g.result));
}
const tone = (v: number) => (v > 0.0001 ? 'pos' : v < -0.0001 ? 'neg' : '');

export function StatsPage() {
  const st = useStats();
  const [p, setP] = useState<P>('week');
  const [view, setView] = useState<View>(() => { const v = goView; goView = 'res'; return v; });
  const [first] = useState(() => { const f = !shown; shown = true; return f; });
  const d = st?.periods[p];
  const streak = useMemo(() => { let n = 0; for (const g of st?.recent ?? []) { if (g.result > 0) n += 1; else break; } return n; }, [st]);
  const be = d ? Math.max(0, d.n - d.w - d.l) : 0;
  const pts = useMemo<Pt[]>(() => curveFor(p, st).map((v, i) => ({ t: i, v })), [p, st]);
  const [hit, setHit] = useState<Pt | null>(null);     // grafikda ushlab turilgan nuqta
  const sum = d?.sum ?? 0;
  const val = hit && p !== 'all' ? hit.v : sum;         // «Hammasi» egri chizig'i o'lchovsiz (server chizmasi)
  return (
    <div className={`page ns ${first ? 'ns-first' : ''}`}>
      <header className="ns-top">
        <h1>{view === 'res' ? 'Natijalar' : view === 'str' ? 'Strategiyalar' : 'Nazorat'}</h1>
        {view === 'res' && streak >= 2 && <span className="ns-streak" role="status"><Ic name="flame" size={18} />{`${streak} ketma-ket foyda`}</span>}
      </header>

      <div className="nx-seg px-view" role="tablist" aria-label="Bo'lim">
        {VIEWS.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={view === k} className={view === k ? 'on' : ''} onClick={() => setView(k)}>{l}</button>)}
      </div>

      {view === 'str' ? <StrategiesView /> : view === 'ctl' ? <ControlView /> : <>
      <div className="px-tabs ns-seg" role="tablist" aria-label="Davr">
        {(Object.keys(LBL) as P[]).map((k) => (
          <button key={k} type="button" role="tab" aria-selected={p === k} className={p === k ? 'on' : ''} onClick={() => setP(k)}>{LBL[k]}</button>
        ))}
      </div>

      <section className={`nx-card ns-hero ${sum < 0 ? 'dn' : ''}`} aria-label="Signallar natijasi">
        <Art3D key={sum < 0 ? 'b' : 'a'} kind={sum < 0 ? 'bear' : 'bull'} size={118} />
        <span className="nx-mono"><span>Signallar natijasi</span>, {tr(LBL[p]).toLowerCase()}</span>
        {st ? <GlassNum className="ns-big" text={`${val < 0 ? '−' : val > 0 ? '+' : ''}${Math.abs(val).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`} tone={val < 0 ? 'neg' : 'pos'} quick={!!hit} /> : <span className="ao-skel ns-skel" aria-busy="true" />}
        <span className="ns-sub">{`${d?.n ?? 0} ta yopilgan signal, yelka bilan yig'indi`}</span>
        <div className="ns-curve"><AreaChart liquid pts={pts} height={112} up={sum >= 0} label="Signallar natijasi" fmt={(v) => `${v.toFixed(1)}%`} onPick={setHit} /></div>
        {d && d.n > 0 && (
          <div className="ns-wl" style={{ '--w': d.w / d.n, '--b': be / d.n } as CSSProperties} aria-label={`${d.w} foydali, ${be} zararsiz, ${d.l} stop`}>
            <span className="ns-wl-bar"><i className="w" /><i className="b" /><i className="l" /></span>
            <span className="ns-wl-l"><span><i className="w" />{`${d.w} foydali`}</span>{be > 0 && <span><i className="b" />{`${be} zararsiz`}</span>}<span><i className="l" />{d.l} stop</span></span>
          </div>
        )}
      </section>

      <section className="nx-card ns-tiles" aria-label="Ko'rsatkichlar">
        <Tile k={0} label="Win rate" value={`${Math.round(d?.wr ?? 0)}%`} />
        <Tile k={1} label="Eng yaxshi" value={`${sign(d?.best ?? 0)}%`} cls="pos" />
        <Tile k={2} label="Eng yomon" value={`${sign(d?.worst ?? 0)}%`} cls={(d?.worst ?? 0) < 0 ? 'neg' : (d?.worst ?? 0) > 0 ? 'pos' : ''} />
        <Tile k={3} label="Foydali" value={String(d?.w ?? 0)} cls="pos" />
        <Tile k={4} label="Stop" value={String(d?.l ?? 0)} cls="neg" />
        <Tile k={5} label="Ochiq hozir" value={String(st?.open ?? 0)} />
      </section>

      <AccountDays />
      <TradeStats />
      {st?.mine && st.mine.closed + st.mine.open > 0 && <Mine m={st.mine} />}
      {st && <Bars st={st} />}
      {st?.dist && <Dist d={st.dist} />}
      <Recent st={st} />
      <p className="nx-note ns-note">Natijalar signallar bo'yicha, yelka bilan hisoblangan. O'tgan natija kelajakni kafolatlamaydi; futures savdosi yuqori xavfli.</p>
      </>}
    </div>
  );
}

function Tile({ k, label, value, cls = '' }: { k: number; label: string; value: string; cls?: string }) {
  return (
    <div className="ns-tile" style={{ '--k': k } as CSSProperties}>
      <span className="nx-mono">{label}</span>
      <b className={cls}>{value}</b>
    </div>
  );
}

function Mine({ m }: { m: NonNullable<Stats['mine']> }) {
  return (
    <section className="nx-card ns-mine" aria-label="Sizning savdolaringiz">
      <header className="nx-card-h"><b>Sizning savdolaringiz</b><span className="nx-mono">USDT</span></header>
      <div className="ns-mine-grid">
        <div><span className="nx-mono">Yopilgan PnL</span><b className={m.realized < 0 ? 'neg' : 'pos'}>{sign(m.realized, 2)}</b></div>
        <div><span className="nx-mono">Ochiq PnL</span><b className={m.unrealized < 0 ? 'neg' : 'pos'}>{sign(m.unrealized, 2)}</b></div>
        <div><span className="nx-mono">Savdolar</span><b>{m.closed}<small>, <span>{`ochiq ${m.open}`}</span></small></b></div>
        <div><span className="nx-mono">Win rate</span><b>{Math.round(m.winrate)}%</b></div>
      </div>
    </section>
  );
}

/** Oylar bo'yicha natija; oylar 3 tadan kam bo'lsa — haftalar. Nol chizig'idan yuqori foyda, past zarar; ustun bosilsa tafsiloti chiqadi. */
function Bars({ st }: { st: Stats }) {
  const byMonth = (st.months?.length ?? 0) >= 3;
  const bars = useMemo(() => (byMonth ? months(st.months!) : weeks(st.days ?? [])), [byMonth, st]);
  const [at, setAt] = useState<string | null>(null);
  if (!bars.length) return null;
  const cur = bars.find((x) => x.id === at) ?? [...bars].reverse().find((x) => x.n > 0) ?? bars[bars.length - 1];
  const up = Math.max(0, ...bars.map((x) => x.sum)), down = Math.max(0, ...bars.map((x) => -x.sum));
  const span = Math.max(1, up + down);
  const name = (x: Bar) => (byMonth ? monthShort(x.from.getMonth()) : `${x.from.getDate()}–${x.to.getDate()}`);
  const full = (x: Bar) => (byMonth ? `${monthShort(x.from.getMonth())} ${x.from.getFullYear()}` : x.from.getMonth() === x.to.getMonth() ? `${x.from.getDate()}–${dateText(x.to)}` : `${dateText(x.from)} – ${dateText(x.to)}`);
  const all = st.months?.[st.months.length - 1];
  return (
    <section className="nx-card ns-months" aria-label={byMonth ? "Oylar bo'yicha" : "Haftalar bo'yicha"}>
      <header className="nx-card-h"><b>{byMonth ? "Oylar bo'yicha" : "Haftalar bo'yicha"}</b><span className={`ns-pick ${tone(cur.sum)}`}>{sign(cur.sum, 0)}%</span></header>
      <p className="ns-pick-t"><span data-no-i18n>{full(cur)}</span><span>{cur.n ? `${cur.n} ta signal, ${cur.w} ta foydali` : 'signal yopilmagan'}</span></p>
      <div className="ns-bars" style={{ '--up': up / span } as CSSProperties}>
        {bars.map((x, i) => (
          <button key={x.id} type="button" aria-pressed={x === cur} aria-label={`${full(x)}: ${sign(x.sum, 0)}%`} className={`ns-bar ${tone(x.sum) || 'nil'} ${x === cur ? 'on' : ''}`} style={{ '--h': Math.max(x.n ? 0.03 : 0.012, Math.abs(x.sum) / span), '--k': i } as CSSProperties} onClick={() => setAt(x.id)}>
            <span className="ns-bar-tr"><i /></span>
            <span className="ns-bar-l" data-no-i18n>{name(x)}</span>
          </button>
        ))}
      </div>
      {!byMonth && all && <p className="ns-month"><span data-no-i18n>{monthShort(Number(all.m.slice(5)) - 1)}</span><T s="{0} · {1} ta signal · {2}% foydali" v={[<b className={tone(all.sum)}>{sign(all.sum, 0)}%</b>, String(all.n), String(all.wr)]} /></p>}
    </section>
  );
}

/** Signallar qayerda tugagani: TP3 / TP2 / TP1 / zararsiz / stop. */
function Dist({ d }: { d: NonNullable<Stats['dist']> }) {
  const items: [string, number, string][] = [['TP3', d.tp3, 'tp3'], ['TP2', d.tp2, 'tp2'], ['TP1', d.tp1, 'tp1'], ['Zararsiz', d.be, 'be'], ['Stop', d.stop, 'sl']];
  const tot = items.reduce((a, [, n]) => a + n, 0);
  if (!tot) return null;
  const top = Math.max(...items.map(([, n]) => n));
  return (
    <section className="nx-card ns-dist" aria-label="Signallar qayerda yopildi">
      <header className="nx-card-h"><b>Qayerda yopildi</b><span className="nx-mono">{`${tot} ta signal`}</span></header>
      <div className="ns-stack" aria-hidden="true">
        {items.filter(([, n]) => n > 0).map(([l, n, c]) => <i key={l} className={c} style={{ flexGrow: n }} />)}
      </div>
      <ul className="ns-legend">
        {items.map(([l, n, c]) => (
          <li key={l} style={{ '--w': n / top } as CSSProperties}><i className={c} /><span>{l}</span><u><s className={c} /></u><b>{n}</b><em>{Math.round((n / tot) * 100)}%</em></li>
        ))}
      </ul>
    </section>
  );
}

function Recent({ st }: { st: Stats | undefined }) {
  const rows = st?.recent ?? [];
  const dots = rows.slice(0, DOTS).slice().reverse();
  const [pick, setPick] = useState<Stats['recent'][number] | null>(null);
  return (
    <section className="nx-card ns-recent" aria-label="So'nggi natijalar">
      <header className="nx-card-h"><b>So'nggi natijalar</b><span className="nx-mono">{`oxirgi ${rows.length} ta`}</span></header>
      {dots.length > 1 && (
        <div className="ns-dots" aria-label="Oxirgi natijalar ketma-ketligi">
          {dots.map((g) => <i key={g.id} className={tone(g.result)} />)}
          <span className="nx-mono">eski → yangi</span>
        </div>
      )}
      {!st && Array.from({ length: 4 }, (_, i) => <div key={i} className="ns-row ns-row-skel" />)}
      {st && rows.length === 0 && (
        <div className="ns-empty"><Ic name="calendar" size={28} /><b>Hali yopilgan signal yo'q</b><small>Birinchi signallar yopilishi bilan natijalar shu yerda chiqadi.</small></div>
      )}
      {rows.map((g) => (
        <button key={g.id} type="button" className="ns-row" onPointerDown={() => warmClosed(g.id)} onClick={() => setPick(g)}>
          <CoinLogo sym={g.base} src={`./api/coin-icon/${encodeURIComponent(g.base.toLowerCase())}`} className="ns-coin" />
          <span className="ns-row-t">
            <b>{g.base}<em className={g.side === 'LONG' ? 'long' : 'short'}>{g.side === 'LONG' ? 'Long' : 'Short'} {g.leverage}x</em></b>
            <small>{g.tp ? `TP${g.tp}` : g.result < -0.0001 ? 'Stop' : 'Zararsiz'} · {ago(g.closed)}</small>
          </span>
          <span className={`ns-res ${tone(g.result)}`}>{sign(g.result)}%</span>
          <Ic name="caret" size={16} className="ns-go" />
        </button>
      ))}
      {pick && <ClosedSignal r={pick} onClose={() => setPick(null)} />}
    </section>
  );
}
