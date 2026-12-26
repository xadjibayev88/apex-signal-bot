// Nazorat: avto-savdo holati va kunlik limit, ochiq pozitsiyalar xavfi (likvidatsiya, TP/SL), nusxa jurnali, kalit va xabarlar.
// Buyurtma yuboradigan tugmalar faqat server ruxsat bergan bo'lsa (manual) chiqadi va har safar PIN so'raydi.
import { locale, lookup, tr } from '../i18n';
import { T } from '../i18n/T';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Ic } from '../components/Icons';
import { CoinLogo } from '../components/CoinLogo';
import { Art3D } from './Art3D';
import { confirmAction, failed, haptic, succeeded } from '../engine/tgui';
import { HoldBtn } from './HoldBtn';
import { accountApi, useAccount } from '../state/account';
import { ago, fmtPx, load, sign, useControl } from '../state/data';
import { money } from './Portfolio';
import { COPY_SAVED, openCopyWizard } from './CopyWizard';
import { ConnectCard, FuturesSteps, KeySheet } from './Futures';
import { BnMark } from './BnMark';
import { GuideLink } from './BinanceGuide';
import { openBinance } from '../engine/binance';
import { act, atPrice, coin, left, levelError, newRid, track, type Control, type Ev, type EvKind, type KeyInfo, type Pos } from './control';

const tone = (v: number) => (v > 0.004 ? 'pos' : v < -0.004 ? 'neg' : '');
const reload = () => Promise.all([load('control'), load('balance')]);

export function ControlView() {
  const { me } = useAccount();
  const d = useControl();
  if (!me.user) return <section className="nx-card ct-blank"><Art3D kind="shield" size={136} /><b>Hisobingizga kiring</b><p>Pozitsiyalar, limitlar va nusxa jurnali faqat sizga ko'rinadi.</p><button type="button" className="nx-btn" onClick={() => (location.hash = '#/profile')}><span>Kirish</span><span className="nx-btn-ic"><Ic name="arrow" size={16} /></span></button></section>;
  if (!d) return <div className="nx-card nx-skel-card" aria-busy="true" />;
  return (
    <div className="ct">
      <Shield d={d} />
      {!d.connected && <ConnectCard />}
      {d.connected && d.account && <Positions d={d} />}
      <Journal first={d.journal} />
      {d.connected && <KeyHealth />}
      <Notify d={d} />
      <p className="nx-note ns-note">Futures savdosi yuqori xavfli. Stop bozor keskin harakatlansa belgilangan narxda ishlashi kafolatlanmaydi.</p>
    </div>
  );
}

/** Kunlik zarar limiti yoyi, holat va favqulodda to'xtatish. */
function Shield({ d }: { d: Control }) {
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const b = d.bot, a = d.account, r = a?.risk;
  const lim = r?.limitPct ?? null, lost = r?.lossPct ?? null;
  const used = lim && lost != null ? Math.min(1, lost / lim) : 0;
  const state = !b ? "Avto-savdo sozlanmagan" : !b.active ? 'Pauzada' : d.live ? 'Ishlayapti' : 'Yoqilgan, kutmoqda';
  const text = !b ? 'Binance ulangach, bot sozlamalari shu yerda ko\'rinadi.'
    : !b.active ? 'Yangi signal kelsa ham pozitsiya ochilmaydi.'
    : d.live ? "Yangi signallar sozlamalaringiz bo'yicha nusxalanadi."
    : "Serverda real savdo o'chirilgan, bot buyurtma yubormaydi.";
  const halt = async () => {
    if (d.manual && a?.positions.length) return setSheet(true);
    if (!(await confirmAction("Avto-savdo darhol to'xtatilsinmi? Yangi pozitsiyalar ochilmaydi. Ochiq pozitsiyalar yopilmaydi: ularni Binance ilovasida yopasiz."))) return;
    setBusy(true);
    const res = await act('stop', {}, newRid());
    setBusy(false);
    setMsg(res.ok ? "Avto-savdo to'xtatildi" : res.body.message ?? "To'xtatib bo'lmadi, qayta urining");
    if (res.ok) succeeded(); else failed();
    window.dispatchEvent(new Event(COPY_SAVED));
    await reload();
  };
  return (
    <section className={`px-acct ct-shield ${used >= .75 ? 'hot' : ''}`} aria-label="Nusxa holati">
      <div className="ct-gauge" style={{ '--u': used } as CSSProperties}>
        <svg viewBox="0 0 200 112" role="img" aria-label={lost == null || lim == null ? "Kunlik zarar ma'lum emas" : `Bugungi zarar ${lost}%, limit ${lim}%`}>
          <defs><linearGradient id="ct-g" x1="0" x2="1"><stop offset="0" stopColor="#1FD0B0" /><stop offset=".5" stopColor="#6E8BFF" /><stop offset="1" stopColor="#FF6E92" /></linearGradient></defs>
          <path className="tr" d="M14 100 A86 86 0 0 1 186 100" pathLength={100} /><path className="on" d="M14 100 A86 86 0 0 1 186 100" pathLength={100} />
          {lost != null && lim != null && <g className="kn"><circle cx="14" cy="100" r="11" /><circle className="g" cx="11" cy="96" r="3.4" /></g>}
        </svg>
        <Art3D kind="shield" size={58} />
        <span><b>{lost == null ? '—' : `${lost > 0 ? '−' : ''}${lost.toFixed(lost < 10 ? 1 : 0)}%`}</b><small>{lim == null ? 'bugungi zarar' : `bugungi zarar, limit ${lim}%`}</small></span>
      </div>
      <div className="ct-state"><i className={b?.active && d.live ? 'on' : b?.active ? 'wait' : ''} /><b>{state}</b><p>{text}</p></div>
      {d.error && <p className="nx-err"><Ic name="warning" size={15} /> {d.error}</p>}
      {a && r && (
        <dl className="px-trio ct-trio">
          <div><dt>Bugun, sof</dt><dd className={tone(a.dayNet ?? 0)}>{a.dayNet == null ? '—' : money(a.dayNet, true)}</dd></div>
          <div><dt>Band marja</dt><dd>{r.marginPct}%</dd></div>
          <div><dt>Haqiqiy yelka</dt><dd>{r.lev.toFixed(1)}x</dd></div>
        </dl>
      )}
      {b && (
        <div className="ct-acts">
          <button type="button" className="nx-btn ghost" onClick={() => openCopyWizard()}><span>Limitlar</span><span className="nx-btn-ic"><Ic name="gear" size={16} /></span></button>
          <button type="button" className="nx-btn danger" disabled={busy || (!b.active && !(d.manual && a?.positions.length))} onClick={() => void halt()}><span>{busy ? "To'xtatilmoqda…" : b.active ? "To'xtatish" : d.manual && a?.positions.length ? 'Hammasini yopish' : "To'xtatilgan"}</span><span className="nx-btn-ic"><Ic name="shield" size={16} /></span></button>
        </div>
      )}
      {msg && <p className="ct-msg" role="status">{msg}</p>}
      {sheet && a && <ActSheet mode="all" list={a.positions} onClose={() => setSheet(false)} />}
    </section>
  );
}

function Positions({ d }: { d: Control }) {
  const a = d.account!;
  const [open, setOpen] = useState<string | null>(null);
  const [sheet, setSheet] = useState<{ mode: 'close' | 'tpsl'; p: Pos } | null>(null);
  return (
    <section className="nx-card ct-pos" aria-label="Ochiq pozitsiyalar">
      <header className="px-sec-h"><b>Pozitsiyalar xavfi</b><span className={tone(a.upnl)}>{a.positions.length ? money(a.upnl, true) : ''}</span></header>
      {!a.positions.length && <p className="px-quiet">Ochiq pozitsiya yo'q. Ochilsa, likvidatsiya narxi, stop va Take Profit shu yerda ko'rinadi.</p>}
      {a.risk.noStop.length > 0 && <p className="px-warn"><Ic name="warning" size={15} /> {`${a.risk.noStop.map(coin).join(', ')}: stop qo'yilmagan. Narx teskari ketsa, zarar likvidatsiyagacha o'sadi.`}</p>}
      <ul className="ct-list">
        {a.positions.map((p) => {
          const id = p.symbol + p.side, on = open === id;
          return (
            <li key={id} className={p.near ? 'near' : ''}>
              <button type="button" className="ct-row" aria-expanded={on} onClick={() => { haptic(); setOpen(on ? null : id); }}>
                <CoinLogo sym={coin(p.symbol)} src={`./api/coin-icon/${encodeURIComponent(coin(p.symbol).toLowerCase())}`} className="nx-coin" />
                <span className="ct-row-t"><b>{coin(p.symbol)}</b><small><em className={p.side === 'LONG' ? 'pos' : 'neg'}>{p.side === 'LONG' ? 'Long' : 'Short'} {p.lev}x</em>{p.cross ? 'Cross' : 'Isolated'}</small></span>
                <span className="ct-row-v"><b className={tone(p.pnl)}>{money(p.pnl, true)}</b><small className={tone(p.roe ?? 0)}>{p.roe == null ? '' : `${sign(p.roe)}%`}</small></span>
              </button>
              <Track p={p} />
              {p.near && <p className="px-warn"><Ic name="warning" size={15} /> {`Likvidatsiyagacha ${p.liqPct}% qoldi.`}</p>}
              {on && <Detail p={p} manual={d.manual} onAct={(mode) => setSheet({ mode, p })} />}
            </li>
          );
        })}
      </ul>
      {sheet && <ActSheet mode={sheet.mode} list={[sheet.p]} onClose={() => setSheet(null)} />}
    </section>
  );
}

const NAMES = { liq: 'Likvidatsiya', stop: 'Stop', entry: 'Kirish', tp: 'TP', mark: 'Hozir' } as const;
/** Likvidatsiya → stop → kirish → TP yo'li; nuqta — hozirgi narx. Long va short uchun bir xil: chap tomon — xavf. */
function Track({ p }: { p: Pos }) {
  const ts = track(p), x = (k: string) => ts.find((t) => t.k === k)?.x;
  const e = x('entry') ?? .5, m = x('mark') ?? .5;
  return (
    <div className="ct-track" role="img" aria-label={ts.map((t) => `${t.k === 'entry' ? lookup('Kirish|narx') : tr(NAMES[t.k])} ${fmtPx(t.v)}`).join(', ')}>
      <span className="ct-bar"><i className={m >= e ? 'up' : 'dn'} style={{ left: `${Math.min(e, m) * 100}%`, width: `${Math.abs(m - e) * 100}%` }} />{ts.filter((t) => t.k !== 'mark').map((t) => <s key={t.k} className={t.k} style={{ left: `${t.x * 100}%` }} />)}<b style={{ left: `${m * 100}%` }} /></span>
      <span className="ct-ends"><span>{p.liq ? `Likv. ${fmtPx(p.liq)}` : 'Likvidatsiya narxi yo\'q'}</span><b>{fmtPx(p.mark)}</b><span>{p.takes.length ? `TP ${fmtPx(p.takes[p.takes.length - 1])}` : ''}</span></span>
    </div>
  );
}

function Detail({ p, manual, onAct }: { p: Pos; manual: boolean; onAct: (m: 'close' | 'tpsl') => void }) {
  const rows: [string, ReactNode, string?][] = [
    ['Kirish narxi', fmtPx(p.entry)], ['Hajm', money(p.size)], ['Marja', money(p.margin)],
    ['Likvidatsiyagacha', p.liqPct == null ? '—' : `${p.liqPct}%`, p.near ? 'neg' : ''],
    ['Stop', !p.known ? "O'qilmadi" : p.stop == null ? "Yo'q" : fmtPx(p.stop), p.known && p.stop == null ? 'neg' : ''],
    ['Stop urilsa', p.stop == null ? '—' : money(atPrice(p, p.stop), true), p.stop == null ? '' : tone(atPrice(p, p.stop))],
    ['Take Profit', p.takes.length ? p.takes.map(fmtPx).join(' · ') : p.known ? "Yo'q" : "O'qilmadi"],
    ['Funding', p.funding == null ? '—' : <>{`${sign(p.funding, 4)}%`}{p.nextFunding ? `, ${left(p.nextFunding)}dan keyin` : ''}</>], // ikki bo'lak: har biri alohida tarjima qilinadi
  ];
  return (
    <div className="ct-more">
      <dl className="px-dl">{rows.map(([l, v, c]) => <div key={l}><dt>{l}</dt><dd className={c}>{v}</dd></div>)}</dl>
      {p.funding != null && Math.abs(p.funding) > 0 && <p className="px-quiet">{(p.funding > 0) === (p.side === 'LONG') ? `Funding vaqtida siz to'laysiz: taxminan ${money(Math.abs(p.size * p.funding / 100))}.` : `Funding vaqtida siz olasiz: taxminan ${money(Math.abs(p.size * p.funding / 100))}.`}</p>}
      {manual && !p.hedge ? (
        <div className="ct-acts"><button type="button" className="nx-btn ghost" onClick={() => onAct('tpsl')}><span>TP / SL</span><span className="nx-btn-ic"><Ic name="target" size={16} /></span></button><button type="button" className="nx-btn danger" onClick={() => onAct('close')}><span>Yopish</span><span className="nx-btn-ic"><Ic name="close" size={16} /></span></button></div>
      ) : <p className="px-quiet">Pozitsiyani yopish va TP/SL'ni o'zgartirish hozir faqat Binance ilovasida.</p>}
    </div>
  );
}

/** Tasdiq oynasi: nima bo'lishi yoziladi, PIN so'raladi, natija aytiladi. */
function ActSheet({ mode, list, onClose }: { mode: 'close' | 'tpsl' | 'all'; list: Pos[]; onClose: () => void }) {
  const p = list[0];
  const [pct, setPct] = useState(100);
  const [sl, setSl] = useState(''), [tp, setTp] = useState('');
  const [pin, setPin] = useState('');
  const pinLen = useAccount().me.pin?.len ?? 4;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(''), [done, setDone] = useState('');
  const num = (s: string) => (s.trim() ? Number(s.replace(',', '.').replace(/\s/g, '')) : null);
  const stop = num(sl), take = num(tp);
  const bad = mode === 'tpsl' ? levelError(p, stop, take) : '';
  const ready = pin.length === pinLen && !bad && (mode !== 'tpsl' || stop != null || take != null);
  const run = async () => {
    setBusy(true); setErr('');
    const r = mode === 'all' ? await act('stop', { close: true, pin }, newRid())
      : mode === 'close' ? await act('close', { symbol: p.symbol, pct, pin }, newRid())
      : await act('tpsl', { symbol: p.symbol, stop, take, pin }, newRid());
    setBusy(false); setPin('');
    if (r.ok) { succeeded(); setDone(mode === 'all' ? "Hamma pozitsiyalar yopildi, avto-savdo to'xtatildi" : `${coin(p.symbol)}: ${r.body.message ?? 'bajarildi'}`); }
    else { failed(); setErr(r.body.message ?? "Javob kelmadi. Binance'da holatni tekshiring, keyin qayta urining."); }
    window.dispatchEvent(new Event(COPY_SAVED));
    void reload();
  };
  const title = mode === 'all' ? 'Hammasini yopish' : mode === 'close' ? `${coin(p.symbol)} pozitsiyasini yopish` : `${coin(p.symbol)}: stop va TP`;
  return createPortal(
    <div className="modal-back nx-back" onClick={busy ? undefined : onClose}>
      <div className="sheet nx-sheet ct-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={title}>
        <span className="nx-grab" aria-hidden="true" />
        <Art3D kind={mode === 'close' ? 'coin' : 'shield'} size={84} className="sh-art" />
        <h3>{title}</h3>
        {done ? <p className="ct-ok"><Ic name="check" size={18} /> {done}</p> : <>
          {mode === 'all' && <p className="px-quiet">{`${list.length} ta pozitsiya bozor narxida yopiladi: ${list.map((q) => coin(q.symbol)).join(', ')}. Avto-savdo ham to'xtaydi.`}</p>}
          {mode === 'close' && <>
            <div className="nx-seg px-seg" role="radiogroup" aria-label="Ulush">{[25, 50, 75, 100].map((v) => <button key={v} type="button" role="radio" aria-checked={pct === v} className={pct === v ? 'on' : ''} onClick={() => setPct(v)}>{v}%</button>)}</div>
            <p className="px-quiet"><T s="Bozor narxida yopiladi. Hozirgi narxda natija taxminan {0}, komissiyasiz." v={[<b className={tone(p.pnl)}>{money(p.pnl * pct / 100, true)}</b>]} /></p></>}
          {mode === 'tpsl' && <>
            <Price id="ct-sl" label="Stop" ph={p.stop == null ? 'Narx' : fmtPx(p.stop)} v={sl} set={setSl} note={stop && !bad ? `Urilsa ${money(atPrice(p, stop), true)}` : ''} />
            <Price id="ct-tp" label="Take Profit" ph={p.takes.length ? fmtPx(p.takes[0]) : 'Narx'} v={tp} set={setTp} note={take && !bad ? `Yetsa ${money(atPrice(p, take), true)}` : ''} />
            <p className="px-quiet">{`Hozirgi narx ${fmtPx(p.mark)}. Bo'sh qoldirilgani o'zgarmaydi.`}{take != null && p.takes.length > 1 && <>{' '}<span>{`Oldingi ${p.takes.length} ta TP o'rniga bitta to'liq TP qo'yiladi.`}</span></>}</p></>}
          <label className="nx-input" htmlFor="ct-pin"><span className="ct-lb">Ilova PIN kodi</span><span className="nx-input-row"><input id="ct-pin" type="password" inputMode="numeric" maxLength={pinLen} autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} placeholder={`${pinLen} ta raqam`} /></span></label>
          {(err || bad) && <p className="nx-err"><Ic name="warning" size={15} /> {err || bad}</p>}
          {mode === 'tpsl'
            ? <button type="button" className="nx-btn" disabled={busy || !ready} onClick={() => void run()}><span>{busy ? 'Yuborilmoqda…' : 'Saqlash'}</span><span className="nx-btn-ic"><Ic name="check" size={16} /></span></button>
            : <HoldBtn danger label={mode === 'all' ? 'Bosib turing: hammasini yopish' : `Bosib turing: ${pct}% yopish`} ask="Pozitsiya hozir bozor narxida yopilsinmi?" busyLabel="Yuborilmoqda…" busy={busy} disabled={!ready} onDone={() => void run()} />}
        </>}
        <button type="button" className="nx-text-btn" disabled={busy} onClick={onClose}>{done ? 'Yopish' : 'Bekor qilish'}</button>
      </div>
    </div>, document.body);
}
const Price = ({ id, label, ph, v, set, note }: { id: string; label: string; ph: string; v: string; set: (s: string) => void; note: string }) => (
  <label className="nx-input" htmlFor={id}><span className="ct-lb">{label}{note && <em>{note}</em>}</span><span className="nx-input-row"><input id={id} inputMode="decimal" autoComplete="off" value={v} placeholder={ph} onChange={(e) => set(e.target.value)} /></span></label>);

const EV: Record<EvKind, [Parameters<typeof Ic>[0]['name'], string]> = {
  open: ['play', 'pos'], skip: ['clock', ''], close: ['check', ''], tp: ['target', 'pos'], error: ['warning', 'neg'], pause: ['clock', ''], resume: ['play', 'pos'], stop: ['shield', 'neg'], order: ['user', ''],
};
type Filter = 'all' | 'trade' | 'skip' | 'error';
const PASS: Record<Filter, (k: EvKind) => boolean> = { all: () => true, trade: (k) => ['open', 'close', 'tp', 'order'].includes(k), skip: (k) => k === 'skip', error: (k) => k === 'error' || k === 'stop' };

/** Nusxa jurnali: bot har signal bilan nima qilgani va sababi. */
function Journal({ first }: { first: Ev[] }) {
  const [more, setMore] = useState<Ev[]>([]);
  const [end, setEnd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState<Filter>('all');
  const seen = new Set<number>();
  const all = [...first, ...more].filter((e) => !seen.has(e.id) && seen.add(e.id));
  const rows = all.filter((e) => PASS[f](e.kind));
  const next = async () => {
    setBusy(true);
    const r = await accountApi<{ rows?: Ev[] }>(`control/journal?before=${all[all.length - 1].id}`);
    setBusy(false);
    if (!r.ok) return;
    setMore((x) => [...x, ...(r.body.rows ?? [])]);
    if ((r.body.rows ?? []).length < 40) setEnd(true);
  };
  return (
    <section className="nx-card ct-jr" aria-label="Nusxa jurnali">
      <header className="px-sec-h"><b>Nusxa jurnali</b></header>
      {!all.length ? <p className="px-quiet">Hali yozuv yo'q. Bot har signalda nima qilgani, o'tkazib yuborgan bo'lsa sababi bilan shu yerga yoziladi.</p> : <>
        <div className="px-tabs" role="tablist" aria-label="Saralash">{([['all', 'Hammasi'], ['trade', 'Savdo'], ['skip', "O'tkazildi"], ['error', 'Xato']] as [Filter, string][]).map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={f === k} className={f === k ? 'on' : ''} onClick={() => setF(k)}>{l}</button>)}</div>
        <ol className="ct-ev">{rows.map((e) => (
          <li key={e.id}><span className={`ct-ev-i ${EV[e.kind]?.[1] ?? ''}`}><Ic name={EV[e.kind]?.[0] ?? 'info'} size={15} /></span><span><p>{e.symbol && <b>{coin(e.symbol)} </b>}{e.text}</p><small>{ago(e.at)}</small></span></li>
        ))}</ol>
        {!rows.length && <p className="px-quiet">Bu turda yozuv yo'q.</p>}
        {!end && all.length >= 40 && <button type="button" className="nx-text-btn" disabled={busy} onClick={() => void next()}>{busy ? 'Yuklanmoqda…' : "Oldingilarini ko'rsatish"}</button>}
      </>}
    </section>
  );
}

/** Binance kaliti sog'lig'i: ruxsatlar, IP cheklovi va muddat. Bosilganda tekshiriladi. */
function KeyHealth() {
  const [k, setK] = useState<KeyInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [sheet, setSheet] = useState(false);
  const away = useRef(false);
  const check = async () => {
    setBusy(true); setErr('');
    const r = await accountApi<KeyInfo & { message?: string }>(`keys/check${k ? '?fresh=1' : ''}`);
    setBusy(false);
    if (r.ok) setK(r.body); else setErr(r.body.message ?? "Tekshirib bo'lmadi, qayta urining");
  };
  const recheck = useRef(check);
  recheck.current = check;
  useEffect(() => { // Binance'dan qaytilganda o'zi qayta tekshiradi
    const back = () => { if (document.visibilityState === 'visible' && away.current) { away.current = false; void recheck.current(); } };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, []);
  const noFutures = !!k?.ok && !k.testnet && !k.futures;
  const items: [boolean, string, string][] = !k?.ok ? [] : [
    ...(k.testnet ? [] : [
      [!!k.futures, 'Futures ruxsati', k.futures ? 'Yoqilgan' : "O'chiq: avto-savdo ishlamaydi"],
      [!k.withdraw, 'Pul yechish', k.withdraw ? "Yoqilgan: xavfli. Binance'da darhol o'chiring." : "O'chiq, shunday bo'lishi kerak"],
      [!k.transfer, "Hisoblar orasida o'tkazma", k.transfer ? "Yoqilgan. Ilovaga kerak emas, o'chirib qo'ysangiz bo'ladi." : "O'chiq"],
      [!!k.ip, 'IP cheklovi', k.ip ? 'Bor' : "Yo'q: kalitni hech kimga bermang"],
    ] as [boolean, string, string][]),
    [!k.hedge, 'Pozitsiya rejimi', k.hedge ? "Hedge Mode: bot ishlamaydi, One-way Mode'ga o'tkazing" : 'One-way, mos'],
    ...(k.expires ? [[k.expires - Date.now() > 14 * 864e5, 'Savdo ruxsati muddati', new Date(k.expires).toLocaleDateString(locale())] as [boolean, string, string]] : []),
  ];
  return (
    <section className="nx-card ct-key" aria-label="Binance kaliti">
      <header className="px-sec-h ct-key-h"><BnMark size={30} /><b>Binance kaliti</b>{k && <small>{k.hint}</small>}</header>
      {k && !k.ok && <p className="nx-err"><Ic name="warning" size={15} /> {k.error}</p>}
      {items.length > 0 && <ul className="ct-chk">{items.map(([ok, l, v]) => <li key={l} className={ok ? 'ok' : 'bad'}><Ic name={ok ? 'check' : 'warning'} size={16} /><span><b>{l}</b><small>{v}</small></span></li>)}</ul>}
      {noFutures && (
        <div className="bn-fix">
          <b>Futures ruxsatini yoqish</b>
          <p>Bu ruxsatni faqat siz, Binance ilovasida yoqa olasiz. Kalit Futures hisobidan oldin yaratilgan bo'lsa, unda ruxsat yoqilmaydi: yangi kalit yarating.</p>
          <FuturesSteps />
          <GuideLink onDone={() => setSheet(true)} />
          <button type="button" className="nx-btn bn-btn" onClick={() => { away.current = true; openBinance(); }}><span>Binance'da yoqish</span><span className="nx-btn-ic"><Ic name="arrow" size={16} /></span></button>
          <button type="button" className="nx-btn ghost" onClick={() => setSheet(true)}><span>Yangi kalitni ulash</span><span className="nx-btn-ic"><Ic name="plus" size={16} /></span></button>
        </div>
      )}
      {sheet && <KeySheet onClose={() => { setSheet(false); void check(); }} />}
      {!k && <p className="px-quiet">Ruxsatlar, IP cheklovi, muddat va pozitsiya rejimini Binance'dan tekshiradi.</p>}
      {err && <p className="nx-err"><Ic name="warning" size={15} /> {err}</p>}
      <button type="button" className="nx-btn ghost" disabled={busy} onClick={() => void check()}><span>{busy ? 'Tekshirilmoqda…' : k ? 'Qayta tekshirish' : 'Kalitni tekshirish'}</span><span className="nx-btn-ic"><Ic name="refresh" size={16} /></span></button>
    </section>
  );
}

function Notify({ d }: { d: Control }) {
  const [v, setV] = useState(d.notify);
  const [err, setErr] = useState('');
  useEffect(() => setV(d.notify), [d.notify]);
  const flip = async (k: 'copy' | 'liq') => {
    haptic(); setErr('');
    const next = { ...v, [k]: !v[k] };
    setV(next);
    const r = await accountApi<{ notify?: Control['notify']; message?: string }>('control/notify', { method: 'POST', body: JSON.stringify({ [k]: next[k] }) });
    if (r.ok) void load('control'); else { setV(v); setErr(r.body.message ?? "Saqlab bo'lmadi"); }
  };
  const row = (k: 'copy' | 'liq', t: string, s: string) => (
    <div className="px-rowf"><span><b>{t}</b><small>{s}</small></span><button type="button" role="switch" aria-checked={d.telegram && v[k]} aria-label={t} disabled={!d.telegram} className={`px-sw ${d.telegram && v[k] ? 'on' : ''}`} onClick={() => void flip(k)}><i /></button></div>);
  return (
    <section className="nx-card ct-nt" aria-label="Telegram xabarlari">
      <header className="px-sec-h"><b>Telegram xabarlari</b></header>
      {!d.telegram && <p className="px-quiet">Xabarlar bot orqali keladi. Avval Profil sahifasida Telegram'ni ulang.</p>}
      {row('copy', 'Bot savdolari', 'Pozitsiya ochilsa, yopilsa, TP olinsa yoki xato chiqsa')}
      {row('liq', 'Likvidatsiya yaqinlashsa', "Pozitsiyalaringiz har 2 daqiqada tekshiriladi")}
      {err && <p className="nx-err"><Ic name="warning" size={15} /> {err}</p>}
    </section>
  );
}
