// Nusxa sozlamalari ustasi: strategiya → hajm → himoya → juftliklar → tekshirish. Saqlash avto-savdoni YOQMAYDI:
// yoqish alohida, tasdiq bilan (Profil oxiri). Qiymatlarni server qayta tekshiradi (copyset.py).
import { tr } from '../i18n';
import { Art3D } from './Art3D';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Ic } from '../components/Icons';
import { accountApi } from '../state/account';
import { useBalance, useStrategies, type StratId } from '../state/data';
import { confirmAction, failed, haptic, succeeded } from '../engine/tgui';
import { HoldBtn } from './HoldBtn';
import { MAX_PCT, STRAT, estimate, fromBot, payload, type Bot, type CopySet } from './copy';
import { money } from './Portfolio';

const OPEN = 'apex:copy-wizard';
export const COPY_SAVED = 'apex:copy-saved';
export const openCopyWizard = (only?: StratId) => window.dispatchEvent(new CustomEvent(OPEN, { detail: only }));
const STEPS = ['Strategiya', 'Savdo hajmi', 'Himoya', 'Juftliklar', 'Tekshirish'];

/** Ilovada bitta nusxa turadi, istalgan joydan openCopyWizard() bilan ochiladi. */
export function CopyWizardHost() {
  const [st, setSt] = useState<{ only?: StratId } | null>(null);
  useEffect(() => {
    const on = (e: Event) => setSt({ only: (e as CustomEvent<StratId | undefined>).detail });
    window.addEventListener(OPEN, on);
    return () => window.removeEventListener(OPEN, on);
  }, []);
  return st ? <Wizard only={st.only} onClose={() => setSt(null)} /> : null;
}

function Wizard({ only, onClose }: { only?: StratId; onClose: () => void }) {
  const bal = useBalance();
  const strat = useStrategies();
  const [bot, setBot] = useState<Bot | null | undefined>(undefined);
  const [live, setLive] = useState(true);
  const [c, setC] = useState<CopySet>(fromBot(undefined));
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);
  const dirty = useRef(false);
  const body = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let on = true;
    void accountApi<{ bot?: Bot | null; live?: boolean }>('autotrade').then((r) => {
      if (!on) return;
      const b = r.ok ? r.body.bot ?? null : null;
      setBot(b);
      setLive(r.body.live !== false);
      setC({ ...fromBot(b), ...(only ? { sources: [only] } : {}) });
    });
    return () => { on = false; };
  }, [only]);
  useEffect(() => { body.current?.scrollTo({ top: 0 }); }, [step]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') void close(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  const set = (p: Partial<CopySet>) => { dirty.current = true; setErr(''); setC((x) => ({ ...x, ...p })); };
  const close = async () => {
    if (dirty.current && !done && !(await confirmAction("Sozlamalar saqlanmadi. Chiqasizmi?"))) return;
    onClose();
  };
  const stopPct = strat?.auto.stopPct ?? null;
  const est = estimate(c, bal?.available, stopPct);
  const problem = step === 0 && !c.sources.length ? 'Kamida bitta strategiyani tanlang'
    : step === 1 && !(c.fixedUsdt >= 5 && c.fixedUsdt <= 10000) ? "Summa 5 dan 10 000 USDT gacha bo'lsin"
    : step === 3 && c.symbolMode === 'only' && !c.symbols.length ? "Kamida bitta juftlik qo'shing" : '';
  const save = async () => {
    setBusy(true);
    const r = await accountApi<{ bot?: Bot | null; message?: string; error?: string }>('autotrade', { method: 'POST', body: JSON.stringify({ copy: payload(c) }) });
    setBusy(false);
    if (!r.ok) { failed(); return setErr(r.body.message ?? r.body.error ?? "Saqlab bo'lmadi. Internetni tekshirib, qayta urining."); }
    succeeded();
    dirty.current = false;
    setBot(r.body.bot ?? null);
    setDone(true);
    window.dispatchEvent(new Event(COPY_SAVED));
  };

  return createPortal(
    <div className="px-wiz" role="dialog" aria-modal="true" aria-label="Nusxa sozlamalari">
      <header className="px-wiz-h">
        <button type="button" className="nx-icon-btn" aria-label={step && !done ? 'Orqaga' : 'Yopish'} onClick={() => (step && !done ? setStep(step - 1) : void close())}><Ic name="back" size={18} /></button>
        <span className="px-wiz-p" role="progressbar" aria-valuemin={1} aria-valuemax={5} aria-valuenow={step + 1} aria-label={`${step + 1}-qadam, jami 5`}>{STEPS.map((s, i) => <i key={s} className={i <= step ? 'on' : ''} />)}</span>
        <button type="button" className="px-wiz-x" onClick={() => void close()}>Yopish</button>
      </header>

      <div className="px-wiz-b" ref={body} key={done ? 'done' : step}>
        {bot === undefined ? <div className="nx-card nx-skel-card" aria-busy="true" />
        : bot === null ? <Blank title="Avval Binance hisobini ulang" text="Sozlamalar ulangan hisobga bog'lanadi. Hisobni Asosiy sahifada ulaysiz." />
        : done ? <Done live={live} active={bot.active} />
        : <>
          <div className="px-wiz-t"><h2>{['Qaysi signallar nusxalansin?', "Har savdoga qancha ajratasiz?", "Zararni qayerda to'xtatamiz?", 'Qaysi juftliklarda?', "Hammasi to'g'rimi?"][step]}</h2>{step > 0 && <Art3D kind={(['stack', 'shield', 'coin', 'gears'] as const)[step - 1]} size={92} />}</div>
          {step === 0 && <Sources c={c} set={set} />}
          {step === 1 && <Size c={c} set={set} max={bot.maxLeverage ?? 20} free={bal?.available ?? 0} />}
          {step === 2 && <Guard c={c} set={set} />}
          {step === 3 && <Pairs c={c} set={set} />}
          {step === 4 && <Review c={c} go={setStep} live={live} />}
          {step > 0 && step !== 3 && est && <Estimate e={est} stop={stopPct} n={c.maxPositions} />}
        </>}
      </div>

      <footer className="px-wiz-f">
        {(err || problem) && <p className="nx-err"><Ic name="warning" size={15} /> {err || problem}</p>}
        {done || bot === null ? <button type="button" className="nx-btn" onClick={() => { onClose(); if (done) location.hash = '#/profile'; else location.hash = '#/signals'; }}><span>{done ? 'Avto-savdo holatiga' : 'Asosiy sahifaga'}</span><span className="nx-btn-ic"><Ic name="arrow" size={16} /></span></button>
        : step < 4 ? <button type="button" className="nx-btn" disabled={!bot || !!problem} onClick={() => { haptic(); setStep(step + 1); }}><span>Davom etish</span><span className="nx-btn-ic"><Ic name="arrow" size={16} /></span></button>
        : <HoldBtn label="Saqlash uchun bosib turing" ask="Nusxa sozlamalari saqlansinmi?" busyLabel="Saqlanmoqda…" busy={busy} onDone={() => void save()} />}
      </footer>
    </div>, document.body);
}

type P = { c: CopySet; set: (p: Partial<CopySet>) => void };

function Sources({ c, set }: P) {
  return <div className="px-picks">{(Object.keys(STRAT) as StratId[]).map((id) => {
    const on = c.sources.includes(id);
    return (
      <button key={id} type="button" role="checkbox" aria-checked={on} className={`px-pick ${on ? 'on' : ''}`} onClick={() => { haptic(); set({ sources: on ? c.sources.filter((x) => x !== id) : [...c.sources, id] }); }}>
        <Art3D kind={STRAT[id].art} size={76} /><span><b>{STRAT[id].name}</b><small>{STRAT[id].line}</small></span><i className="px-tick">{on && <Ic name="check" size={14} />}</i>
      </button>);
  })}</div>;
}

function Size({ c, set, max, free }: P & { max: number; free: number }) {
  return (
    <>
      <Seg value={c.mode} items={[['pct', 'Balans foizi'], ['fixed', "Aniq summa"]]} on={(mode) => set({ mode })} label="Hajm turi" />
      {c.mode === 'pct'
        ? <Slider label="Har savdoga" value={c.sizePct} min={1} max={25} unit="%" on={(sizePct) => set({ sizePct })} hint={free ? `Bo'sh mablag'ingiz ${money(free)}` : undefined} />
        : <label className="px-amt"><span>Har savdoga</span><span className="px-amt-r"><input inputMode="decimal" value={c.fixedUsdt || ''} aria-label="Summa, USDT" onChange={(e) => set({ fixedUsdt: Number(e.target.value.replace(',', '.').replace(/[^\d.]/g, '')) || 0 })} /><em>USDT</em></span></label>}
      <Slider label="Yelka" value={c.leverage} min={1} max={max} unit="x" on={(leverage) => set({ leverage })} hint="Signal yelkasi pastroq bo'lsa, o'sha pastrog'i ishlatiladi" />
      <Row title="Marja turi" text={c.margin === 'ISOLATED' ? 'Zarar shu savdoga ajratilgan marja bilan cheklanadi.' : "Butun futures balansi garov bo'ladi: bitta yomon savdo hisobni bo'shatishi mumkin."} warn={c.margin === 'CROSSED'}>
        <Seg value={c.margin} items={[['ISOLATED', 'Isolated'], ['CROSSED', 'Cross']]} on={(margin) => set({ margin })} label="Marja turi" />
      </Row>
    </>);
}

function Guard({ c, set }: P) {
  return (
    <>
      <Slider label="Bir vaqtda ochiq savdolar" value={c.maxPositions} min={1} max={10} unit=" ta" on={(maxPositions) => set({ maxPositions })} />
      <Slider label="Kunlik zarar limiti" value={c.dailyLossPct} min={1} max={50} unit="%" on={(dailyLossPct) => set({ dailyLossPct })} hint="Shu chegaraga yetsa, kun oxirigacha (UTC) yangi savdo ochilmaydi. Ochiq savdolarning zarari ham hisobga kiradi, lekin ular yopilmaydi." />
      <Row title="Umumiy hajm limiti" text="Barcha pozitsiyalar hajmi hisobingizdan shuncha barobardan oshsa, yangi savdo ochilmaydi.">
        <Seg value={String(c.maxExposure)} items={[['0', "O'chiq"], ['3', '3x'], ['5', '5x'], ['10', '10x']]} on={(v) => set({ maxExposure: Number(v) })} label="Umumiy hajm limiti" />
      </Row>
      <Row title="Kech kirmaslik" text="Narx signal kirishidan shuncha uzoqlashgan bo'lsa, savdo ochilmaydi.">
        <Seg value={String(c.slipPct)} items={[['0', "O'chiq"], ['0.3', '0.3%'], ['0.5', '0.5%'], ['1', '1%']]} on={(v) => set({ slipPct: Number(v) })} label="Narx farqi" />
      </Row>
    </>);
}

function Pairs({ c, set }: P) {
  const [q, setQ] = useState('');
  const add = () => {
    const names = q.toUpperCase().split(/[\s,;]+/).map((x) => x.replace(/[^A-Z0-9]/g, '')).filter(Boolean).map((x) => (x.endsWith('USDT') ? x : `${x}USDT`));
    if (names.length) set({ symbols: [...new Set([...c.symbols, ...names])].slice(0, 40) });
    setQ('');
  };
  return (
    <>
      <Seg value={c.symbolMode} items={[['all', 'Hammasi'], ['only', 'Faqat'], ['except', 'Bundan boshqa']]} on={(symbolMode) => set({ symbolMode })} label="Juftliklar tartibi" />
      {c.symbolMode === 'all' ? <p className="px-quiet">Strategiya qaysi juftlikda signal bersa, o'sha nusxalanadi.</p> : (
        <>
          <form className="px-add" onSubmit={(e) => { e.preventDefault(); add(); }}><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="BTC, ETH, SOL" aria-label="Juftlik nomi" autoCapitalize="characters" autoComplete="off" /><button type="submit" disabled={!q.trim()}>Qo'shish</button></form>
          <div className="px-tags">{c.symbols.map((s) => <button key={s} type="button" aria-label={`${s} ni olib tashlash`} onClick={() => set({ symbols: c.symbols.filter((x) => x !== s) })}>{s.replace(/USDT$/, '')}<Ic name="plus" size={13} /></button>)}</div>
          <p className="px-quiet">{c.symbolMode === 'only' ? 'Faqat shu juftliklardagi signallar nusxalanadi.' : "Shu juftliklardagi signallar o'tkazib yuboriladi."}</p>
        </>)}
    </>);
}

function Review({ c, go, live }: { c: CopySet; go: (n: number) => void; live: boolean }) {
  const rows: [number, string, string][] = [
    [0, 'Strategiya', c.sources.map((s) => STRAT[s].name).join(', ')],
    [1, 'Har savdoga', `${c.mode === 'pct' ? tr(`balansning ${c.sizePct}%`) : `${c.fixedUsdt} USDT`}, ${c.leverage}x, ${c.margin === 'ISOLATED' ? 'Isolated' : 'Cross'}`],
    [2, 'Himoya', [tr(`${c.maxPositions} tagacha savdo`), tr(`kuniga −${c.dailyLossPct}%`), c.maxExposure ? tr(`umumiy hajm ${c.maxExposure}x`) : '', c.slipPct ? tr(`kech kirish ${c.slipPct}%`) : ''].filter(Boolean).join(', ')],
    [3, 'Juftliklar', c.symbolMode === 'all' ? 'Hammasi' : `${c.symbolMode === 'only' ? 'Faqat' : 'Bundan boshqa'}: ${c.symbols.map((s) => s.replace(/USDT$/, '')).join(', ')}`],
  ];
  return (
    <>
      <div className="px-rev">{rows.map(([n, l, v]) => <button key={l} type="button" onClick={() => go(n)}><span><small>{l}</small><b>{v}</b></span><Ic name="pencil" size={15} /></button>)}</div>
      <p className="px-warn"><Ic name="warning" size={15} /> Stop-loss bozor keskin harakatlansa aynan belgilangan narxda ishlashi kafolatlanmaydi, zarar hisobdagidan katta bo'lishi mumkin.</p>
      {!live && <p className="px-quiet">Hozir serverda real savdo o'chirilgan. Sozlamalar saqlanadi, lekin bot buyurtma yubormaydi.</p>}
    </>);
}

function Estimate({ e, stop, n }: { e: NonNullable<ReturnType<typeof estimate>>; stop: number | null; n: number }) {
  return (
    <div className={`px-est ${e.over ? 'over' : ''}`} aria-live="polite">
      <dl className="px-trio">
        <div><dt>Marja</dt><dd>{money(e.margin)}</dd></div><div><dt>Pozitsiya</dt><dd>{money(e.notional)}</dd></div><div><dt>Stop urilsa</dt><dd className="neg">{e.loss == null ? '—' : money(-e.loss)}</dd></div>
      </dl>
      <p>{e.over ? `Bitta savdoga bo'sh mablag'ning ${MAX_PCT}% idan ko'pi ajratilmaydi: bu summada savdo ochilmaydi.` : e.lossPct == null ? 'Stop masofasi har signalda har xil.' : `Bitta stop bo'sh mablag'ning ${e.lossPct}%i. ${n} ta savdo birga stopga tushsa ${e.allPct}%. Stop ${stop}% deb olingan, komissiyasiz.`}</p>
    </div>);
}

function Done({ live, active }: { live: boolean; active: boolean }) {
  return <div className="px-done"><Art3D kind="rocket" size={200} /><h2>Sozlamalar saqlandi</h2><p>{!live ? "Real savdo serverda o'chirilgan: bot hozir buyurtma yubormaydi. Yoqilganda shu sozlamalar qo'llanadi." : active ? 'Avto-savdo yoqilgan, keyingi signaldan boshlab shu sozlamalar ishlaydi.' : "Avto-savdo pauzada. Uni Profil sahifasining oxirida o'zingiz yoqasiz."}</p></div>;
}
const Blank = ({ title, text }: { title: string; text: string }) => <div className="px-done"><Art3D kind="plug" size={190} /><h2>{title}</h2><p>{text}</p></div>;

// ---------- boshqaruvlar
function Seg<T extends string>({ value, items, on, label }: { value: T; items: [T, string][]; on: (v: T) => void; label: string }) {
  return <div className="nx-seg px-seg" role="radiogroup" aria-label={label}>{items.map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={value === k} className={value === k ? 'on' : ''} onClick={() => { haptic(); on(k); }}>{l}</button>)}</div>;
}
export function Slider({ label, value, min, max, unit, on, hint }: { label: string; value: number; min: number; max: number; unit: string; on: (v: number) => void; hint?: string }) {
  return (
    <label className="px-sl" style={{ '--v': (value - min) / (max - min || 1) } as CSSProperties}>
      <span className="px-sl-h"><span>{label}</span><b>{`${value}${unit}`}</b></span>
      <input type="range" min={min} max={max} step={1} value={value} aria-valuetext={`${value}${unit}`} onChange={(e) => on(Number(e.target.value))} />
      {hint && <small>{hint}</small>}
    </label>);
}
const Row = ({ title, text, warn, children }: { title: string; text: string; warn?: boolean; children: ReactNode }) => <div className={`px-rowf ${warn ? 'warn' : ''}`}><span><b>{title}</b><small>{text}</small></span>{children}</div>;
