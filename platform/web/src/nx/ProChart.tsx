// TradingView «lightweight-charts» (Apache-2.0) asosidagi sham grafik: barmoq bilan suriladi, ikki barmoq bilan kattalashadi,
// hajm ustunlari, kirish / TP / SL zonalari va jonli oxirgi sham. Kutubxona faqat grafik ochilganda yuklanadi.
import { useEffect, useRef, useState } from 'react';
import type { AutoscaleInfo, IChartApi, ISeriesApi, ISeriesPrimitive, MouseEventParams, Time, UTCTimestamp } from 'lightweight-charts';
import { currentLang, monthShort } from '../i18n';
import { clampRange, legendOf, toBars, withLive, type Row } from './prochart';

export interface Zone { entry: number; stop: number; targets: number[]; hit: number; long: boolean; from?: number; /** Yopilgan savdo: tugagan sham vaqti va chiqish narxi. */ to?: number; exit?: number }
interface Props { rows: Row[] | null; live?: number | null; zone?: Zone; height?: number; daily?: boolean; label: string; fmt: (n: number) => string; decimals: number; fit?: boolean; credit?: boolean }

/** Har qanday CSS rangni (color-mix, oklch ham) rgba matnga aylantiradi — kanvas kutubxonasi shuni tushunadi. */
function rgba(color: string, alpha = 1): string {
  const c = document.createElement('canvas');
  c.width = c.height = 1;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) return `rgba(128,128,128,${alpha})`;
  g.fillStyle = color;
  g.fillRect(0, 0, 1, 1);
  const [r, gg, b, a] = g.getImageData(0, 0, 1, 1).data;
  return `rgba(${r},${gg},${b},${((a / 255) * alpha).toFixed(3)})`;
}

/** Kirishdan TP gacha yashil, SL gacha qizil zona — TradingView'dagi Long/Short asbobi kabi. Yopilgan savdoda zona chiqishda tugaydi
    va kirishdan chiqishgacha chiziq tortiladi. */
function zonePrimitive(chart: IChartApi, series: ISeriesApi<'Candlestick'>, z: Zone, up: string, down: string, path: string): ISeriesPrimitive<Time> {
  const draw = (target: { useBitmapCoordinateSpace: (f: (s: { context: CanvasRenderingContext2D; bitmapSize: { width: number; height: number }; horizontalPixelRatio: number; verticalPixelRatio: number }) => void) => void }) => {
    target.useBitmapCoordinateSpace(({ context: g, bitmapSize, horizontalPixelRatio: hx, verticalPixelRatio: vx }) => {
      const y = (p: number) => { const c = series.priceToCoordinate(p); return c == null ? null : c * vx; };
      const en = y(z.entry), sl = y(z.stop), tp = y(z.targets[z.targets.length - 1]);
      if (en == null || sl == null || tp == null) return;
      const x0 = z.from ? chart.timeScale().timeToCoordinate(z.from as UTCTimestamp) : null;
      const x1 = z.to ? chart.timeScale().timeToCoordinate(z.to as UTCTimestamp) : null;
      const x = Math.max(0, (x0 ?? 0) * hx), w = (x1 == null ? bitmapSize.width : Math.max(x + 2 * hx, x1 * hx)) - x;
      g.fillStyle = up; g.fillRect(x, Math.min(en, tp), w, Math.abs(tp - en));
      g.fillStyle = down; g.fillRect(x, Math.min(en, sl), w, Math.abs(sl - en));
      const ex = z.exit == null ? null : y(z.exit);
      if (ex == null || x1 == null || x0 == null) return;
      g.strokeStyle = g.fillStyle = path; g.lineWidth = 1.6 * hx; g.setLineDash([5 * hx, 4 * hx]);
      g.beginPath(); g.moveTo(x0 * hx, en); g.lineTo(x1 * hx, ex); g.stroke(); g.setLineDash([]);
      for (const [cx, cy] of [[x0 * hx, en], [x1 * hx, ex]]) { g.beginPath(); g.arc(cx, cy, 4 * hx, 0, 7); g.fill(); }
    });
  };
  const view = { zOrder: () => 'bottom' as const, renderer: () => ({ draw }) };
  return { paneViews: () => [view] };
}

export function ProChart({ rows, live, zone, height = 236, daily, label, fmt, decimals, fit, credit = true }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const api = useRef<{ chart: IChartApi; k: ISeriesApi<'Candlestick'>; v: ISeriesApi<'Histogram'>; up: string; dn: string } | null>(null);
  const range = useRef<{ lo: number; hi: number } | null>(null);
  const [ready, setReady] = useState(false);
  const [fail, setFail] = useState(false);
  const [pick, setPick] = useState<ReturnType<typeof legendOf> | null>(null);
  const bars = rows ? toBars(rows) : null;
  const key = `${zone?.entry}|${zone?.stop}|${zone?.targets.join()}|${zone?.hit}|${zone?.from}|${zone?.to}|${zone?.exit}|${decimals}|${daily}`;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let dead = false;
    let stop = () => {};
    void import('lightweight-charts').then((L) => {
      if (dead) return;
      const css = getComputedStyle(el), col = (n: string, a = 1) => rgba(css.getPropertyValue(n).trim() || '#888', a);
      const up = col('--nx-mint'), dn = col('--nx-coral');
      const chart = L.createChart(el, {
        autoSize: true,
        layout: { background: { type: L.ColorType.Solid, color: 'transparent' }, textColor: col('--nx-muted'), fontFamily: css.fontFamily, fontSize: 11, attributionLogo: false },
        grid: { vertLines: { visible: false }, horzLines: { color: col('--nx-hair') } },
        rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.08, bottom: 0.2 } },
        timeScale: { borderVisible: false, timeVisible: !daily, secondsVisible: false, rightOffset: 4, minBarSpacing: 1.6, fixLeftEdge: true },
        crosshair: { mode: L.CrosshairMode.Magnet, vertLine: { color: col('--nx-muted', 0.55), width: 1, style: L.LineStyle.Solid, labelBackgroundColor: col('--nx-violet') }, horzLine: { color: col('--nx-muted', 0.55), style: L.LineStyle.Dashed, labelBackgroundColor: col('--nx-violet') } },
        handleScroll: { vertTouchDrag: false, mouseWheel: false, horzTouchDrag: true, pressedMouseMove: true },
        handleScale: { mouseWheel: false, pinch: true, axisPressedMouseMove: true, axisDoubleClickReset: true },
        kineticScroll: { touch: true, mouse: false },
        localization: { locale: currentLang(), priceFormatter: fmt },
      });
      const k = chart.addSeries(L.CandlestickSeries, {
        upColor: up, downColor: dn, wickUpColor: up, wickDownColor: dn, borderVisible: false,
        priceFormat: { type: 'price', precision: decimals, minMove: 1 / 10 ** decimals }, priceLineStyle: L.LineStyle.Dotted, lastValueVisible: !zone?.to, priceLineVisible: !zone?.to,
        autoscaleInfoProvider: (base: () => AutoscaleInfo | null) => clampRange(base(), range.current),
      });
      const v = chart.addSeries(L.HistogramSeries, { priceScaleId: 'hajm', priceFormat: { type: 'volume' }, lastValueVisible: false, priceLineVisible: false });
      v.priceScale().applyOptions({ scaleMargins: { top: 0.84, bottom: 0 } });
      if (zone) {
        range.current = { lo: Math.min(zone.stop, zone.entry, ...zone.targets), hi: Math.max(zone.stop, zone.entry, ...zone.targets) };
        k.attachPrimitive(zonePrimitive(chart, k, zone, col('--nx-mint', 0.13), col('--nx-coral', 0.13), col('--t1')));
        const line = (price: number, color: string, title: string, style: number) => k.createPriceLine({ price, color, title, lineWidth: 1, lineStyle: style, axisLabelVisible: true });
        line(zone.entry, col('--nx-violet'), '', L.LineStyle.Solid);
        line(zone.stop, dn, 'SL', L.LineStyle.Dashed);
        zone.targets.forEach((t, i) => line(t, i < zone.hit ? up : col('--nx-mint', 0.75), `TP${i + 1}${i < zone.hit ? ' ✓' : ''}`, i < zone.hit ? L.LineStyle.Solid : L.LineStyle.Dashed));
      } else range.current = null;
      const move = (e: MouseEventParams<Time>) => setPick(e.time == null ? null : legendOf(e.seriesData.get(k) as never, e.time as number));
      chart.subscribeCrosshairMove(move);
      api.current = { chart, k, v, up: col('--nx-mint', 0.32), dn: col('--nx-coral', 0.32) };
      setReady(true);
      // kun/tun rejimi almashsa ranglar yangilanadi
      const mo = new MutationObserver(() => {
        const s = getComputedStyle(el), q = (n: string, a = 1) => rgba(s.getPropertyValue(n).trim() || '#888', a), u = q('--nx-mint'), d = q('--nx-coral');
        chart.applyOptions({ layout: { textColor: q('--nx-muted') }, grid: { horzLines: { color: q('--nx-hair') } } });
        k.applyOptions({ upColor: u, downColor: d, wickUpColor: u, wickDownColor: d });
      });
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-skin'] });
      stop = () => { mo.disconnect(); chart.unsubscribeCrosshairMove(move); api.current = null; chart.remove(); };
    }).catch(() => !dead && setFail(true));
    return () => { dead = true; setReady(false); stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const n = bars?.length ?? 0, t0 = bars?.[0]?.time, t1 = bars?.[n - 1]?.time;
  useEffect(() => {
    const a = api.current;
    if (!ready || !a || !bars?.length) return;
    const list = withLive(bars, live);
    a.k.setData(list.map((b) => ({ ...b, time: b.time as UTCTimestamp })));
    a.v.setData(list.map((b) => ({ time: b.time as UTCTimestamp, value: b.volume, color: b.close >= b.open ? a.up : a.dn })));
    const at = zone?.from ? list.findIndex((b) => b.time >= zone.from!) : -1; // signal boshlangan joy ham ko'rinsin
    const over = zone?.to ? list.findIndex((b) => b.time >= zone.to!) : -1;
    if (fit) a.chart.timeScale().fitContent();
    else if (at >= 0 && over >= 0) { const pad = Math.max(10, Math.round((over - at) * 0.35)); a.chart.timeScale().setVisibleLogicalRange({ from: Math.max(-1, at - pad), to: Math.min(list.length + 3, over + pad) }); }
    else a.chart.timeScale().setVisibleLogicalRange({ from: Math.max(-1, Math.min(list.length - 72, at > 0 ? at - 12 : list.length)), to: list.length + 3 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, n, t0, t1]);
  useEffect(() => {
    const a = api.current;
    if (!ready || !a || !bars?.length || live == null) return;
    const b = withLive(bars, live)[bars.length - 1];
    a.k.update({ ...b, time: b.time as UTCTimestamp });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, live]);

  // Yopilgan savdoda yozuv ham chiqish shamini ko'rsatadi, hozirgi bozorni emas
  const done = zone?.to && bars ? bars.findIndex((b) => b.time >= zone.to!) : -1;
  const last = !bars?.length ? null : done >= 0 ? legendOf(bars[done], bars[done].time) : legendOf(withLive(bars, live)[n - 1], bars[n - 1].time);
  const s = pick ?? last;
  const when = (t: number) => { // vaqt allaqachon foydalanuvchi soatida — UTC deb o'qiladi
    const d = new Date(t * 1000), day = `${d.getUTCDate()}${currentLang() === 'uz' ? '-' : ' '}${monthShort(d.getUTCMonth())}`;
    return daily ? `${day} ${d.getUTCFullYear()}` : `${day} ${d.toISOString().slice(11, 16)}`;
  };
  if (fail || (rows && !n)) return <div className="pc empty" style={{ height }}>Grafik hozircha yo'q</div>;
  return (
    <div className="pc">
      <div className="pc-leg" data-no-i18n="" aria-hidden="true">
        {s ? <><span>{when(s.time)}</span><span>O <b>{fmt(s.open)}</b></span><span>H <b>{fmt(s.high)}</b></span><span>L <b>{fmt(s.low)}</b></span><span>C <b className={s.up ? 'pos' : 'neg'}>{fmt(s.close)}</b></span><b className={s.up ? 'pos' : 'neg'}>{s.pct}</b></> : <span>&nbsp;</span>}
      </div>
      <div ref={box} className={`pc-box ${ready && n ? 'on' : ''}`} style={{ height }} role="img" aria-label={label} data-sfx="off" />
      {credit && <a className="pc-src" href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer" data-no-i18n="">TradingView Lightweight Charts™</a>}
    </div>
  );
}
