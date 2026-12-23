// Market — Aurora Obsidian (egasi 2026-12-22, noldan qayta qurildi). Eng yirik 100 ta kripto: bozor umumiy
// ko'rinishi (jami qiymat, o'sayotgan/tushayotganlar, kun yetakchilari), qidiruv, filtrlar, sevimlilar, ro'yxat.
// Tanga bosilsa — to'liq sahifa: narx, sham grafigi (barmoq bilan yurgizish), o'zgarishlar, statistika, tavsif.
// API o'zgarmagan: /api/market va /api/market/{id}?days=&sym= (server CoinGecko'dan oladi va keshlaydi).
// Bu savdo maslahati emas.
import { currentLang, locale, monthShort } from '../i18n';
import '../nx/control.css';
import { memo, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Ic } from '../components/Icons';
import { CoinLogo } from '../components/CoinLogo';
import { Art3D } from '../nx/Art3D';
import { RollNumber } from '../components/fx60/RollNumber';
import { reducedMotion } from '../engine/reduce-motion';
import '../nx/market.css';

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
const REFRESH_MS = 60_000;
const FIRST_ROWS = 25;
let marketShown = false;
let memo100: { at: number; coins: Coin[] } | null = null;

export function fmtUsd(v: number | null | undefined, compact = false): string {
  if (v == null || !Number.isFinite(v)) return '—';
  if (compact) {
    const a = Math.abs(v);
    const u = a >= 1e12 ? [1e12, 'T'] : a >= 1e9 ? [1e9, 'B'] : a >= 1e6 ? [1e6, 'M'] : a >= 1e3 ? [1e3, 'K'] : [1, ''];
    return `$${(v / (u[0] as number)).toFixed(a >= 1e3 ? 2 : 0)}${u[1]}`;
  }
  const d = Math.abs(v) >= 1 ? 2 : Math.abs(v) >= 0.01 ? 4 : 8;
  return `$${v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })}`;
}
const decOf = (v: number) => (Math.abs(v) >= 1 ? 2 : Math.abs(v) >= 0.01 ? 4 : 8);
const pct = (v: number | null | undefined) => (v == null ? '—' : `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`);
const fmtNum = (v: number | null | undefined) => (v == null ? '—' : v >= 1e9 ? `${(v / 1e9).toFixed(2)}B` : v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : Math.round(v).toLocaleString('en-US'));
const tone = (v: number | null | undefined) => (v == null ? '' : v >= 0 ? 'pos' : 'neg');

function useFavs(): [string[], (id: string) => void] {
  const [f, setF] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem(FAV_KEY) || '[]'); } catch { return []; } });
  const toggle = (id: string) => setF((x) => {
    const n = x.includes(id) ? x.filter((y) => y !== id) : [...x, id];
    try { localStorage.setItem(FAV_KEY, JSON.stringify(n)); } catch { /* xotira yopiq */ }
    return n;
  });
  return [f, toggle];
}

function useTop100() {
  const [coins, setCoins] = useState<Coin[] | null>(memo100?.coins ?? null);
  const [err, setErr] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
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
      } catch { if (live) setErr('Internet aloqasini tekshiring'); }
    };
    if (tick > 0 || !memo100 || Date.now() - memo100.at > REFRESH_MS) void load();
    const t = window.setInterval(() => document.visibilityState === 'visible' && void load(), REFRESH_MS);
    const sync = () => { if (!memo100) void load(); }; // qulf paytida 423 olgan bo'lsa, ochilgach darhol qayta so'raydi
    window.addEventListener('apex:sync', sync);
    return () => { live = false; clearInterval(t); window.removeEventListener('apex:sync', sync); };
  }, [tick]);
  return { coins, err, retry: () => { setErr(null); setTick((n) => n + 1); } };
}

const Spark = memo(function Spark({ data, up }: { data: number[]; up: boolean }) {
  if (data.length < 2) return <span className="nm-spark" />;
  const lo = Math.min(...data), hi = Math.max(...data), r = hi - lo || 1;
  const pts = data.map((v, i) => `${((i / (data.length - 1)) * 64).toFixed(1)},${(22 - ((v - lo) / r) * 20).toFixed(1)}`).join(' ');
  return (
    <svg className={`nm-spark ${up ? 'up' : 'down'}`} viewBox="0 0 64 24" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={pts} />
    </svg>
  );
});

const FILTERS: [Filter, string][] = [['all', 'Hammasi'], ['fav', 'Sevimli'], ['up', "O'sish"], ['down', 'Tushish']];

export function MarketPage() {
  const { coins, err, retry } = useTop100();
  const [first] = useState(() => { const f = !marketShown; marketShown = true; return f; });
  const [q, setQ] = useState('');
  const [f, setF] = useState<Filter>('all');
  const [favs, toggleFav] = useFavs();
  const [open, setOpen] = useState<Coin | null>(null);
  // Tezlik: avval 25 qator, qolgani bir lahzadan keyin (birinchi kadr yengil bo'lsin).
  const [limit, setLimit] = useState(FIRST_ROWS);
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
  const sum = useMemo(() => {
    const c = coins ?? [];
    const by = [...c].filter((x) => x.ch24 != null).sort((a, b) => (b.ch24 ?? 0) - (a.ch24 ?? 0));
    return {
      total: c.reduce((s, x) => s + (x.cap || 0), 0),
      vol: c.reduce((s, x) => s + (x.vol || 0), 0),
      up: c.filter((x) => (x.ch24 ?? 0) > 0).length,
      n: c.length,
      best: by[0] ?? null,
      worst: by.length > 1 ? by[by.length - 1] : null,
      movers: [...c].sort((a, b) => Math.abs(b.ch24 ?? 0) - Math.abs(a.ch24 ?? 0)).slice(0, 10),
    };
  }, [coins]);
  const back = () => { location.hash = '#/signals'; };

  return (
    <div className={`page nm ${first ? 'nm-first' : ''}`}>
      <header className="nm-top">
        <button type="button" className="nx-icon-btn" onClick={back} aria-label="Bosh sahifaga"><Ic name="back" size={19} /></button>
        <span className="nm-top-t">
          <span className="nx-mono">Kripto bozor · Top 100</span>
          <b>Market</b>
        </span>
        <span className="nx-state on"><i />Jonli</span>
      </header>

      <section className="nx-aurora nx-lux nm-hero" aria-label="Bozor holati">
        <Art3D kind="candles" size={104} light className="nx-hero-art" />
        <span className="nx-mono">Top 100 bozor qiymati</span>
        <div className="nm-hero-v">{coins ? fmtUsd(sum.total, true) : <span className="ao-skel nm-skel-v" aria-busy="true" />}</div>
        <span className="nm-hero-vol">24 soatlik hajm · <b>{coins ? fmtUsd(sum.vol, true) : '—'}</b></span>
        <div className="nm-breadth" style={{ '--up': coins && sum.n ? sum.up / sum.n : 0.5 } as CSSProperties}>
          <span className="nm-breadth-bar"><i /></span>
          <span className="nm-breadth-l">
            <span><b className="pos">{coins ? sum.up : '—'}</b> o'smoqda</span>
            <span><b className="neg">{coins ? sum.n - sum.up : '—'}</b> tushmoqda</span>
          </span>
        </div>
        {sum.best && sum.worst && (
          <div className="nm-lead">
            {([['Kun yetakchisi', sum.best], ['Eng ko\'p tushgan', sum.worst]] as [string, Coin][]).map(([l, c]) => (
              <button key={l} type="button" onClick={() => setOpen(c)}>
                <span className="nx-mono">{l}</span>
                <span className="nm-lead-c"><CoinLogo sym={c.sym} src={c.img} size={22} remoteFirst /><b>{c.sym.toUpperCase()}</b><em className={tone(c.ch24)}>{pct(c.ch24)}</em></span>
              </button>
            ))}
          </div>
        )}
      </section>

      {sum.movers.length > 0 && (
        <section className="nm-movers" aria-label="Eng ko'p harakatlanganlar">
          <span className="nx-mono">24 soatda eng ko'p harakat</span>
          <div className="nm-movers-row" role="list">
            {sum.movers.map((c, i) => (
              <button key={c.id} type="button" role="listitem" className="nm-mv" style={{ '--k': i } as CSSProperties} onClick={() => setOpen(c)}>
                <CoinLogo sym={c.sym} src={c.img} size={30} remoteFirst />
                <b>{c.sym.toUpperCase()}</b>
                <em className={tone(c.ch24)}>{pct(c.ch24)}</em>
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="nm-tools">
        <label className="nm-search">
          <Ic name="search" size={17} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Bitcoin, ETH…" enterKeyHint="search" aria-label="Tanga qidirish" />
          {q && <button type="button" onClick={() => setQ('')} aria-label="Tozalash"><Ic name="close" size={14} /></button>}
        </label>
        <div className="nx-seg nm-seg" role="tablist" aria-label="Filtr">
          {FILTERS.map(([k, l]) => (
            <button key={k} type="button" role="tab" aria-selected={f === k} className={f === k ? 'on' : ''} onClick={() => setF(k)}>
              {k === 'fav' && <Ic name="star" size={12} />}{l}
            </button>
          ))}
        </div>
      </div>

      {err && !coins && (
        <div className="nx-card nm-empty">
          <Ic name="warning" size={24} /><b>{err}</b>
          <button type="button" className="nx-link" onClick={retry}><Ic name="refresh" size={14} /> Qayta urinish</button>
        </div>
      )}
      {coins && list.length === 0 && (
        <div className="nx-card nm-empty">
          <Ic name="star" size={24} />
          <b>{f === 'fav' ? "Sevimlilar hali yo'q" : 'Hech narsa topilmadi'}</b>
          {f === 'fav' && <small>Tanga sahifasida yulduzchani bosing.</small>}
        </div>
      )}
      {(!coins && !err) || list.length > 0 ? (
        <section className="nx-card nm-list" aria-label="Tangalar">
          <div className="nm-list-h" aria-hidden="true"><span className="nx-mono"># Tanga</span><span className="nx-mono">7 kun</span><span className="nx-mono">Narx · 24s</span></div>
          {!coins && Array.from({ length: 8 }, (_, i) => <div key={i} className="nm-row nm-row-skel" />)}
          {list.slice(0, limit).map((c, i) => <Row key={c.id} c={c} i={i} fav={favs.includes(c.id)} onOpen={setOpen} />)}
        </section>
      ) : null}
      <p className="nx-note nm-note">Narxlar CoinGecko ma'lumoti, har daqiqada yangilanadi. Bu savdo maslahati emas.</p>
      {open && <CoinPage coin={open} fav={favs.includes(open.id)} onFav={() => toggleFav(open.id)} onClose={() => setOpen(null)} />}
    </div>
  );
}

const Row = memo(function Row({ c, i, fav, onOpen }: { c: Coin; i: number; fav: boolean; onOpen: (c: Coin) => void }) {
  const week = c.ch7 ?? (c.spark.length ? c.spark[c.spark.length - 1] - c.spark[0] : 0);
  return (
    <button type="button" className="nm-row" style={{ '--k': Math.min(i, 12) } as CSSProperties} onClick={() => onOpen(c)}>
      <span className="nm-rank">{c.rank}</span>
      <CoinLogo sym={c.sym} src={c.img} className="nm-logo" remoteFirst />
      <span className="nm-name"><b>{c.sym.toUpperCase()}{fav && <Ic name="star" size={10} />}</b><small>{c.name}</small></span>
      <Spark data={c.spark} up={week >= 0} />
      <span className="nm-px"><b>{fmtUsd(c.price)}</b><em className={tone(c.ch24)}>{pct(c.ch24)}</em></span>
    </button>
  );
});

const RANGES: [string, string][] = [['1', '24S'], ['7', '7K'], ['30', '30K'], ['365', '1Y']];
const RANGE_LABEL: Record<string, string> = { '1': '24 soat', '7': '7 kun', '30': '30 kun', '365': '1 yil' };

interface FutInfo { ok?: boolean; mark: number; funding: number; nextFunding: number; oiUsd: number; longPct: number | null }
/** Binance futures bozori: funding, ochiq pozitsiyalar hajmi va akkauntlarning long/short nisbati. Futures'da yo'q tanga uchun chiqmaydi. */
function FuturesInfo({ sym }: { sym: string }) {
  const [f, setF] = useState<FutInfo | null>(null);
  useEffect(() => {
    let live = true;
    setF(null);
    fetch(`./api/futures-info/${encodeURIComponent(sym)}`, { credentials: 'include' }).then(async (r) => { const b = await r.json(); if (live && r.ok && b.ok) setF(b); }).catch(() => undefined);
    return () => { live = false; };
  }, [sym]);
  if (!f) return null;
  return (
    <section className="nx-card ct-fut" aria-label="Futures bozori">
      <header className="nx-card-h"><b>Futures bozori</b></header>
      <dl className="px-trio">
        <div><dt>Funding</dt><dd>{`${f.funding > 0 ? '+' : ''}${f.funding.toFixed(4)}%`}</dd></div>
        <div><dt>Keyingisi</dt><dd>{f.nextFunding ? new Date(f.nextFunding).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }) : '—'}</dd></div>
        <div><dt>Ochiq hajm</dt><dd>{fmtUsd(f.oiUsd, true)}</dd></div>
      </dl>
      {f.longPct != null && <>
        <div className="px-ls" style={{ '--l': f.longPct / 100 } as CSSProperties} role="img" aria-label={`Long akkauntlar ${f.longPct}%`}><i className="l" /><i className="s" /></div>
        <p className="px-ls-t"><span><i className="l" />Long {f.longPct}%</span><span><i className="s" />Short {(100 - f.longPct).toFixed(1)}%</span></p>
      </>}
      <p className="px-quiet">{f.funding >= 0 ? "Funding musbat: long'lar short'larga to'laydi." : "Funding manfiy: short'lar long'larga to'laydi."}{' '}<span>Nisbat akkauntlar soni bo'yicha, oxirgi 1 soat.</span></p>
    </section>
  );
}

function CoinPage({ coin, fav, onFav, onClose }: { coin: Coin; fav: boolean; onFav: () => void; onClose: () => void }) {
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
  }, [coin.id, coin.sym, days]);
  const close = () => { if (reducedMotion()) return onClose(); setLeaving(true); window.setTimeout(onClose, 240); };
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current(); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, []);
  const price = info?.price ?? coin.price;
  const rangeCh = pts && pts.length > 1 ? ((pts[pts.length - 1][4] - pts[0][1]) / pts[0][1]) * 100 : coin.ch24 ?? 0;
  const S = coin.sym.toUpperCase();
  const stats: [string, string][] = [
    ['Bozor qiymati', fmtUsd(info?.cap ?? coin.cap, true)],
    ['24s hajm', fmtUsd(info?.vol ?? coin.vol, true)],
    ['24s eng yuqori', fmtUsd(info?.high ?? coin.high)],
    ['24s eng past', fmtUsd(info?.low ?? coin.low)],
    ['Eng yuqori (ATH)', fmtUsd(info?.ath)],
    ["To'liq qiymat (FDV)", fmtUsd(info?.fdv, true)],
    ['Muomalada', info?.circ ? `${fmtNum(info.circ)} ${S}` : '—'],
    ['Maksimal taklif', info?.max ? `${fmtNum(info.max)} ${S}` : '∞'],
  ];
  const changes: [string, number | null | undefined][] = [['24 soat', info?.ch24 ?? coin.ch24], ['7 kun', info?.ch7 ?? coin.ch7], ['30 kun', info?.ch30], ['1 yil', info?.ch1y]];
  return createPortal(
    <div className={`nm-cp ${leaving ? 'out' : ''}`} role="dialog" aria-modal="true" aria-label={coin.name}>
      <header className="nm-cp-top">
        <button type="button" className="nx-icon-btn" onClick={close} aria-label="Orqaga"><Ic name="back" size={19} /></button>
        <span className="nm-cp-title"><b>{coin.name}</b><span className="nx-mono">{S} · #{coin.rank}</span></span>
        <button type="button" className={`nx-icon-btn nm-fav ${fav ? 'on' : ''}`} onClick={onFav} aria-pressed={fav} aria-label={fav ? 'Sevimlilardan olish' : "Sevimlilarga qo'shish"}>
          <Ic name="star" size={18} />
        </button>
      </header>
      <div className="nm-cp-body">
        <section className="nx-aurora nm-cp-hero">
          <span className="nm-cp-id">
            <CoinLogo sym={coin.sym} src={info?.img ?? coin.img} size={44} remoteFirst />
            <span className="nx-mono">{S}/USD</span>
          </span>
          <div className="nm-cp-price"><RollNumber value={price} decimals={decOf(price)} prefix="$" /></div>
          <span className={`nx-pill ${tone(rangeCh)}`}>{pct(rangeCh)} · {RANGE_LABEL[days]}</span>
          <Chart pts={pts} days={days} />
          <div className="nx-seg nm-range" role="tablist" aria-label="Davr">
            {RANGES.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={days === k} className={days === k ? 'on' : ''} onClick={() => setDays(k)}>{l}</button>)}
          </div>
        </section>
        {err && <p className="nx-err"><Ic name="warning" size={14} /> {err}</p>}

        <section className="nm-ch4" aria-label="Narx o'zgarishi">
          {changes.map(([l, v], i) => (
            <div key={l} className={v == null ? '' : tone(v)} style={{ '--k': i } as CSSProperties}>
              <span className="nx-mono">{l}</span><b>{pct(v)}</b>
            </div>
          ))}
        </section>

        <section className="nx-card nm-stats" aria-label="Statistika">
          <header className="nx-card-h"><b>Statistika</b></header>
          <dl>
            {stats.map(([l, v]) => <div key={l}><dt>{l}</dt><dd>{v}</dd></div>)}
          </dl>
        </section>

        <FuturesInfo sym={coin.sym} />

        {info?.desc ? (
          <section className="nx-card nm-about">
            <header className="nx-card-h"><b>{`${coin.name} haqida`}</b></header>
            {info.cats.length > 0 && <div className="nm-cats">{info.cats.slice(0, 6).map((c) => <span key={c}>{c}</span>)}</div>}
            <p className={more ? 'open' : ''}>{info.desc}</p>
            {info.desc.length > 220 && <button type="button" className="nx-link" onClick={() => setMore(!more)}>{more ? "Yig'ish" : "To'liq o'qish"}</button>}
            <small className="nm-src">Tavsif ingliz tilida (CoinGecko).</small>
          </section>
        ) : null}

        <a className="nx-btn" href={`https://www.binance.com/en/trade/${S}_USDT`} target="_blank" rel="noopener noreferrer">
          <span>Binance'da ochish</span>
          <span className="nx-btn-ic"><Ic name="arrow" size={18} /></span>
        </a>
        {info?.home && (
          <a className="nx-btn ghost" href={info.home} target="_blank" rel="noopener noreferrer">
            <span>Rasmiy sayt</span>
            <span className="nx-btn-ic"><Ic name="globe" size={17} /></span>
          </a>
        )}
        <p className="nx-note nm-note">Kripto narxlari tez o'zgaradi. Bu ma'lumot savdo maslahati emas.</p>
      </div>
    </div>,
    document.body,
  );
}

function Chart({ pts, days }: { pts: number[][] | null; days: string }) {
  const box = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const W = 340, H = 168;
  if (!pts) return <div className="nm-chart skel" aria-hidden="true" />;
  if (pts.length < 2) return <div className="nm-chart empty">Grafik hozircha yo'q</div>;
  const lo = Math.min(...pts.map((p) => p[3])), hi = Math.max(...pts.map((p) => p[2])), r = hi - lo || 1;
  const Y = (v: number) => 6 + (1 - (v - lo) / r) * (H - 12);
  const step = W / pts.length, bw = Math.max(1.6, step * 0.62);
  const pick = (clientX: number) => {
    const b = box.current?.getBoundingClientRect();
    if (!b) return;
    setHover(Math.max(0, Math.min(pts.length - 1, Math.floor(((clientX - b.left) / b.width) * pts.length))));
  };
  const h = hover != null ? pts[hover] : null;
  const ohlc = currentLang() === 'uz' ? ['O', 'Y', 'P', 'Yo'] : ['O', 'H', 'L', 'C'];
  const when = (t: number) => {
    const d = new Date(t);
    if (days === '1') return d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
    return `${d.getDate()}${currentLang() === 'uz' ? '-' : ' '}${monthShort(d.getMonth())}${days === '365' ? ` ${d.getFullYear()}` : ''}`;
  };
  return (
    <div className="nm-chart">
      <div className={`nm-tip ${h ? 'on' : ''}`} aria-live="polite">
        {h ? (
          <>
            <span className="nx-mono">{when(h[0])}</span>
            <span>{ohlc[0]} <b>{fmtUsd(h[1])}</b></span><span>{ohlc[1]} <b>{fmtUsd(h[2])}</b></span>
            <span>{ohlc[2]} <b>{fmtUsd(h[3])}</b></span><span>{ohlc[3]} <b className={h[4] >= h[1] ? 'pos' : 'neg'}>{fmtUsd(h[4])}</b></span>
          </>
        ) : (
          <span className="nx-mono">Grafikni barmoq bilan suring</span>
        )}
      </div>
      <svg ref={box} key={`${days}-${pts.length}`} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none"
        onPointerDown={(e) => { (e.target as Element).setPointerCapture?.(e.pointerId); pick(e.clientX); }}
        onPointerMove={(e) => (e.buttons || e.pointerType === 'mouse') && pick(e.clientX)}
        onPointerUp={() => setHover(null)} onPointerLeave={() => setHover(null)}>
        {[0.25, 0.5, 0.75].map((g) => <line key={g} x1="0" x2={W} y1={H * g} y2={H * g} className="nm-grid" />)}
        {pts.map((p, i) => {
          const x = i * step + step / 2, up = p[4] >= p[1];
          const top = Y(Math.max(p[1], p[4])), bot = Y(Math.min(p[1], p[4]));
          return (
            <g key={p[0]} className={`nm-c ${up ? 'up' : 'down'} ${hover === i ? 'on' : hover != null && i > hover ? 'later' : ''}`}>
              <line x1={x} x2={x} y1={Y(p[2])} y2={Y(p[3])} />
              <rect x={x - bw / 2} y={top} width={bw} height={Math.max(1, bot - top)} rx={Math.min(1.5, bw / 3)} />
            </g>
          );
        })}
        {h && hover != null && <line x1={hover * step + step / 2} x2={hover * step + step / 2} y1="0" y2={H} className="nm-cross" />}
      </svg>
      <div className="nm-axis nx-mono" aria-hidden="true"><span>{fmtUsd(hi)}</span><span>{fmtUsd(lo)}</span></div>
    </div>
  );
}
