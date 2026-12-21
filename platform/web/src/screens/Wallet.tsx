// Balans (umumiy hisob): rozilik shartlari, balans (sekin "sizib chiqadigan" raqam), to'ldirish, yechib olish, tarix.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import './wallet-home.css';
import { RollNumber } from '../components/fx60/RollNumber';
import { NetPick, type PickItem } from '../components/fx60/NetPick';
import { LockMorph, useHidden } from '../components/fx60/LockMorph';
import { CoinLogo } from '../components/CoinLogo';
import { openBinance } from '../engine/binance';
import { createPortal } from 'react-dom';
import { Ic } from '../components/Icons';
import { postWithProgress, ReceiptDrop, receiptProblem, type ReceiptStage } from '../components/ReceiptDrop';
import { SendButton } from '../components/StripeFx';
import { accountApi, useAccount } from '../state/account';
import { ago, useStats } from '../state/data';
import { AuthScreen } from './Auth';
import { fileToDataUrl } from './Super';

type Tx = { id: number; kind: 'deposit' | 'withdraw' | 'pnl'; method: string; amount: number; status: string; note: string; created: number };
type W = { terms: boolean; balance: number; pendingDeposit: number; pendingWithdraw: number; premiumMin: number; minDeposit: number; premium: boolean; history: Tx[] };
// Egasi (2026-12-19): faqat kripto — USDT (TRC20 / BEP20) va Binance orqali.
type Method = 'usdt_trc20' | 'usdt_bep20';
const LABEL: Record<string, string> = { usdt_trc20: 'USDT · TRC20', usdt_bep20: 'USDT · BEP20', card: 'Karta', visa: 'Visa', visauzs: 'Visa' };
const NETS: PickItem<Method>[] = [
  { id: 'usdt_trc20', label: 'TRC20', sub: 'TRON tarmog\'i', logo: <CoinLogo sym="trx" /> },
  { id: 'usdt_bep20', label: 'BEP20', sub: 'BNB Smart Chain', logo: <CoinLogo sym="bnb" /> },
];

// Kirish animatsiyasi faqat birinchi ochilishda — bo'lim qayta ochilganda takrorlanmaydi (qaltirash shundan edi).
let introDone = false;

export function WalletPage() {
  const { me, refresh } = useAccount();
  const [hidden, setHidden] = useHidden('apex.hideBalance');
  const [intro, setIntro] = useState(() => !introDone);
  useEffect(() => {
    if (!intro) return;
    introDone = true;
    const t = window.setTimeout(() => setIntro(false), 1600);
    return () => clearTimeout(t);
  }, [intro]);
  const [w, setW] = useState<W | null>(null);
  const [sheet, setSheet] = useState<null | 'deposit' | 'withdraw'>(null);
  const [auth, setAuth] = useState(false);
  const [rise, setRise] = useState(false);
  const prev = useRef<number | null>(null);
  const load = async () => {
    const r = await accountApi<W>('wallet');
    if (!r.ok) return;
    if (prev.current !== null && r.body.balance > prev.current + 0.004) {
      setRise(true);
      setTimeout(() => setRise(false), 2600);
      void refresh();
    }
    prev.current = r.body.balance;
    setW(r.body);
  };
  useEffect(() => {
    if (!me.user) return;
    void load();
    const t = window.setInterval(() => document.visibilityState === 'visible' && void load(), 30_000);
    return () => clearInterval(t);
  }, [me.user]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!me.user) {
    return (
      <div className="page wl-page">
        <Hero />
        <Sim100 />
        <div className="panel sig-empty">
          <Ic name="lock" size={28} />
          <b>Balansdan foydalanish uchun kiring</b>
          <button type="button" className="btn btn-primary" onClick={() => setAuth(true)}>Kirish</button>
        </div>
        {auth && <AuthScreen initial="login" onDone={() => setAuth(false)} onSkip={() => setAuth(false)} />}
      </div>
    );
  }
  if (!w) return <div className="page wl-page"><Hero /><div className="panel sig-card sig-skel" /></div>;
  if (!w.terms) return <Terms onOk={load} />;

  const txName = (x: Tx) => (x.kind === 'deposit' ? "To'ldirish" : x.kind === 'withdraw' ? 'Yechib olish' : x.note || 'Savdo natijasi');
  const txSub = (x: Tx) => `${x.kind === 'deposit' ? LABEL[x.method as Method] ?? x.method : x.kind === 'withdraw' ? 'Hisobdan' : 'Avto-savdo'} · ${ago(x.created)}${x.status === 'review' ? ' · tekshirilmoqda' : x.status === 'rejected' ? ' · rad etildi' : ''}`;
  return (
    <div className={`page wl-page wl2${intro ? ' wl2-intro' : ''}`}>
      <section className={`wl2-hero ${rise ? 'rise' : ''}`}>
        <span className="f60-bubbles" aria-hidden="true">{Array.from({ length: 7 }, (_, k) => <i key={k} style={{ '--b': k } as CSSProperties} />)}</span>
        <span className="wl2-fx" aria-hidden="true"><i /><i /><i /><svg viewBox="0 0 400 120" preserveAspectRatio="none"><path d="M0 92 L30 84 L55 88 L80 70 L110 76 L140 58 L165 64 L195 44 L225 52 L250 36 L280 42 L310 26 L340 32 L370 16 L400 20" /><path className="fill" d="M0 92 L30 84 L55 88 L80 70 L110 76 L140 58 L165 64 L195 44 L225 52 L250 36 L280 42 L310 26 L340 32 L370 16 L400 20 V120 H0Z" /></svg></span>
        <button type="button" className="wl2-eye" onClick={() => setHidden(!hidden)} aria-label={hidden ? "Balansni ko'rsatish" : 'Balansni yashirish'}>
          <Ic name={hidden ? 'lock' : 'eye'} size={18} />
        </button>
        <small className="wl2-label">Umumiy balans</small>
        <LockMorph locked={hidden} onUnlock={() => setHidden(false)} label="Balans yashirilgan">
          <div className="wl2-big"><RollNumber value={w.balance} prefix="$" group=" " /></div>
        </LockMorph>
        <div className="wl2-acts">
          <button type="button" className="wl2-pill on ripple-host" onClick={() => setSheet('deposit')}><i className="rp3" aria-hidden="true" /><span className="wl2-pill-ic"><Ic name="arrow" size={14} /></span>To'ldirish</button>
          <button type="button" className="wl2-pill" onClick={() => setSheet('withdraw')} disabled={w.balance <= 0}>Yechish</button>
        </div>
        <div className="wl2-row">
          <div className="wl2-row-l">
            <small>Avto-savdo</small>
            <b>{w.balance > 0 ? 'Faol — signallar bo\'yicha savdo' : 'Balans to\'ldirilgach ishlaydi'}</b>
          </div>
          <div className="wl2-row-r">
            {(w.pendingDeposit > 0 || w.pendingWithdraw > 0) ? (
              <span className="wl2-chip"><Ic name="clock" size={14} /> {w.pendingDeposit > 0 ? `+$${w.pendingDeposit}` : `−$${w.pendingWithdraw}`}</span>
            ) : (
              <span className="wl2-badge on"><Ic name="bolt" size={18} /></span>
            )}
          </div>
        </div>
      </section>

      <Sim100 />

      <section className="wl2-sheet">
        <span className="wl2-grab" aria-hidden="true" />
        <div className="wl2-sheet-head">
          <Ic name="receipt" size={18} />
          <b>Tarix</b>
          <Ic name="clock" size={18} />
        </div>
        {w.history.length === 0 && <p className="wl2-empty">Hali harakat yo'q.</p>}
        {w.history.map((x, i) => (
          <div key={x.id} className="wl2-tx" style={{ '--k': Math.min(i, 8) } as CSSProperties}>
            <span className={`wl2-tx-ic k-${x.kind}`}><Ic name={x.kind === 'deposit' ? 'card' : x.kind === 'withdraw' ? 'arrow' : 'target'} size={18} /></span>
            <span className="wl2-tx-n"><b>{txName(x)}</b><small>{txSub(x)}</small></span>
            <b className={`wl2-tx-a ${x.status === 'rejected' ? 'off' : x.amount >= 0 ? 'pos' : ''}`}>{x.amount >= 0 ? '' : '−'}{Math.abs(x.amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $</b>
          </div>
        ))}
        <div className="wl2-how">
          <b>Qanday ishlaydi</b>
          <ol>
            <li>Balansni to'ldirasiz — admin to'lovni tasdiqlaydi (Telegram orqali).</li>
            <li>Balans umumiy hisobga qo'shiladi; avto-bot signallar bo'yicha savdo qiladi. Har bir yopilgan savdoning haqiqiy foydasi yoki zarari balansingizga ulushingizga qarab yoziladi.</li>
          </ol>
        </div>
      </section>
      {sheet === 'deposit' && <DepositSheet w={w} onClose={() => setSheet(null)} onDone={() => { setSheet(null); void load(); }} />}
      {sheet === 'withdraw' && <WithdrawSheet w={w} onClose={() => setSheet(null)} onDone={() => { setSheet(null); void load(); }} />}
    </div>
  );
}

const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const usd = (v: number) => '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** «Ilova ishga tushgandan beri $100 bilan boshlanganda» — haqiqiy yopilgan signallardan taxminiy hisob (egasi 2026-12-21). */
function Sim100() {
  const st = useStats();
  const sim = st?.sim;
  if (!sim || !sim.since || sim.n === 0) return null;
  const d = new Date(sim.since);
  const since = `${d.getDate()}-${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  const up = sim.value >= sim.start;
  return (
    <section className="panel wl-sim" aria-label="100 dollar bilan boshlanganda">
      <div className="wl-sim-h">
        <b>Agar {usd(sim.start).replace('.00', '')} bilan boshlaganingizda</b>
        <span className="wl-sim-tag">taxminiy hisob</span>
      </div>
      <div className="wl-sim-now">
        <small>Hozir bo'lardi</small>
        <b className={up ? 'pos' : 'neg'}>{usd(sim.value)}</b>
        <span className={`wl-sim-pct ${up ? 'pos' : 'neg'}`}>{up ? '+' : '-'}{Math.abs(sim.pct).toFixed(1)}%</span>
      </div>
      <div className="wl-sim-grid">
        <div><small>Boshlang'ich balans</small><b>{usd(sim.start)}</b></div>
        <div><small>Boshlangan sana</small><b>{since}</b></div>
        <div><small>Yopilgan signallar</small><b>{sim.n}</b></div>
        <div><small>Eng past nuqta</small><b>{usd(sim.low)}</b></div>
      </div>
      <p className="wl-sim-note">
        Ilovadagi barcha yopilgan signallarning haqiqiy natijasidan hisoblangan: har signalga o'sha paytdagi balansning {sim.sizePct}% i
        marja (Avto-savdo standart sozlamasi), natija keyingisiga qo'shilib boradi. Bu haqiqiy hisob emas: bir vaqtdagi pozitsiyalar
        va narx sirpanishi hisobga olinmagan. O'tgan natija kelajakni kafolatlamaydi. Futures savdosi yuqori xavfli, mablag'ning
        hammasini yo'qotish mumkin.
      </p>
    </section>
  );
}

function Hero() {
  return (
    <header className="sig-hero">
      <span className="sig-live"><i /> Umumiy hisob</span>
      <h1 className="sig-title">Balans</h1>
      <p className="muted">Balansni USDT bilan to'ldiring — avto-bot signallar bo'yicha savdo qiladi.</p>
    </header>
  );
}

const TERMS = [
  "Balans umumiy savdo hisobiga qo'shiladi va avto-bot uni ApexTrader signallari bo'yicha Binance futures'da (20x gacha yelka) savdo qiladi.",
  "Futures savdosi yuqori xavfli: balansning bir qismi yoki hammasi yo'qolishi mumkin. Hech qanday foyda kafolatlanmaydi; o'tgan natijalar kelajakni anglatmaydi.",
  "Balansingizga faqat haqiqiy yopilgan savdolarning sof natijasi (foyda yoki zarar) ulushingizga qarab yoziladi.",
  "ApexTrader litsenziyaga ega investitsiya kompaniyasi yoki bank emas; mablag'lar sug'urtalanmagan.",
  "Yechib olish so'rovi admin tomonidan qo'lda bajariladi (odatda 24 soat ichida). Ochiq savdolar yopilguncha kechikishi mumkin.",
  "Faqat yo'qotishga tayyor bo'lgan summa bilan to'ldiring. To'ldirish orqali shu shartlarga o'z ixtiyoringiz bilan rozilik bildirasiz.",
];

function Terms({ onOk }: { onOk: () => void }) {
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  return (
    <div className="page wl-page">
      <Hero />
      <section className="panel wl-terms">
        <h3><Ic name="shield" size={20} /> Boshlashdan oldin</h3>
        <p className="muted">Balans umumiy hisobda avto-bot orqali savdo qilinadi. Savdo yuqori xavfli — foyda kafolatlanmaydi.</p>
        <button type="button" className="wl-terms-link" onClick={() => setOpen(true)}>
          <Ic name="book" size={18} /> Foydalanish shartlari <Ic name="arrow" size={16} />
        </button>
        <label className={`authx-consent ${agree ? 'on' : ''}`}>
          <span><b>Shartlarni o'qidim va roziman</b></span>
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
        </label>
        <button type="button" className="btn btn-primary btn-lg" disabled={!agree || busy} onClick={async () => { setBusy(true); await accountApi('wallet/terms', { method: 'POST', body: '{}' }); onOk(); }}>
          Davom etish
        </button>
      </section>
      {open && createPortal(
        <div className="modal-back" onClick={() => setOpen(false)}>
          <div className="sheet wl-sheet" onClick={(e) => e.stopPropagation()}>
            <h3><Ic name="shield" size={20} /> Foydalanish shartlari</h3>
            <ol className="wl-terms-list">{TERMS.map((t) => <li key={t}>{t}</li>)}</ol>
            <button type="button" className="btn btn-primary btn-lg" onClick={() => { setAgree(true); setOpen(false); }}>O'qidim va roziman</button>
            <button type="button" className="btn btn-text" onClick={() => setOpen(false)}>Yopish</button>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

function DepositSheet({ w, onClose, onDone }: { w: W; onClose: () => void; onDone: () => void }) {
  const { me } = useAccount();
  const methods = (['usdt_trc20', 'usdt_bep20'] as Method[]).filter((m) => me.billing.providers.includes(m));
  const [m, setM] = useState<Method>(methods[0] ?? 'usdt_trc20');
  const [amount, setAmount] = useState(String(Math.max(50, w.minDeposit)));
  const [file, setFile] = useState<File | null>(null);
  const [stage, setStage] = useState<ReceiptStage>('idle');
  const [progress, setProgress] = useState(0);
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const usd = Math.max(0, Number(amount) || 0);
  const usdt = methods.length > 0;
  const addr = me.billing.usdt?.[m === 'usdt_trc20' ? 'trc20' : 'bep20'] ?? '';
  const pick = async (f: File) => {
    const p = receiptProblem(f);
    if (p) return (setStage('error'), setErr(p));
    setErr(null);
    setFile(f);
    setStage('preparing');
    setProgress(0.4);
    try {
      setDataUrl(await fileToDataUrl(f));
      setProgress(1);
      setStage('ready');
    } catch {
      setStage('error');
      setErr("Chekni o'qib bo'lmadi");
    }
  };
  const send = async () => {
    if (usd < w.minDeposit) return setErr(`Kamida $${w.minDeposit}`);
    if (!dataUrl) return setErr('Avval chekni yuklang');
    setStage('uploading');
    const r = await postWithProgress<{ id?: number; message?: string }>('wallet/deposit', { amount: usd, method: m, receipt: dataUrl }, setProgress);
    if (!r.ok) return (setStage('ready'), setErr(r.body.message ?? "Yuborib bo'lmadi"));
    setStage('done');
    setTimeout(onDone, 1100);
  };
  return createPortal(
    <div className="modal-back" onClick={onClose}>
      <div className="sheet card-pay wl-sheet" onClick={(e) => e.stopPropagation()}>
        <h3><CoinLogo sym="usdt" size={24} /> Balansni to'ldirish</h3>
        <label className="bn-field">
          <span>Summa (USD)</span>
          <span className="bn-row"><span className="wl-dollar">$</span><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} /></span>
        </label>
        <div className="wl-quick">{[50, 100, 300, 500].map((v) => <button key={v} type="button" className={usd === v ? 'on' : ''} onClick={() => setAmount(String(v))}>${v}</button>)}</div>
        {methods.length > 1 ? <NetPick items={NETS.filter((x) => methods.includes(x.id))} value={m} onChange={(x) => { setM(x); setCopied(false); }} /> : null}
        {!usdt && <p className="auth-error">Kripto to'lov hali sozlanmagan. Admin bilan bog'laning.</p>}
        {usdt ? (
          <button type="button" className={`usdt-addr ${copied ? 'ok' : ''}`} onClick={() => void navigator.clipboard?.writeText(addr).then(() => setCopied(true))}>
            <span className="usdt-net">{m === 'usdt_trc20' ? 'TRON · TRC20' : 'BNB CHAIN · BEP20'} · {usd} USDT</span>
            <code>{addr}</code>
            <small>{copied ? '✓ Nusxalandi' : 'Bosing — manzil nusxalanadi. Faqat shu tarmoq!'}</small>
          </button>
        ) : null}
        {usdt ? (
          <button type="button" className="bnc-btn ripple-host" onClick={() => { void navigator.clipboard?.writeText(addr).then(() => setCopied(true)).catch(() => undefined); openBinance(addr); }}>
            <i className="rp3" aria-hidden="true" /><span className="bnc-logo" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22"><path fill="currentColor" d="M12 2.5l2.9 2.9-5.4 5.4-2.9-2.9zM16.6 7.1l2.9 2.9-7.5 7.5-2.9-2.9zM7.4 7.1l2.9 2.9-2.9 2.9L4.5 10zM12 11.7l2.9 2.9-2.9 2.9-2.9-2.9zM19.5 12l-2.9 2.9-2.9-2.9 2.9-2.9zM12 16.5l2.9 2.9L12 22.3l-2.9-2.9z" /></svg></span>
            <span className="bnc-txt"><b>Binance orqali to'lash</b><small>Manzil nusxalanadi va Binance ilovasi ochiladi</small></span>
            <Ic name="arrow" size={18} />
          </button>
        ) : null}
        {usdt ? (
          <ol className="bnc-steps">
            <li>Binance'da <b>Hamyon → Chiqarish</b> (Withdraw) → <b>USDT</b> ni tanlang</li>
            <li>«Manzil» maydoniga bosib turing → <b>Qo'yish</b> (manzil allaqachon nusxalangan)</li>
            <li>Tarmoq: <b>{m === 'usdt_trc20' ? 'TRON (TRC20)' : 'BNB Smart Chain (BEP20)'}</b> · Summa: <b>{usd} USDT</b></li>
            <li>Yuborgach, shu yerga chek (skrinshot) yuklang</li>
          </ol>
        ) : null}
        <p className="muted wl-step">To'lov cheki yoki skrinshotini yuklang{usdt ? ' (TxID ko‘rinib tursin)' : ''}:</p>
        <ReceiptDrop stage={stage} file={file} progress={progress} error={err} onPick={(f) => void pick(f)} onOver={() => undefined} />
        {err && stage !== 'error' && <p className="auth-error">{err}</p>}
        <SendButton stage={stage === 'uploading' ? 'busy' : stage === 'done' ? 'done' : 'idle'} progress={progress} disabled={stage !== 'ready'} onClick={() => void send()} label="So'rov yuborish" busyLabel="Yuborilmoqda…" doneLabel="Yuborildi — admin tekshiradi" />
        <button type="button" className="btn btn-text" onClick={onClose}>Bekor qilish</button>
      </div>
    </div>,
    document.body,
  );
}

function WithdrawSheet({ w, onClose, onDone }: { w: W; onClose: () => void; onDone: () => void }) {
  const [net, setNet] = useState<Method>('usdt_trc20');
  const free = Math.max(0, w.balance - w.pendingWithdraw);
  const [amount, setAmount] = useState(free.toFixed(2));
  const [dest, setDest] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    const a = dest.trim();
    const ok = net === 'usdt_trc20' ? /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(a) : /^0x[0-9a-fA-F]{40}$/.test(a);
    if (!ok) { setBusy(false); return setErr(net === 'usdt_trc20' ? "TRC20 manzil T harfi bilan boshlanadi va 34 belgidan iborat" : "BEP20 manzil 0x bilan boshlanadi va 42 belgidan iborat"); }
    const r = await accountApi<{ message?: string }>('wallet/withdraw', { method: 'POST', body: JSON.stringify({ amount: Number(amount), dest: `${net === 'usdt_trc20' ? 'TRC20' : 'BEP20'}: ${a}` }) });
    setBusy(false);
    if (!r.ok) return setErr(r.body.message ?? "Yuborib bo'lmadi");
    onDone();
  };
  return createPortal(
    <div className="modal-back" onClick={onClose}>
      <div className="sheet wl-sheet" onClick={(e) => e.stopPropagation()}>
        <h3><CoinLogo sym="usdt" size={24} /> Yechib olish</h3>
        <p className="muted">Mavjud: <b>${free.toFixed(2)}</b>. Admin pulni o'tkazgach tasdiqlaydi.</p>
        <label className="bn-field"><span>Summa (USD)</span><span className="bn-row"><span className="wl-dollar">$</span><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} /></span></label>
        <NetPick items={NETS} value={net} onChange={(x) => { setNet(x); setErr(null); }} />
        <label className="bn-field"><span>USDT manzilingiz ({net === 'usdt_trc20' ? 'TRC20' : 'BEP20'})</span><span className="bn-row"><input value={dest} onChange={(e) => setDest(e.target.value)} placeholder={net === 'usdt_trc20' ? 'T…' : '0x…'} autoComplete="off" spellCheck={false} /></span></label>
        {err && <p className="auth-error">{err}</p>}
        <button type="button" className="btn btn-primary btn-lg" disabled={busy} onClick={() => void send()}>{busy ? 'Yuborilmoqda…' : "So'rov yuborish"}</button>
        <button type="button" className="btn btn-text" onClick={onClose}>Bekor qilish</button>
      </div>
    </div>,
    document.body,
  );
}
