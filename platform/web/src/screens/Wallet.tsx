// Balans (umumiy hisob): rozilik shartlari, balans (sekin "sizib chiqadigan" raqam), to'ldirish, yechib olish, tarix.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import './wallet-home.css';
import { createPortal } from 'react-dom';
import { Ic } from '../components/Icons';
import { postWithProgress, ReceiptDrop, receiptProblem, type ReceiptStage } from '../components/ReceiptDrop';
import { GlassPayCard, SendButton } from '../components/StripeFx';
import { accountApi, useAccount } from '../state/account';
import { ago } from '../state/data';
import { AuthScreen } from './Auth';
import { fileToDataUrl } from './Super';

type Tx = { id: number; kind: 'deposit' | 'withdraw' | 'pnl'; method: string; amount: number; status: string; note: string; created: number };
type W = { terms: boolean; balance: number; pendingDeposit: number; pendingWithdraw: number; premiumMin: number; minDeposit: number; premium: boolean; history: Tx[] };
type Method = 'card' | 'visa' | 'visauzs' | 'usdt_trc20' | 'usdt_bep20';
const LABEL: Record<Method, string> = { card: 'Karta (Uzcard/Humo)', visauzs: "Visa (so'm)", visa: 'Visa ($)', usdt_trc20: 'USDT · TRC20', usdt_bep20: 'USDT · BEP20' };

/** Balans raqami: eski qiymatdan yangisiga sekin, suyuqlikdek "sizib" chiqadi (2.4 s, ease-out). */
function FlowNumber({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const a = from.current;
    if (a === value) return;
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / 2400);
      const e = 1 - Math.pow(1 - k, 4);
      setShown(a + (value - a) * e);
      if (k < 1) raf = requestAnimationFrame(step);
      else from.current = value;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  const [i, f] = shown.toFixed(2).split('.');
  return (
    <span className="wl-num">
      <span className="wl-cur">$</span>
      {Number(i).toLocaleString('en-US').replace(/,/g, ' ')}
      <small>.{f}</small>
    </span>
  );
}

export function WalletPage() {
  const { me, refresh } = useAccount();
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
    <div className="page wl-page wl2">
      <section className={`wl2-hero ${rise ? 'rise' : ''}`}>
        <button type="button" className="wl2-stack" onClick={() => setSheet('deposit')} aria-label="To'ldirish"><i /><i /><i /></button>
        <small className="wl2-label">Umumiy balans</small>
        <div className="wl2-big"><FlowNumber value={w.balance} /></div>
        <div className="wl2-acts">
          <button type="button" className="wl2-pill on" onClick={() => setSheet('deposit')}><span className="wl2-pill-ic"><Ic name="arrow" size={14} /></span>To'ldirish</button>
          <button type="button" className="wl2-pill" onClick={() => setSheet('withdraw')} disabled={w.balance <= 0}>Yechish</button>
        </div>
        <div className="wl2-row">
          <div className="wl2-row-l">
            <small>{w.premium ? 'Premium' : 'Premiumgacha'}</small>
            <b>{w.premium ? 'Avto-savdo faol' : `$${Math.max(0, Math.ceil(w.premiumMin - w.balance)).toLocaleString('en-US')}`}</b>
          </div>
          <div className="wl2-row-r">
            {(w.pendingDeposit > 0 || w.pendingWithdraw > 0) ? (
              <span className="wl2-chip"><Ic name="clock" size={14} /> {w.pendingDeposit > 0 ? `+$${w.pendingDeposit}` : `−$${w.pendingWithdraw}`}</span>
            ) : (
              <span className={`wl2-badge ${w.premium ? 'on' : ''}`}><Ic name="crown" size={18} /></span>
            )}
          </div>
          {!w.premium && w.premiumMin > 0 && (
            <span className="wl2-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (w.balance / w.premiumMin) * 100)}%` }} /></span>
          )}
        </div>
      </section>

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
            <li>${w.premiumMin} va undan ko'p balansda Premium signallar avtomatik ochiladi.</li>
            <li>Balans umumiy hisobga qo'shiladi; avto-bot signallar bo'yicha savdo qiladi. Har bir yopilgan savdoning haqiqiy foydasi yoki zarari balansingizga ulushingizga qarab yoziladi.</li>
          </ol>
        </div>
      </section>
      {sheet === 'deposit' && <DepositSheet w={w} onClose={() => setSheet(null)} onDone={() => { setSheet(null); void load(); }} />}
      {sheet === 'withdraw' && <WithdrawSheet w={w} onClose={() => setSheet(null)} onDone={() => { setSheet(null); void load(); }} />}
    </div>
  );
}

function Hero() {
  return (
    <header className="sig-hero">
      <span className="sig-live"><i /> Umumiy hisob</span>
      <h1 className="sig-title">Balans</h1>
      <p className="muted">Premium sotib olmasdan: balansni to'ldiring — Premium signallar va avto-savdo o'zi ishlaydi.</p>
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
  const methods = (['usdt_trc20', 'usdt_bep20', 'card', 'visauzs', 'visa'] as Method[]).filter((m) => me.billing.providers.includes(m));
  const [m, setM] = useState<Method>(methods[0] ?? 'card');
  const [amount, setAmount] = useState(String(Math.max(50, w.minDeposit)));
  const [file, setFile] = useState<File | null>(null);
  const [stage, setStage] = useState<ReceiptStage>('idle');
  const [progress, setProgress] = useState(0);
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const usd = Math.max(0, Number(amount) || 0);
  const rate = me.billing.usdRate || 12800;
  const uzs = Math.round((usd * rate) / 1000) * 1000;
  const usdt = m === 'usdt_trc20' || m === 'usdt_bep20';
  const addr = usdt ? me.billing.usdt?.[m === 'usdt_trc20' ? 'trc20' : 'bep20'] ?? '' : '';
  const card = m === 'card' ? me.billing.card : m === 'visa' ? me.billing.visa : m === 'visauzs' ? me.billing.visauzs : null;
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
        <h3><Ic name="card" size={22} /> Balansni to'ldirish</h3>
        <label className="bn-field">
          <span>Summa (USD)</span>
          <span className="bn-row"><span className="wl-dollar">$</span><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} /></span>
        </label>
        <div className="wl-quick">{[50, 100, 300, 500].map((v) => <button key={v} type="button" className={usd === v ? 'on' : ''} onClick={() => setAmount(String(v))}>${v}</button>)}</div>
        <div className="wl-methods">{methods.map((x) => <button key={x} type="button" className={m === x ? 'on' : ''} onClick={() => { setM(x); setCopied(false); }}>{LABEL[x]}</button>)}</div>
        {usdt ? (
          <button type="button" className={`usdt-addr ${copied ? 'ok' : ''}`} onClick={() => void navigator.clipboard?.writeText(addr).then(() => setCopied(true))}>
            <span className="usdt-net">{m === 'usdt_trc20' ? 'TRON · TRC20' : 'BNB CHAIN · BEP20'} · {usd} USDT</span>
            <code>{addr}</code>
            <small>{copied ? '✓ Nusxalandi' : 'Bosing — manzil nusxalanadi. Faqat shu tarmoq!'}</small>
          </button>
        ) : card ? (
          <GlassPayCard number={card.number} owner={card.owner} bank={card.bank} kind={m === 'card' ? 'card' : 'visa'} amount={m === 'visa' ? `$${usd}` : `${uzs.toLocaleString('ru-RU')} so'm`} />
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
  const free = Math.max(0, w.balance - w.pendingWithdraw);
  const [amount, setAmount] = useState(free.toFixed(2));
  const [dest, setDest] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    const r = await accountApi<{ message?: string }>('wallet/withdraw', { method: 'POST', body: JSON.stringify({ amount: Number(amount), dest }) });
    setBusy(false);
    if (!r.ok) return setErr(r.body.message ?? "Yuborib bo'lmadi");
    onDone();
  };
  return createPortal(
    <div className="modal-back" onClick={onClose}>
      <div className="sheet wl-sheet" onClick={(e) => e.stopPropagation()}>
        <h3>Yechib olish</h3>
        <p className="muted">Mavjud: <b>${free.toFixed(2)}</b>. Admin pulni o'tkazgach tasdiqlaydi.</p>
        <label className="bn-field"><span>Summa (USD)</span><span className="bn-row"><span className="wl-dollar">$</span><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} /></span></label>
        <label className="bn-field"><span>Qayerga: karta raqami yoki USDT manzili (tarmog'i bilan)</span><span className="bn-row"><input value={dest} onChange={(e) => setDest(e.target.value)} placeholder="8600 ... yoki T... (TRC20)" /></span></label>
        {err && <p className="auth-error">{err}</p>}
        <button type="button" className="btn btn-primary btn-lg" disabled={busy} onClick={() => void send()}>{busy ? 'Yuborilmoqda…' : "So'rov yuborish"}</button>
        <button type="button" className="btn btn-text" onClick={onClose}>Bekor qilish</button>
      </div>
    </div>,
    document.body,
  );
}
