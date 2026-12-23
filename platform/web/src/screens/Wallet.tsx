// Balans — Aurora Obsidian (egasi 2026-12-22, noldan qayta qurildi): umumiy hisob balansi, to'ldirish va yechish,
// kutilayotgan so'rovlar, bugungi savdo natijasi, filtrli tarix, «$100 bilan boshlanganda» taxminiy hisobi va shartlar.
// API va pul mantiqi o'zgarmagan: wallet, wallet/terms, wallet/deposit (chek bilan), wallet/withdraw.
import { dateText, locale, tr } from '../i18n';
import { T } from '../i18n/T';
import { Art3D } from '../nx/Art3D';
import { Empty } from '../nx/Empty';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { CoinLogo } from '../components/CoinLogo';
import { Money } from '../components/ao/Money';
import { useHidden } from '../components/fx60/LockMorph';
import { Ic } from '../components/Icons';
import { postWithProgress, receiptProblem } from '../components/ReceiptDrop';
import { todayPnl } from '../components/Dashboard';
import { openBinance } from '../engine/binance';
import { BnMark } from '../nx/BnMark';
import { accountApi, useAccount } from '../state/account';
import { useStats } from '../state/data';
import { AuthScreen } from './Auth';
import { fileToDataUrl } from './Super';
import '../nx/wallet.css';

type Tx = { id: number; kind: 'deposit' | 'withdraw' | 'pnl'; method: string; amount: number; status: string; note: string; created: number };
type W = { live?: boolean; deposits?: boolean; terms: boolean; balance: number; pendingDeposit: number; pendingWithdraw: number; premiumMin: number; minDeposit: number; premium: boolean; history: Tx[] };
// Egasi (2026-12-19): faqat kripto — USDT (TRC20 / BEP20) va Binance orqali.
type Method = 'usdt_trc20' | 'usdt_bep20';
type TxFilter = 'all' | 'deposit' | 'withdraw' | 'pnl';
const NET: Record<Method, { short: string; long: string; sub: string; logo: string }> = {
  usdt_trc20: { short: 'TRC20', long: 'TRON (TRC20)', sub: "TRON tarmog'i", logo: 'trx' },
  usdt_bep20: { short: 'BEP20', long: 'BNB Smart Chain (BEP20)', sub: 'BNB Smart Chain', logo: 'bnb' },
};
const LABEL: Record<string, string> = { usdt_trc20: 'USDT · TRC20', usdt_bep20: 'USDT · BEP20', card: 'Karta', visa: 'Visa', visauzs: 'Visa' };
const REFRESH_MS = 30_000;
const DAY = 86_400_000;
const usd = (v: number) => '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signedUsd = (v: number) => `${v < 0 ? '−' : '+'}${usd(Math.abs(v))}`;

let introDone = false;

export function WalletPage() {
  const { me, refresh } = useAccount();
  const [hidden, setHidden] = useHidden('apex.hideBalance');
  const [first] = useState(() => { const f = !introDone; introDone = true; return f; });
  const [w, setW] = useState<W | null>(null);
  const [failed, setFailed] = useState(false);
  const [sheet, setSheet] = useState<null | 'deposit' | 'withdraw'>(null);
  const [auth, setAuth] = useState(false);
  const [rise, setRise] = useState(false);
  const prev = useRef<number | null>(null);
  const load = async () => {
    const r = await accountApi<W>('wallet');
    if (!r.ok || !r.body || typeof r.body.balance !== 'number') { setFailed(true); return; }
    setFailed(false);
    if (prev.current !== null && r.body.balance > prev.current + 0.004) {
      setRise(true);
      window.setTimeout(() => setRise(false), 2600);
      void refresh();
    }
    prev.current = r.body.balance;
    setW(r.body);
  };
  useEffect(() => {
    if (!me.user) return;
    void load();
    const t = window.setInterval(() => document.visibilityState === 'visible' && void load(), REFRESH_MS);
    return () => clearInterval(t);
  }, [me.user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!me.user) {
    return (
      <div className={`page nw ${first ? 'nw-first' : ''}`}>
        <Head />
        <section className="nx-aurora nx-lux nw-guest">
          <span className="nx-mono">Umumiy hisob · avto-savdo</span>
          <h2>Balansdan foydalanish uchun kiring</h2>
          <p>USDT bilan to'ldirasiz, bot ApexTrader signallari bo'yicha savdo qiladi. Futures savdosi yuqori xavfli.</p>
          <button type="button" className="nx-btn" onClick={() => setAuth(true)}>
            <span>Kirish</span><span className="nx-btn-ic"><Ic name="arrow" size={18} /></span>
          </button>
        </section>
        <Sim100 />
        {auth && <AuthScreen initial="login" onDone={() => setAuth(false)} onSkip={() => setAuth(false)} />}
      </div>
    );
  }
  if (!w) {
    return (
      <div className="page nw">
        <Head />
        {failed ? (
          <div className="nx-card nw-empty">
            <Ic name="warning" size={24} /><b>Balansni yuklab bo'lmadi</b><small>Internet aloqasini tekshiring.</small>
            <button type="button" className="nx-link" onClick={() => void load()}><Ic name="refresh" size={14} /> Qayta urinish</button>
          </div>
        ) : <div className="nx-card nx-skel-card" aria-busy="true" />}
      </div>
    );
  }
  if (!w.terms) return <Terms onOk={load} />;

  const day = todayPnl(w.history);
  const off = w.live === false; // serverda real savdo o'chiq — «faol» deb ko'rsatilmaydi
  const own = me.mode === 'live';       // egasining o'z Binance hisobida real savdo ochiq
  const active = w.balance > 0 && !off;
  return (
    <div className={`page nw ${first ? 'nw-first' : ''}`}>
      <Head hidden={hidden} onHide={() => setHidden(!hidden)} />

      <section className={`nx-aurora nx-lux nw-hero ${rise ? 'rise' : ''}`} aria-label="Umumiy balans">
        <Art3D kind="coin" size={112} light className="nx-hero-art low" />
        <div className="nw-hero-top">
          <span className="nx-mono">Umumiy balans · USDT</span>
          <span className={`nx-state ${active || own ? 'on' : ''}`}><i />{own ? 'Real savdo yoniq' : off ? "Real savdo o'chiq" : active ? 'Avto-savdo faol' : 'Kutilmoqda'}</span>
        </div>
        <div className="nx-big nw-bal">
          {hidden ? (
            <button type="button" className="nw-hidden" onClick={() => setHidden(false)} aria-label="Balansni ko'rsatish">$ ••••••<Ic name="eye" size={18} /></button>
          ) : <Money value={w.balance} />}
        </div>
        <div className="nw-chips">
          {day !== null && <span className={`nx-pill ${day > 0 ? 'pos' : day < 0 ? 'neg' : ''}`}>{`Bugun ${day === 0 ? '$0.00' : signedUsd(day)}`}</span>}
          {w.pendingDeposit > 0 && <span className="nx-pill"><Ic name="clock" size={12} />&nbsp;{`+${usd(w.pendingDeposit)} tekshirilmoqda`}</span>}
          {w.pendingWithdraw > 0 && <span className="nx-pill"><Ic name="clock" size={12} />&nbsp;{`−${usd(w.pendingWithdraw)} so'rovda`}</span>}
        </div>
        {own && <p className="nw-hint">Real savdo Binance Futures balansingizdan ochiladi. Bu yerdagi balans alohida hisob.</p>}
        {off && !own && <p className="nw-hint">Hozir serverda real savdo o'chirilgan: umumiy hisobda yangi savdolar ochilmayapti.</p>}
        {!off && !active && <p className="nw-hint">Balans to'ldirilib, admin tasdiqlagach avto-savdo shu hisob bilan ishlaydi.</p>}
        {w.deposits === false && <p className="nw-hint">To'ldirish vaqtincha to'xtatilgan. Yechib olish ishlaydi.</p>}
        <div className="nw-acts">
          <button type="button" className="nx-btn" onClick={() => setSheet('deposit')} disabled={w.deposits === false}>
            <span>To'ldirish</span><span className="nx-btn-ic"><Ic name="plus" size={18} /></span>
          </button>
          <button type="button" className="nx-btn ghost" onClick={() => setSheet('withdraw')} disabled={w.balance <= 0}>
            <span>Yechish</span><span className="nx-btn-ic"><Ic name="arrow" size={18} /></span>
          </button>
        </div>
      </section>

      <History rows={w.history} onTop={() => w.deposits !== false && setSheet('deposit')} />
      <Sim100 />
      <How />

      {sheet === 'deposit' && <DepositSheet w={w} onClose={() => setSheet(null)} onDone={() => { setSheet(null); void load(); }} />}
      {sheet === 'withdraw' && <WithdrawSheet w={w} onClose={() => setSheet(null)} onDone={() => { setSheet(null); void load(); }} />}
    </div>
  );
}

function Head({ hidden, onHide }: { hidden?: boolean; onHide?: () => void }) {
  return (
    <header className="nw-top">
      <span className="nw-top-t">
        <span className="nx-mono">Umumiy hisob · avto-savdo</span>
        <b>Balans</b>
      </span>
      {onHide && (
        <button type="button" className="nx-icon-btn" onClick={onHide} aria-label={hidden ? "Balansni ko'rsatish" : 'Balansni yashirish'}>
          <Ic name={hidden ? 'lock' : 'eye'} size={18} />
        </button>
      )}
    </header>
  );
}

const TX_FILTERS: [TxFilter, string][] = [['all', 'Hammasi'], ['deposit', "To'ldirish"], ['withdraw', 'Yechish'], ['pnl', 'Savdo']];

function dayLabel(t: number): string {
  const d = new Date(t);
  const start = new Date(); start.setHours(0, 0, 0, 0);
  if (t >= start.getTime()) return 'Bugun';
  if (t >= start.getTime() - DAY) return 'Kecha';
  return dateText(d, d.getFullYear() !== new Date().getFullYear());
}
const timeOf = (t: number) => new Date(t).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });

function History({ rows, onTop }: { rows: Tx[]; onTop: () => void }) {
  const [f, setF] = useState<TxFilter>('all');
  const groups = useMemo(() => {
    const out: { label: string; items: Tx[] }[] = [];
    for (const x of rows.filter((r) => f === 'all' || r.kind === f)) {
      const l = dayLabel(x.created);
      const g = out[out.length - 1];
      if (g && g.label === l) g.items.push(x); else out.push({ label: l, items: [x] });
    }
    return out;
  }, [rows, f]);
  const name = (x: Tx) => (x.kind === 'deposit' ? "To'ldirish" : x.kind === 'withdraw' ? 'Yechib olish' : x.note || 'Savdo natijasi');
  const sub = (x: Tx) => `${tr(x.kind === 'deposit' ? LABEL[x.method] ?? x.method : x.kind === 'withdraw' ? 'Hisobdan' : 'Avto-savdo')} · ${timeOf(x.created)}`;
  return (
    <section className="nx-card nw-hist" id="nw-history" aria-label="Tarix">
      <header className="nx-card-h"><b>Tarix</b>{rows.length > 0 && <span className="nx-mono">{`oxirgi ${rows.length} ta`}</span>}</header>
      {rows.length > 0 && <div className="nx-seg nw-seg" role="tablist" aria-label="Tarix filtri">
        {TX_FILTERS.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={f === k} className={f === k ? 'on' : ''} onClick={() => setF(k)}>{l}</button>)}
      </div>}
      {!rows.length && <Empty art="stack" title="Hali harakat yo'q" note="To'ldirish, yechish va savdo natijalari shu yerda sana bo'yicha ko'rinadi." action="Balansni to'ldirish" onAction={onTop} />}
      {rows.length > 0 && groups.length === 0 && <p className="nx-empty nw-hist-empty">Bu turdagi harakat yo'q.</p>}
      {groups.map((g) => (
        <div key={g.label} className="nw-day">
          <span className="nx-mono nw-day-l">{g.label}</span>
          {g.items.map((x, i) => (
            <div key={x.id} className={`nw-tx k-${x.kind} s-${x.status}`} style={{ '--k': Math.min(i, 8) } as CSSProperties}>
              <span className="nw-tx-ic"><Ic name={x.kind === 'deposit' ? 'plus' : x.kind === 'withdraw' ? 'arrow' : 'target'} size={16} /></span>
              <span className="nw-tx-t"><b>{name(x)}</b><small>{sub(x)}</small></span>
              <span className="nw-tx-r">
                <b className={x.status === 'rejected' ? 'off' : x.amount > 0 ? 'pos' : x.amount < 0 ? 'neg' : ''}>{x.amount >= 0 ? '+' : '−'}{usd(Math.abs(x.amount))}</b>
                {x.status === 'review' && <em className="wait">tekshirilmoqda</em>}
                {x.status === 'rejected' && <em className="bad">rad etildi</em>}
              </span>
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}

function How() {
  return (
    <section className="nx-card nw-how" aria-label="Qanday ishlaydi">
      <header className="nx-card-h"><b>Qanday ishlaydi</b></header>
      <ol>
        <li><span>1</span><p>Balansni USDT bilan to'ldirasiz va chekni yuklaysiz — admin to'lovni tasdiqlaydi.</p></li>
        <li><span>2</span><p>Balans umumiy hisobga qo'shiladi, avto-bot signallar bo'yicha savdo qiladi.</p></li>
        <li><span>3</span><p>Har yopilgan savdoning haqiqiy foydasi yoki zarari ulushingizga qarab balansingizga yoziladi.</p></li>
      </ol>
      <p className="nx-note">Futures savdosi yuqori xavfli: balansning bir qismi yoki hammasi yo'qolishi mumkin. Foyda kafolatlanmaydi.</p>
    </section>
  );
}

/** «Apex signallari natijasi» — $100 dan boshlangan hisob-kitob, haqiqiy yopilgan signallardan (egasi 2026-12-22): hech kimning balansi emas. */
function Sim100() {
  const st = useStats();
  const sim = st?.sim;
  if (!sim || !sim.since || sim.n === 0) return null;
  const d = new Date(sim.since);
  const since = dateText(d, true);
  const up = sim.value >= sim.start;
  return (
    <section className="nx-card nw-sim" aria-label="Apex signallari natijasi">
      <header className="nx-card-h">
        <b>Apex signallari natijasi</b>
        <span className="nw-tag">hisob-kitob</span>
      </header>
      <div className="nw-sim-now">
        <span className="nw-sim-s">{`Agar ${usd(sim.start).replace('.00', '')} bilan boshlaganingizda, hozir bo'lardi`}</span>
        <b className={up ? 'pos' : 'neg'}>{usd(sim.value)}</b>
        <span className={`nx-pill ${up ? 'pos' : 'neg'}`}>{up ? '+' : '−'}{Math.abs(sim.pct).toFixed(1)}%</span>
      </div>
      <dl className="nw-sim-grid">
        <div><dt>Boshlang'ich</dt><dd>{usd(sim.start)}</dd></div>
        <div><dt>Boshlangan sana</dt><dd>{since}</dd></div>
        <div><dt>Yopilgan signallar</dt><dd>{sim.n}</dd></div>
        <div><dt>Eng past nuqta</dt><dd>{usd(sim.low)}</dd></div>
      </dl>
      <p className="nx-note">
        {`Ilovadagi barcha yopilgan signallarning haqiqiy natijasidan hisoblangan: har signalga o'sha paytdagi balansning ${sim.sizePct}% i marja, natija keyingisiga qo'shilib boradi. Bu hisob-kitob, balansingiz emas: bir vaqtdagi pozitsiyalar va narx sirpanishi hisobga olinmagan. O'tgan natija kelajakni kafolatlamaydi. Futures savdosi yuqori xavfli, mablag'ning hammasini yo'qotish mumkin.`}
</p>
    </section>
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
  const [err, setErr] = useState('');
  const accept = async () => {
    setBusy(true); setErr('');
    const r = await accountApi('wallet/terms', { method: 'POST', body: '{}' });
    setBusy(false);
    if (!r.ok) return setErr("Saqlab bo'lmadi. Qayta urinib ko'ring.");
    onOk();
  };
  return (
    <div className="page nw">
      <Head />
      <section className="nx-card nw-terms" aria-label="Foydalanish shartlari">
        <span className="nw-terms-ic"><Ic name="shield" size={20} /></span>
        <h2>Boshlashdan oldin</h2>
        <p className="nx-note">Balans umumiy hisobda avto-bot orqali savdo qilinadi. Quyidagi shartlarni o'qing.</p>
        <ol>{TERMS.map((t, i) => <li key={t}><span>{i + 1}</span><p>{t}</p></li>)}</ol>
        <label className={`nw-agree ${agree ? 'on' : ''}`}>
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span className="nw-agree-box" aria-hidden="true"><Ic name="check" size={13} /></span>
          <b>Shartlarni o'qidim va roziman</b>
        </label>
        {err && <p className="nx-err">{err}</p>}
        <button type="button" className="nx-btn" disabled={!agree || busy} onClick={() => void accept()}>
          <span>{busy ? 'Saqlanmoqda…' : 'Davom etish'}</span><span className="nx-btn-ic"><Ic name="arrow" size={18} /></span>
        </button>
      </section>
    </div>
  );
}

function Sheet({ title, label, onClose, children }: { title: string; label: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return createPortal(
    <div className="modal-back nx-back" onClick={onClose}>
      <div className="sheet nx-sheet nw-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <span className="nx-grab" aria-hidden="true" />
        <span className="nx-mono">{label}</span>
        <h3>{title}</h3>
        {children}
      </div>
    </div>,
    document.body,
  );
}

function NetSeg({ items, value, onChange }: { items: Method[]; value: Method; onChange: (m: Method) => void }) {
  if (items.length < 2) return null;
  return (
    <div className="nx-seg nw-net" role="radiogroup" aria-label="Tarmoq">
      {items.map((m) => (
        <button key={m} type="button" role="radio" aria-checked={value === m} className={value === m ? 'on' : ''} onClick={() => onChange(m)}>
          <CoinLogo sym={NET[m].logo} size={18} /><span>{NET[m].short}<small>{NET[m].sub}</small></span>
        </button>
      ))}
    </div>
  );
}

function AmountField({ value, onChange, quick }: { value: string; onChange: (v: string) => void; quick?: number[] }) {
  const n = Number(value) || 0;
  return (
    <div className="nw-amt">
      <label className="nw-amt-in">
        <span className="nx-mono">Summa · USD</span>
        <span className="nw-amt-row"><em>$</em><input inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, ''))} aria-label="Summa" /></span>
      </label>
      {quick && <div className="nw-quick">{quick.map((v) => <button key={v} type="button" className={n === v ? 'on' : ''} onClick={() => onChange(String(v))}>${v}</button>)}</div>}
    </div>
  );
}

type Up = 'idle' | 'reading' | 'ready' | 'sending' | 'done';

const StepHead = ({ n, t, done }: { n: number; t: string; done: boolean }) => (
  <div className={`nw-step ${done ? 'ok' : ''}`}><i>{done ? <Ic name="check" size={14} /> : n}</i><b>{t}</b></div>);

function DepositSheet({ w, onClose, onDone }: { w: W; onClose: () => void; onDone: () => void }) {
  const { me } = useAccount();
  const methods = (['usdt_trc20', 'usdt_bep20'] as Method[]).filter((m) => me.billing.providers.includes(m));
  const [m, setM] = useState<Method>(methods[0] ?? 'usdt_trc20');
  const [amount, setAmount] = useState(String(Math.max(50, w.minDeposit)));
  const [file, setFile] = useState<File | null>(null);
  const [stage, setStage] = useState<Up>('idle');
  const [progress, setProgress] = useState(0);
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const sum = Math.max(0, Number(amount) || 0);
  const usdt = methods.length > 0;
  const addr = me.billing.usdt?.[m === 'usdt_trc20' ? 'trc20' : 'bep20'] ?? '';
  const copy = () => navigator.clipboard?.writeText(addr).then(() => setCopied(true)).catch(() => undefined);
  const pick = async (f: File | undefined) => {
    if (!f) return;
    const p = receiptProblem(f);
    if (p) { setStage('idle'); setFile(null); setDataUrl(null); return setErr(p); }
    setErr(null); setFile(f); setStage('reading');
    try { setDataUrl(await fileToDataUrl(f)); setStage('ready'); }
    catch { setStage('idle'); setErr("Chekni o'qib bo'lmadi"); }
  };
  const send = async () => {
    if (sum < w.minDeposit) return setErr(`Kamida $${w.minDeposit}`);
    if (!dataUrl) return setErr('Avval chekni yuklang');
    setErr(null); setStage('sending'); setProgress(0);
    const r = await postWithProgress<{ id?: number; message?: string }>('wallet/deposit', { amount: sum, method: m, receipt: dataUrl }, setProgress);
    if (!r.ok) { setStage('ready'); return setErr(r.body.message ?? "Yuborib bo'lmadi"); }
    setStage('done');
    window.setTimeout(onDone, 1100);
  };
  const fileRef = useRef<HTMLInputElement>(null);
  const img = dataUrl && file?.type.startsWith('image/') ? dataUrl : null;
  return (
    <Sheet title="Balansni to'ldirish" label="USDT · kripto" onClose={onClose}>
      <StepHead n={1} t="Summa va tarmoq" done={sum >= w.minDeposit} />
      <AmountField value={amount} onChange={setAmount} quick={[50, 100, 300, 500]} />
      <small className="nw-min">{`Kamida $${w.minDeposit}`}</small>
      <NetSeg items={methods} value={m} onChange={(x) => { setM(x); setCopied(false); }} />
      {!usdt && <p className="nx-err"><Ic name="warning" size={14} /> Kripto to'lov hali sozlanmagan. Admin bilan bog'laning.</p>}
      {usdt && (
        <>
          <StepHead n={2} t="USDT yuboring" done={copied} />
          <button type="button" className="nw-bnc" onClick={() => { void copy(); openBinance(addr); }}>
            <BnMark size={52} />
            <span className="nw-bnc-t"><b>Binance orqali to'lash</b><small>Manzil nusxalanadi va Binance ochiladi</small></span>
            <span className="nw-bnc-go"><Ic name="arrow" size={20} /></span>
          </button>
          <button type="button" className={`nw-addr ${copied ? 'ok' : ''}`} onClick={() => void copy()}>
            <span className="nx-mono">{NET[m].long} · {sum} USDT</span>
            <code>{addr}</code>
            <small>{copied ? <><Ic name="check" size={14} /> Manzil nusxalandi</> : 'Boshqa hamyondanmi? Bosing, manzil nusxalanadi. Faqat shu tarmoq!'}</small>
          </button>
          <details className="nw-help"><summary>Binance'da qanday yuboriladi?</summary><ol className="nx-steps">
            <li><T s="Binance'da **Hamyon → Chiqarish** (Withdraw) → **USDT** ni tanlang." /></li>
            <li><T s="«Manzil» maydoniga bosib turing → **Qo'yish**." /></li>
            <li><T s="Tarmoq: **{0}** · Summa: **{1} USDT**." v={[NET[m].long, sum]} /></li>
          </ol></details>
        </>
      )}
      <StepHead n={3} t="To'lov chekini yuboring" done={stage !== 'idle' && stage !== 'reading'} />
      <label className={`nw-file ${stage !== 'idle' ? 'has' : ''}`}>
        <input ref={fileRef} type="file" accept="image/*,application/pdf" onChange={(e) => void pick(e.target.files?.[0])} disabled={stage === 'sending' || stage === 'done'} />
        {img ? <img src={img} alt="" /> : <span className="nw-file-ic"><Ic name="receipt" size={30} /></span>}
        <span className="nw-file-t">
          <b>{file ? file.name : "Chekni yuklash"}</b>
          <small>{stage === 'reading' ? 'Tayyorlanmoqda…' : file ? 'Boshqasini tanlash uchun bosing' : "Skrinshot yoki PDF, TxID ko'rinsin"}</small>
        </span>
        {file && stage !== 'reading' ? <span className="nw-file-ok"><Ic name="check" size={18} /></span> : <span className="nw-file-go">Tanlash</span>}
      </label>
      {err && <p className="nx-err"><Ic name="warning" size={14} /> {err}</p>}
      <button type="button" className={`nx-btn nw-send ${stage === 'done' ? 'done' : ''}`} disabled={stage === 'reading' || stage === 'sending' || stage === 'done' || !usdt} onClick={() => (stage === 'idle' ? fileRef.current?.click() : void send())}
        style={{ '--p': stage === 'sending' ? progress : stage === 'done' ? 1 : 0 } as CSSProperties}>
        <span>{stage === 'sending' ? `Yuborilmoqda… ${Math.round(progress * 100)}%` : stage === 'done' ? 'Yuborildi — admin tekshiradi' : stage === 'idle' ? 'Chekni tanlash' : "So'rov yuborish"}</span>
        <span className="nx-btn-ic"><Ic name={stage === 'idle' ? 'receipt' : stage === 'done' ? 'check' : 'arrow'} size={18} /></span>
      </button>
      <button type="button" className="nx-text-btn" onClick={onClose}>Bekor qilish</button>
    </Sheet>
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
    if (!ok) { setBusy(false); return setErr(net === 'usdt_trc20' ? 'TRC20 manzil T harfi bilan boshlanadi va 34 belgidan iborat' : 'BEP20 manzil 0x bilan boshlanadi va 42 belgidan iborat'); }
    const r = await accountApi<{ message?: string }>('wallet/withdraw', { method: 'POST', body: JSON.stringify({ amount: Number(amount), dest: `${net === 'usdt_trc20' ? 'TRC20' : 'BEP20'}: ${a}` }) });
    setBusy(false);
    if (!r.ok) return setErr(r.body.message ?? "Yuborib bo'lmadi");
    onDone();
  };
  return (
    <Sheet title="Yechib olish" label="USDT · kripto" onClose={onClose}>
      <div className="nw-free"><span className="nx-mono">Mavjud</span><b>{usd(free)}</b><button type="button" className="nx-link" onClick={() => setAmount(free.toFixed(2))}>Hammasi</button></div>
      <AmountField value={amount} onChange={setAmount} />
      <NetSeg items={['usdt_trc20', 'usdt_bep20']} value={net} onChange={(x) => { setNet(x); setErr(null); }} />
      <label className="nx-input">
        <span className="nx-mono">{`USDT manzilingiz · ${NET[net].short}`}</span>
        <input value={dest} onChange={(e) => setDest(e.target.value)} placeholder={net === 'usdt_trc20' ? 'T…' : '0x…'} autoComplete="off" autoCapitalize="off" spellCheck={false} />
      </label>
      <p className="nx-note">Admin pulni o'tkazgach so'rov tasdiqlanadi (odatda 24 soat ichida). Tarmoqni to'g'ri tanlang.</p>
      {err && <p className="nx-err"><Ic name="warning" size={14} /> {err}</p>}
      <button type="button" className="nx-btn" disabled={busy} onClick={() => void send()}>
        <span>{busy ? 'Yuborilmoqda…' : "So'rov yuborish"}</span><span className="nx-btn-ic"><Ic name="arrow" size={18} /></span>
      </button>
      <button type="button" className="nx-text-btn" onClick={onClose}>Bekor qilish</button>
    </Sheet>
  );
}
