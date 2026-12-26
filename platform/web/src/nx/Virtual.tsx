// Virtual hisob (egasi 2026-12-22): har foydalanuvchiga $100 virtual mablag'. Signal kartasidan ochiladi, natija haqiqiy bozor
// narxidan hisoblanadi, birjaga hech narsa yuborilmaydi. Raqam yonida «Virtual» yozuvi HAR DOIM turadi — olib tashlanmasin.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { dateText, tr } from '../i18n';
import { CoinLogo } from '../components/CoinLogo';
import { Art3D } from './Art3D';
import { Ic } from '../components/Icons';
import { Money } from '../components/ao/Money';
import { useKeep } from '../engine/keep';
import { confirmAction, failed, haptic, succeeded } from '../engine/tgui';
import { accountApi, useAccount } from '../state/account';
import { fmtPx, put, useVirtual, useVirtualPeek, type Sig, type Virtual, type VTrade } from '../state/data';
import { AreaChart } from './AreaChart';
import { money } from './Portfolio';
import { blocked, levOf, maxAmount, stopLoss } from './vmath';

const tone = (v: number) => (v > 0.004 ? 'pos' : v < -0.004 ? 'neg' : '');
const VTag = () => <span className="vt-tag">Virtual</span>;

/** Bosh sahifadagi karta: katta raqam, o'z savdolaridan yig'ilgan grafik va natija. */
export function VirtualCard() {
  const v = useVirtual();
  const [all, setAll] = useState(false);
  const box = useRef<HTMLElement>(null);
  const kept = useKeep('virtual', box, !!v);
  if (!v) return <div className="nx-card nx-skel-card" style={kept ? { minHeight: kept } : undefined} aria-busy="true" />;
  const res = v.equity - v.start;
  const nOpen = v.trades.filter((t) => t.open).length;
  const pts = v.curve.length ? [...v.curve, { t: Date.now(), v: v.equity }] : [];
  return (
    <section ref={box} className="nx-card vt" aria-label="Virtual hisob">
      <header className="nx-card-h"><b>Virtual hisob</b>
        {v.trades.length > 0 && <button type="button" className="nx-link vt-all" onClick={() => setAll(true)}>Savdolar <Ic name="arrow" size={14} /></button>}
      </header>
      <div className="vt-big"><Money value={v.equity} /><VTag /></div>
      {v.trades.length === 0 ? (
        <p className="nx-empty">Signallarni pul tikmasdan sinab ko'ring: quyidagi ochiq signalda «Virtual hisobda ochish» tugmasini bosing.</p>
      ) : (
        <>
          <p className="vt-sub"><b className={tone(res)}>{money(res, true)}</b> <span>{`${money(v.start).replace('.00', '')} dan boshlab`}</span></p>
          {pts.length > 1 && <AreaChart pts={pts} height={96} up={res >= 0} label="Virtual hisob grafigi" />}
          <dl className="vt-dl">
            <div><dt>Bo'sh</dt><dd>{money(v.free)}</dd></div>
            <div><dt>Ochiq savdolar</dt><dd>{nOpen}</dd></div>
            <div><dt>Yopilgan</dt><dd>{v.n}</dd></div>
          </dl>
        </>
      )}
      {v.canReset && <Reset />}
      <p className="vt-foot">Haqiqiy pul emas, yechib bo'lmaydi.</p>
      {all && <TradesSheet v={v} onClose={() => setAll(false)} />}
    </section>
  );
}

function Reset() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const go = async () => {
    if (!(await confirmAction("Virtual hisob yana $100 dan boshlansinmi? Hozirgi grafik va tarix yangi hisobda ko'rinmaydi."))) return;
    setBusy(true); setErr('');
    const r = await accountApi<Virtual & { message?: string }>('virtual/reset', { method: 'POST', body: '{}' });
    setBusy(false);
    if (r.ok) put('virtual', r.body); else setErr(r.body.message ?? "Saqlab bo'lmadi. Qayta urinib ko'ring.");
  };
  return (
    <div className="vt-reset">
      <p>Virtual mablag' tugadi. Haqiqiy hisobda bu pul qaytmas edi.</p>
      <button type="button" className="nx-btn ghost" disabled={busy} onClick={() => void go()}>
        <span>$100 bilan qayta boshlash</span><span className="nx-btn-ic"><Ic name="refresh" size={17} /></span>
      </button>
      {err && <p className="nx-err">{err}</p>}
    </div>
  );
}

export function Sheet({ title, art, onClose, children }: { title: string; art?: ReactNode; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return createPortal(
    <div className="modal-back nx-back" onClick={onClose}>
      <div className="sheet nx-sheet vt-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={title}>
        <span className="nx-grab" aria-hidden="true" />
        <header className="vt-sheet-h"><h3>{title}</h3>{art}<button type="button" className="nx-icon-btn" onClick={onClose} aria-label="Yopish"><Ic name="close" size={22} /></button></header>
        {children}
      </div>
    </div>,
    document.body,
  );
}

function Row({ t }: { t: VTrade }) {
  const long = t.side === 'LONG';
  return (
    <li className="vt-row">
      <CoinLogo sym={t.base} src={`./api/coin-icon/${encodeURIComponent(t.base.toLowerCase())}`} className="vt-coin" />
      <span className="vt-row-t">
        <b>{t.base} <em className={long ? 'pos' : 'neg'}>{long ? 'Long' : 'Short'} {t.leverage}x</em></b>
        <small>{t.open ? `${money(t.margin)} · ${fmtPx(t.entry)} → ${fmtPx(t.price)}` : <>{money(t.margin)} · {dateText(new Date(t.closed ?? t.created))} · <span>{t.note}</span></>}</small>
      </span>
      <span className="vt-row-v"><b className={tone(t.pnl)}>{money(t.pnl, true)}</b><small>{t.pct > 0 ? '+' : ''}{t.pct}%</small></span>
    </li>
  );
}

function TradesSheet({ v, onClose }: { v: Virtual; onClose: () => void }) {
  const open = v.trades.filter((t) => t.open), done = v.trades.filter((t) => !t.open);
  return (
    <Sheet title="Virtual savdolar" art={<Art3D kind={v.w >= v.l ? 'bull' : 'bear'} size={80} />} onClose={onClose}>
      <div className="vt-big sm"><span>{money(v.equity)}</span><VTag /></div>
      <dl className="vt-dl">
        <div><dt>Foydali</dt><dd>{v.w}</dd></div>
        <div><dt>Zararli</dt><dd>{v.l}</dd></div>
        <div><dt>Komissiya</dt><dd>{money(v.fees)}</dd></div>
      </dl>
      {open.length > 0 && <><h4>Ochiq savdolar</h4><ul className="vt-list">{open.map((t) => <Row key={t.id} t={t} />)}</ul></>}
      {done.length > 0 && <><h4>Yopilgan savdolar</h4><ul className="vt-list">{done.map((t) => <Row key={t.id} t={t} />)}</ul></>}
      <p className="nx-note">{`Kirish narxi bozordan olinadi, har ochish va yopishda ${v.feePct}% komissiya hisoblanadi. Funding va narx sirpanishi hisobga olinmagan, shuning uchun haqiqiy savdo natijasi boshqacha bo'lishi mumkin. O'tgan natija kelajakni kafolatlamaydi.`}</p>
    </Sheet>
  );
}

/** Signal kartasidagi tugma: ochiq bo'lsa — natijasi, bo'lmasa — summa tanlash oynasi. */
export function VirtualOpen({ g }: { g: Sig }) {
  const { me } = useAccount();
  const v = useVirtualPeek();
  const [sheet, setSheet] = useState(false);
  if (!me.user) return <a className="nx-btn ghost" href="#/profile"><span>Virtual hisobda sinash uchun kiring</span><span className="nx-btn-ic"><Ic name="arrow" size={17} /></span></a>;
  if (!v) return null;
  const mine = v.trades.find((t) => t.signal === g.id);
  if (mine) return (
    <div className="vt-mine"><VTag /><span>{mine.open ? `${money(mine.margin)} bilan ochiq` : `${money(mine.margin)} bilan ochilgan, yopildi`}</span><b className={tone(mine.pnl)}>{money(mine.pnl, true)}</b></div>
  );
  const why = blocked(g, v);
  if (why) return <p className="vt-why"><VTag /><span>{why}</span></p>;
  return (
    <>
      <button type="button" className="nx-btn ghost" onClick={() => { haptic(); setSheet(true); }}>
        <span>Virtual hisobda ochish</span><span className="nx-btn-ic"><Ic name="plus" size={18} /></span>
      </button>
      {sheet && <OpenSheet g={g} v={v} onClose={() => setSheet(false)} />}
    </>
  );
}

const PARTS: [number, string][] = [[0.1, '10%'], [0.25, '25%'], [0.5, '50%'], [1, 'Hammasi']];

function OpenSheet({ g, v, onClose }: { g: Sig; v: Virtual; onClose: () => void }) {
  const lev = levOf(g, v);
  const max = maxAmount(v.free, lev, v.feePct);
  const part = (p: number) => Math.max(v.minMargin, p === 1 ? max : Math.floor(v.free * p * 100) / 100);
  const [amount, setAmount] = useState(() => String(Math.min(max, part(0.1))));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const n = Number(amount) || 0;
  const bad = n < v.minMargin ? `Kamida ${money(v.minMargin)}` : n > max ? `Ko'pi bilan ${money(max)}` : '';
  const price = g.price ?? g.entry!;
  const send = async () => {
    setBusy(true); setErr('');
    const r = await accountApi<Virtual & { message?: string }>('virtual/open', { method: 'POST', body: JSON.stringify({ signal: g.id, amount: n }) });
    setBusy(false);
    if (!r.ok) { failed(); return setErr(r.body.message ?? "Internet aloqasini tekshiring va qayta urining."); }
    succeeded();
    put('virtual', r.body);
    onClose();
  };
  return (
    <Sheet title="Virtual hisobda ochish" onClose={onClose}>
      <p className="vt-pair"><b>{g.base}/USDT</b> <em className={g.side === 'LONG' ? 'pos' : 'neg'}>{g.side === 'LONG' ? 'Long' : 'Short'} {lev}x</em><VTag /></p>
      <label className="vt-amt">
        <span>Summa</span><Art3D kind={g.side === 'LONG' ? 'bull' : 'bear'} size={96} className="vt-beast" />
        <span className="vt-amt-in"><i>$</i><input inputMode="decimal" value={amount} aria-invalid={!!bad} onChange={(e) => { setErr(''); setAmount(e.target.value.replace(',', '.').replace(/[^\d.]/g, '')); }} /></span>
      </label>
      <div className="nx-seg" role="group" aria-label="Bo'sh mablag' ulushi">
        {PARTS.map(([p, l]) => <button key={p} type="button" className={n === part(p) ? 'on' : ''} aria-pressed={n === part(p)} onClick={() => { setErr(''); setAmount(String(part(p))); }}>{l}</button>)}
      </div>
      <dl className="vt-calc">
        <div><dt>Bo'sh virtual mablag'</dt><dd>{money(v.free)}</dd></div>
        <div><dt>Hozirgi narx</dt><dd>{fmtPx(price)}</dd></div>
        <div><dt>Pozitsiya hajmi</dt><dd>{money(n * lev)}</dd></div>
        <div><dt>Stop urilsa, taxminan</dt><dd className="neg">{money(-stopLoss(n, lev, price, g.stop!, v.feePct))}</dd></div>
      </dl>
      {(err || (bad && amount !== '')) && <p className="nx-err" role="alert"><Ic name="warning" size={14} /> <span>{err || bad}</span></p>}
      <button type="button" className="nx-btn" disabled={busy || !!bad} onClick={() => void send()}>
        <span>{busy ? 'Ochilmoqda…' : tr('Virtual savdoni ochish')}</span><span className="nx-btn-ic"><Ic name="arrow" size={18} /></span>
      </button>
      <p className="nx-note">Savdo hozirgi narxda ochiladi va signal qoidasi bo'yicha o'zi yopiladi. Binance'ga buyurtma yuborilmaydi. Haqiqiy futures savdosida mablag'ning hammasini yo'qotish mumkin.</p>
    </Sheet>
  );
}
