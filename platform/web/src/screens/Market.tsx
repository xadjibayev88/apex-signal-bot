// Market (egasi 2026-12-19): eng yirik 100 ta kripto — asl logotip, narx, 24 soatlik o'zgarish,
// 7 kunlik mini grafik. Tanga bosilsa, to'liq sahifa: grafik (barmoq bilan yurgizish), statistika, ma'lumot.
// Ma'lumot server orqali CoinGecko'dan keladi va keshlanadi. Bu savdo maslahati emas.
import { memo, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Ic } from '../components/Icons';
import { CoinLogo } from '../components/CoinLogo';
import { RollNumber } from '../components/fx60/RollNumber';
import { reducedMotion } from '../engine/reduce-motion';
import './market.css';

export type Coin = {
  id: string; sym: string; name: string; img: string; rank: number; price: number;
  ch24: number | null; ch7: number | null; cap: number; vol: number; high: number; low: number; spark: number[];
};
type Info = {
  id: string; sym: string; name: string; img: string; rank: number; price: number; cap: number; vol: number;
  ath: number; athDate: string; atl: number; fdv: number | null; circ: number | null; total: number | null; max: number | null;
  ch24: number | null; ch7: number | null; ch30: number | null; ch1y: number | null; high: number; low: number;
  desc: string; home: string | null; cats: string[];
};
type Filter = 'all' | 'fav' | 'up' | 'down';
const FAV_KEY = 'apex.market.fav';
let marketShown = false;
let memo100: { at: number; coins: Coin[] } | null = null;

export function fmtUsd(v: number | null | undefined, compact = false): string {
  if (v == null || !Number.isFinite(v)) return '—';
  if (compact) {
    const a = Math.abs(v);
    const u = a >= 1e12 ? [1e12, 'T'] : a >= 1e9 ? [1e9, 'B'] : a >= 1e6 ? [1e6, 'M'] : a >= 1e3 ? [1e3, 'K'] : [1, ''];
    return `$${(v / (u[0] as number)).toFixed(a >= 1e3 ? 2 : 0)}${u[1]}`;
  }
  const d = Math.abs(v) >= 1000 ? 2 : Math.abs(v) >= 1 ? 2 : Math.abs(v) >= 0.01 ? 4 : 8;
  return `$${v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })}`;
}
const decOf = (v: number) => (Math.abs(v) >= 1 ? 2 : Math.abs(v) >= 0.01 ? 4 : 8);
const pct = (v: number | null | undefined) => (v == null ? '—' : `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`);
const fmtNum = (v: number | null | undefined) => (v == null ? '—' : v >= 1e9 ? `${(v / 1e9).toFixed(2)}B` : v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : Math.round(v).toLocaleString('en-US'));

function useFavs(): [string[], (id: string) => void] {
  const [f, setF] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem(FAV_KEY) || '[]'); } catch { return []; } });
  const toggle = (id: string) => setF((x) => {
    const n = x.includes(id) ? x.filter((y) => y !== id) : [...x, id];
    try { localStorage.setItem(FAV_KEY, JSON.stringify(n)); } catch { /* yo'q */ }
    return n;
  });
  return [f, toggle];
}

function useTop100() {
  const [coins, setCoins] = useState<Coin[] | null>(memo100?.coins ?? null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    const load = async () => {
      try {
        const r = await fetch('./api/market', { credentials: 'include' });
        const b = await r.json();
        if (!live) return;
        if (!r.ok) return setErr(b.message ?? "Ma'lumot olinmadi");
        memo100 = { at: Date.now(), coins: b.coins };
        setCoins(b.coins); setErr(null);
      } catch { if (live) setErr("Internet aloqasini tekshiring"); }
    };
    if (!memo100 || Date.now() - memo100.at > 60_000) void load();
    const t = window.setInterval(() => document.visibilityState === 'visible' && void load(), 60_000);
    return () => { live = false; clearInterval(t); };
  }, []);
  return { coins, err };
}

const Spark = memo(function Spark({ data, up }: { data: number[]; up: boolean }) {
  if (data.length < 2) return <span className="mk-spark" />;
  const lo = Math.min(...data), hi = Math.max(...data), r = hi - lo || 1;
  const pts = data.map((v, i) => `${((i / (data.length - 1)) * 64).toFixed(1)},${(22 - ((v - lo) / r) * 20).toFixed(1)}`).join(' ');
  return (
    <svg className={`mk-spark ${up ? 'up' : 'down'}`} viewBox="0 0 64 24" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={pts} pathLength={1} />
    </svg>
  );
});

export function MarketPage() {
  const { coins, err } = useTop100();
  const [first] = useState(() => { const f = !marketShown; marketShown = true; return f; });
  const [q, setQ] = useState('');
  const [f, setF] = useState<Filter>('all');
  const [favs, toggleFav] = useFavs();
  const [open, setOpen] = useState<Coin | null>(null);
  // Tezlik: avval 25 qator, qolgani bir lahzadan keyin (birinchi kadr yengil bo'lsin).
  const [limit, setLimit] = useState(25);
  useEffect(() => { const t = window.setTimeout(() => setLimit(1000), 350); return () => clearTimeout(t); }, []);
  const list = useMemo(() => {
    let x = coins ?? [];
    const s = q.trim().toLowerCase();
    if (s) x = x.filter((c) => c.name.toLowerCase().includes(s) || c.sym.includes(s));
    if (f === 'fav') x = x.filter((c) => favs.includes(c.id));
    if (f === 'up') x = [...x].filter((c) => (c.ch24 ?? 0) > 0).sort((a, b) => (b.ch24 ?? 0) - (a.ch24 ?? 0));
    if (f === 'down') x = [...x].filter((c) => (c.ch24 ?? 0) < 0).sort((a, b) => (a.ch24 ?? 0) - (b.ch24 ?? 0));
    return x;
  }, [coins, q, f, favs]);
  const movers = useMemo(() => [...(coins ?? [])].sort((a, b) => Math.abs(b.ch24 ?? 0) - Math.abs(a.ch24 ?? 0)).slice(0, 8), [coins]);
  const total = useMemo(() => (coins ?? []).reduce((s, c) => s + (c.cap || 0), 0), [coins]);
  const upN = (coins ?? []).filter((c) => (c.ch24 ?? 0) > 0).length;

  return (
    <div className={`page mk-page ${first ? 'mk-first' : ''}`}>
      <header className="mk-head">
        <h1>Market</h1>
        <p className="muted">Eng yirik 100 ta kripto · har daqiqada yangilanadi</p>
      </header>

      <section className="mk-sum">
        <div className="mk-sum-a">
          <small>Top 100 bozor qiymati</small>
          <b>{coins ? fmtUsd(total, true) : '—'}</b>
        </div>
        <div className="mk-sum-b">
          <span className="mk-breadth" style={{ '--up': coins ? upN / Math.max(1, coins.length) : 0.5 } as CSSProperties}><i /></span>
          <small><b className="pos">{upN}</b> o'smoqda · <b className="neg">{coins ? coins.length - upN : 0}</b> tushmoqda</small>
        </div>
      </section>

      {coins && coins.length > 8 && (
        <div className="mk-marquee" aria-hidden="true">
          <div className="mk-mq-track">
            {[...coins.slice(0, 18), ...coins.slice(0, 18)].map((c, i) => (
              <span key={c.id + i} className="mk-mq-i"><CoinLogo sym={c.sym} src={c.img} size={22} remoteFirst /><b>{c.sym.toUpperCase()}</b></span>
            ))}
          </div>
        </div>
      )}

      {movers.length > 0 && (
        <div className="mk-movers" role="list">
          {movers.map((c, i) => (
            <button key={c.id} type="button" role="listitem" className="mk-mv" style={{ '--k': i } as CSSProperties} onClick={() => setOpen(c)}>
              <CoinLogo sym={c.sym} src={c.img} size={28} remoteFirst />
              <b>{c.sym.toUpperCase()}</b>
              <span className={(c.ch24 ?? 0) >= 0 ? 'pos' : 'neg'}>{pct(c.ch24)}</span>
            </button>
          ))}
        </div>
      )}

      <label className="mk-search">
        <Ic name="search" size={18} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Qidirish: Bitcoin, ETH…" enterKeyHint="search" />
        {q && <button type="button" onClick={() => setQ('')} aria-label="Tozalash"><Ic name="close" size={14} /></button>}
      </label>

      <div className="mk-chips" role="tablist">
        {([['all', 'Hammasi'], ['fav', 'Sevimlilar'], ['up', "O'suvchilar"], ['down', 'Tushuvchilar']] as [Filter, string][]).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={f === k} className={f === k ? 'on' : ''} onClick={() => setF(k)}>{l}</button>
        ))}
      </div>

      {err && !coins && <div className="panel sig-empty"><Ic name="warning" size={26} /><b>{err}</b></div>}
      {!coins && !err && Array.from({ length: 8 }, (_, i) => <div key={i} className="mk-row mk-skel" />)}
      {coins && list.length === 0 && (
        <div className="panel sig-empty"><Ic name="star" size={26} /><b>{f === 'fav' ? "Sevimlilar hali yo'q" : 'Hech narsa topilmadi'}</b>{f === 'fav' && <small className="muted">Tanga sahifasida yulduzchani bosing.</small>}</div>
      )}
      <div className="mk-list">
        {list.slice(0, limit).map((c, i) => <Row key={c.id} c={c} i={i} fav={favs.includes(c.id)} onOpen={setOpen} />)}
      </div>
      <p className="mk-note muted">Narxlar CoinGecko ma'lumoti. Bu savdo maslahati emas.</p>
      {open && <CoinPage coin={open} fav={favs.includes(open.id)} onFav={() => toggleFav(open.id)} onClose={() => setOpen(null)} />}
    </div>
  );
}

const Row = memo(function Row({ c, i, fav, onOpen }: { c: Coin; i: number; fav: boolean; onOpen: (c: Coin) => void }) {
  const up = (c.ch24 ?? 0) >= 0;
  return (
    <button type="button" className="mk-row" style={{ '--k': Math.min(i, 12) } as CSSProperties} onClick={() => onOpen(c)}>
      <span className="mk-rank">{c.rank}</span>
      <CoinLogo sym={c.sym} src={c.img} className="mk-logo" remoteFirst />
      <span className="mk-name"><b>{c.name}</b><small>{c.sym.toUpperCase()}{fav ? ' ★' : ''}</small></span>
      <Spark data={c.spark} up={(c.ch7 ?? (c.spark.length ? c.spark[c.spark.length - 1] - c.spark[0] : 0)) >= 0} />
      <span className="mk-px"><b>{fmtUsd(c.price)}</b><small className={up ? 'pos' : 'neg'}>{pct(c.ch24)}</small></span>
    </button>
  );
});

const RANGES: [string, string][] = [['1', '24 soat'], ['7', '7 kun'], ['30', '30 kun'], ['365', '1 yil']];

function CoinPage({ coin, fav, onFav, onClose }: { coin: Coin; fav: boolean; onFav: () => void; onClose: () => void }) {
  const [burst, setBurst] = useState(0);
  const [days, setDays] = useState('1');
  const [info, setInfo] = useState<Info | null>(null);
  const [pts, setPts] = useState<number[][] | null>(null); // sham: [vaqt, ochilish, yuqori, past, yopilish]
  const [err, setErr] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    let live = true;
    setPts(null);
    fetch(`./api/market/${encodeURIComponent(coin.id)}?days=${days}&sym=${encodeURIComponent(coin.sym)}`, { credentials: 'include' })
      .then(async (r) => { const b = await r.json(); if (!live) return; if (!r.ok) { setPts([]); return setErr(b.message ?? 'Xato'); } if (b.info) setInfo(b.info); setPts(b.candles ?? []); setErr(null); })
      .catch(() => { if (live) { setPts([]); setErr('Internet aloqasini tekshiring'); } });
    return () => { live = false; };
  }, [coin.id, days]);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const close = () => { if (reducedMotion()) return onClose(); setLeaving(true); window.setTimeout(onClose, 260); };
  const price = info?.price ?? coin.price;
  const rangeCh = pts && pts.length > 1 ? ((pts[pts.length - 1][4] - pts[0][1]) / pts[0][1]) * 100 : coin.ch24 ?? 0;
  const stats: [string, string][] = [
    ['Bozor qiymati', fmtUsd(info?.cap ?? coin.cap, true)],
    ['24 soatlik hajm', fmtUsd(info?.vol ?? coin.vol, true)],
    ['24 soat eng yuqori', fmtUsd(info?.high ?? coin.high)],
    ['24 soat eng past', fmtUsd(info?.low ?? coin.low)],
    ['Eng yuqori (ATH)', fmtUsd(info?.ath)],
    ['Muomalada', info?.circ ? `${fmtNum(info.circ)} ${coin.sym.toUpperCase()}` : '—'],
    ['Maksimal taklif', info?.max ? `${fmtNum(info.max)} ${coin.sym.toUpperCase()}` : '∞'],
    ['To\'liq qiymat (FDV)', fmtUsd(info?.fdv, true)],
  ];
  return createPortal(
    <div className={`mk-cp ${leaving ? 'out' : ''}`} role="dialog" aria-modal="true" aria-label={coin.name}>
      <header className="mk-cp-top">
        <button type="button" className="mk-ib" onClick={close} aria-label="Orqaga"><Ic name="back" size={20} /></button>
        <span className="mk-cp-title"><CoinLogo sym={coin.sym} src={coin.img} size={26} remoteFirst /><b>{coin.name}</b><small>#{coin.rank}</small></span>
        <button type="button" className={`mk-ib ${fav ? 'fav' : ''}`} onClick={() => { if (!fav) setBurst((b) => b + 1); onFav(); }} aria-pressed={fav} aria-label="Sevimlilarga">
          <Ic name="star" size={20} />
          {burst > 0 && <span key={burst} className="f60-burst" aria-hidden="true">{Array.from({ length: 8 }, (_, k) => <i key={k} style={{ '--k': k } as CSSProperties} />)}</span>}
        </button>
      </header>
      <div className="mk-cp-body">
        <section className="mk-cp-hero">
          <div className="mk-cp-logo"><CoinLogo sym={coin.sym} src={info?.img ?? coin.img} remoteFirst /></div>
          <div className="mk-cp-price"><RollNumber value={price} decimals={decOf(price)} prefix="$" /></div>
          <span className={`mk-pill ${rangeCh >= 0 ? 'pos' : 'neg'}`}>{pct(rangeCh)} · {RANGES.find((r) => r[0] === days)?.[1]}</span>
        </section>
        <section className="mk-cp-chart">
          <Chart pts={pts} up={rangeCh >= 0} days={days} />
          <div className="mk-range" role="tablist">
            {RANGES.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={days === k} className={days === k ? 'on' : ''} onClick={() => setDays(k)}>{l}</button>)}
          </div>
        </section>
        {err && <p className="auth-error">{err}</p>}
        <section className="mk-ch4">
          {([['24 soat', info?.ch24 ?? coin.ch24], ['7 kun', info?.ch7 ?? coin.ch7], ['30 kun', info?.ch30], ['1 yil', info?.ch1y]] as [string, number | null | undefined][]).map(([l, v], i) => (
            <div key={l} style={{ '--k': i } as CSSProperties}><small>{l}</small><b className={(v ?? 0) >= 0 ? 'pos' : 'neg'}>{pct(v)}</b></div>
          ))}
        </section>
        <section className="mk-stats">
          {stats.map(([l, v], i) => <div key={l} style={{ '--k': i } as CSSProperties}><small>{l}</small><b>{v}</b></div>)}
        </section>
        {info?.desc ? (
          <section className="mk-about">
            <h3>{coin.name} haqida</h3>
            {info.cats.length > 0 && <div className="mk-cats">{info.cats.map((c) => <span key={c}>{c}</span>)}</div>}
            <p className={more ? 'open' : ''}>{info.desc}</p>
            {info.desc.length > 220 && <button type="button" className="btn btn-text" onClick={() => setMore(!more)}>{more ? 'Yig\'ish' : "To'liq o'qish"}</button>}
            <small className="muted">Tavsif ingliz tilida (CoinGecko).</small>
          </section>
        ) : null}
        <div className="mk-acts">
          <a className="btn btn-primary btn-lg" href={`https://www.binance.com/en/trade/${coin.sym.toUpperCase()}_USDT`} target="_blank" rel="noopener noreferrer">Binance'da ochish</a>
          {info?.home && <a className="btn btn-text" href={info.home} target="_blank" rel="noopener noreferrer">Rasmiy sayt</a>}
        </div>
        <p className="mk-note muted">Kripto narxlari tez o'zgaradi. Bu ma'lumot savdo maslahati emas.</p>
      </div>
    </div>,
    document.body,
  );
}

function Chart({ pts, days }: { pts: number[][] | null; up: boolean; days: string }) {
  const box = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const W = 340, H = 180;
  if (!pts) return <div className="mk-chart skel" aria-hidden="true" />;
  if (pts.length < 2) return <div className="mk-chart empty">Grafik hozircha yo'q</div>;
  const lo = Math.min(...pts.map((p) => p[3])), hi = Math.max(...pts.map((p) => p[2])), r = hi - lo || 1;
  const Y = (v: number) => 6 + (1 - (v - lo) / r) * (H - 12);
  const step = W / pts.length, bw = Math.max(1.6, step * 0.62);
  const pick = (clientX: number) => {
    const b = box.current?.getBoundingClientRect();
    if (!b) return;
    setHover(Math.max(0, Math.min(pts.length - 1, Math.floor(((clientX - b.left) / b.width) * pts.length))));
  };
  const h = hover != null ? pts[hover] : null;
  const when = (t: number) => new Date(t).toLocaleString('uz-UZ', days === '1' ? { hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short', ...(days === '365' ? { year: 'numeric' } : {}) });
  return (
    <div className="mk-chart">
      <div className="mk-chart-tip" style={{ opacity: h ? 1 : 0 }}>
        {h ? <><small>{when(h[0])}</small><span>O <b>{fmtUsd(h[1])}</b></span><span>Y <b>{fmtUsd(h[2])}</b></span><span>P <b>{fmtUsd(h[3])}</b></span><span>Yo <b className={h[4] >= h[1] ? 'pos' : 'neg'}>{fmtUsd(h[4])}</b></span></> : null}
      </div>
      <svg ref={box} key={`${days}-${pts.length}`} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none"
        onPointerDown={(e) => { (e.target as Element).setPointerCapture?.(e.pointerId); pick(e.clientX); }}
        onPointerMove={(e) => (e.buttons || e.pointerType === 'mouse') && pick(e.clientX)}
        onPointerUp={() => setHover(null)} onPointerLeave={() => setHover(null)}>
        {pts.map((p, i) => {
          const x = i * step + step / 2, up = p[4] >= p[1];
          const top = Y(Math.max(p[1], p[4])), bot = Y(Math.min(p[1], p[4]));
          return (
            <g key={p[0]} className={`mk-c ${up ? 'up' : 'down'} ${hover === i ? 'on' : ''}`} style={{ '--k': i } as CSSProperties}>
              <line x1={x} x2={x} y1={Y(p[2])} y2={Y(p[3])} />
              <rect x={x - bw / 2} y={top} width={bw} height={Math.max(1, bot - top)} rx={Math.min(1.5, bw / 3)} />
            </g>
          );
        })}
        {h && hover != null && <line x1={hover * step + step / 2} x2={hover * step + step / 2} y1="0" y2={H} className="mk-cross" />}
      </svg>
    </div>
  );
}
