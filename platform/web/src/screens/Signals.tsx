// Bosh sahifa: Binance Futures (Dashboard) + signallar. Signal kartasi noldan qurilgan (egasi 2026-12-22):
// sarlavha (tanga, yo'nalish, leverage), jonli narx va PnL, foyda yo'nalishidagi «narx zinapoyasi»
// (TP…, kirish, hozirgi narx, SL — kirishdan masofa bilan), grafik, Premium qulf, admin yopishi, yopilgan natija.
// Ma'lumot va API o'zgarmagan: /api/signals, signals/{id}/close.
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { T } from '../i18n/T';
import { SignalChart } from '../components/SignalChart';
import { RollNum, SwipeConfirm } from '../components/fx/Watch';
import { Ic } from '../components/Icons';
import { CoinLogo } from '../components/CoinLogo';
import { Dashboard } from '../components/Dashboard';
import { ago, fmtPx, reloadAll, sign, useSignals, type Sig } from '../state/data';
import { accountApi, useAccount } from '../state/account';
import { Empty } from '../nx/Empty';
import { RealOpen } from '../nx/RealOpen';
import { VirtualOpen } from '../nx/Virtual';
import '../nx/signals.css';

type Filter = 'open' | 'closed';
const SLOW_MS = 12_000;

/** Ma'lumot uzoq kelmasa (internet yo'q yoki server javob bermadi) — skelet o'rniga xabar ko'rsatish uchun. */
function useSlow(waiting: boolean): boolean {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!waiting) { setSlow(false); return; }
    const t = window.setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(t);
  }, [waiting]);
  return slow;
}

export function Signals({ onPremium }: { onPremium: () => void }) {
  const data = useSignals();
  const [f, setF] = useState<Filter>('open');
  const src = data?.signals ?? null;
  const slow = useSlow(!src);
  const nOpen = src ? src.filter((g) => !g.closed).length : 0;
  const nClosed = src ? src.length - nOpen : 0;
  const last = useMemo(() => (src ?? []).reduce<Sig | null>((a, g) => (!a || g.created > a.created ? g : a), null), [src]);
  const list = useMemo(() => (src ?? []).filter((g) => (f === 'open' ? !g.closed : !!g.closed)), [src, f]);
  return (
    <div className="page sig-page nx-sigs">
      <Dashboard />

      <header className="nx-sigs-h">
        <span>
          <h3>Signallar</h3>
        </span>
        <span className="nx-sigs-live"><i aria-hidden="true" />{src ? `${nOpen} ochiq` : 'yuklanmoqda'}</span>
      </header>

      <div className="nx-seg nx-sigs-seg" role="tablist" aria-label="Signallar filtri">
        {(['open', 'closed'] as Filter[]).map((k) => (
          <button key={k} type="button" role="tab" aria-selected={f === k} className={f === k ? 'on' : ''} onClick={() => setF(k)}>
            {k === 'open' ? 'Ochiq' : 'Yopilgan'}
            {src && <em>{k === 'open' ? nOpen : nClosed}</em>}
          </button>
        ))}
      </div>

      {!src && !slow && Array.from({ length: 2 }, (_, i) => <div key={i} className="nx-card nx-sig nx-sig-skel" aria-busy="true" />)}
      {!src && slow && (
        <div className="nx-card nx-sig-empty">
          <Ic name="warning" size={24} />
          <b>Signallarni yuklab bo'lmadi</b>
          <small>Internet aloqasini tekshiring.</small>
          <button type="button" className="nx-link" onClick={() => reloadAll()}><Ic name="refresh" size={14} /> Qayta urinish</button>
        </div>
      )}
      {src && list.length === 0 && (
        <div className="nx-card nx-sig-empty">
          <Empty art={f === 'closed' ? 'dial' : 'candles'} title={f === 'closed' ? "Hali yopilgan signal yo'q" : "Hozir ochiq signal yo'q"}
            note="Yangi signal chiqishi bilan shu yerda va Telegram botda paydo bo'ladi."
            action={f === 'open' && nClosed > 0 ? "Yopilgan signallarni ko'rish" : undefined} onAction={() => setF('closed')}>
            {last && <span className="nx-void-last"><CoinLogo sym={last.base} src={`./api/coin-icon/${encodeURIComponent(last.base.toLowerCase())}`} className="nx-void-coin" /><span>So'nggi signal</span><b>{last.base}</b><em>{ago(last.created)}</em></span>}
          </Empty>
        </div>
      )}
      {list.map((g, i) => (
        <SignalCard key={`${f}-${g.id}`} g={g} i={i} onPremium={onPremium} />
      ))}
    </div>
  );
}

function statusOf(g: Sig): { text: string; cls: string } {
  if (!g.closed) return g.tp ? { text: `TP${g.tp} olindi`, cls: 'win' } : { text: 'Ochiq', cls: 'open' };
  if (g.result > 0.0001) return { text: g.tp ? `TP${g.tp} · yopildi` : 'Foyda', cls: 'win' };
  if (g.result < -0.0001) return { text: 'Stop', cls: 'loss' };
  return { text: 'Zararsiz', cls: '' };
}

/** Admin uchun: signalni qo'lda yopish (barcha ochiq savdolar bozor narxida yopiladi). */
function AdminClose({ id }: { id: number }) {
  const { me } = useAccount();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  if (!me.admin) return null;
  const close = async () => {
    setBusy(true);
    const r = await accountApi<{ ok?: boolean; result?: number; error?: string; errors?: string[] }>(`signals/${id}/close`, { method: 'POST', body: '{}' });
    setBusy(false);
    setMsg(r.ok ? `Yopildi: ${sign(r.body.result ?? 0)}%` + (r.body.errors?.length ? ` · xato: ${r.body.errors[0]}` : '') : r.body.error || "Yopib bo'lmadi");
    reloadAll();
  };
  return (
    <div className="nx-sig-admin">
      <span className="nx-mono">Admin</span>
      <SwipeConfirm label="Yopish uchun suring" busyLabel="Yopilmoqda…" busy={busy} onConfirm={() => void close()} />
      {msg && <small>{msg}</small>}
    </div>
  );
}

type Step = { key: string; label: ReactNode; px: number; f: number; kind: 'tp' | 'en' | 'sl' | 'now'; hit?: boolean };

/** Foyda yo'nalishidagi narx zinapoyasi: yuqorida eng uzoq TP, pastda SL; hozirgi narx o'z o'rniga qo'yiladi. */
function Ladder({ g, long }: { g: Sig; long: boolean }) {
  const entry = g.entry!, stop = g.stop!, targets = g.targets!;
  const end = targets[targets.length - 1];
  const span = end - stop || 1;
  const f = (v: number) => (v - stop) / span;
  const move = (v: number) => ((long ? v - entry : entry - v) / entry) * 100;
  const steps: Step[] = [
    ...targets.map((t, i) => ({ key: `tp${i}`, label: `TP${i + 1}`, px: t, f: f(t), kind: 'tp' as const, hit: i < g.tp })),
    { key: 'en', label: <T s="Kirish|narx" />, px: entry, f: f(entry), kind: 'en' },
    { key: 'sl', label: 'SL', px: stop, f: 0, kind: 'sl' },
  ];
  if (!g.closed && g.price != null) steps.push({ key: 'now', label: 'Hozir', px: g.price, f: f(g.price), kind: 'now' });
  steps.sort((a, b) => b.f - a.f || (a.kind === 'now' ? -1 : 1));
  return (
    <ol className="nx-lad" aria-label="Narx darajalari">
      <li className="nx-lad-h" aria-hidden="true"><span className="nx-mono">Daraja</span><span className="nx-mono">Narx</span><span className="nx-mono">Kirishdan</span></li>
      {steps.map((s) => {
        const m = s.kind === 'en' ? null : move(s.px);
        return (
          <li key={s.key} className={`nx-lad-r ${s.kind} ${s.hit ? 'hit' : ''}`}>
            <span className="nx-lad-l"><i aria-hidden="true">{s.hit ? <Ic name="check" size={11} /> : null}</i>{s.label}</span>
            <b>{s.kind === 'now' ? <RollNum text={fmtPx(s.px)} /> : fmtPx(s.px)}</b>
            <em className={m == null ? '' : m >= 0 ? 'pos' : 'neg'}>{m == null ? '—' : `${m >= 0 ? '+' : ''}${m.toFixed(2)}%`}</em>
          </li>
        );
      })}
    </ol>
  );
}

/** SL → kirish → oxirgi TP shkalasida hozirgi narx (yo'nalishdan qat'i nazar chapda zarar, o'ngda foyda). */
function Track({ g }: { g: Sig }) {
  const entry = g.entry!, stop = g.stop!, targets = g.targets!, price = g.price!;
  const end = targets[targets.length - 1];
  if (end === stop) return null;
  const c = (v: number) => Math.max(0, Math.min(1, (v - stop) / (end - stop)));
  const fe = c(entry), fp = c(price);
  return (
    <div className="nx-trk" style={{ '--e': fe, '--p': fp } as CSSProperties} aria-hidden="true">
      <span className="nx-trk-bar"><i className={fp >= fe ? 'up' : 'dn'} /></span>
      <span className="nx-trk-en" />
      {targets.map((t, i) => <span key={i} className={`nx-trk-tp ${i < g.tp ? 'hit' : ''}`} style={{ '--t': c(t) } as CSSProperties} />)}
      <span className="nx-trk-now" />
      <span className="nx-trk-sl nx-mono">SL</span>
      <span className="nx-trk-end nx-mono">TP{targets.length}</span>
    </div>
  );
}

function SignalCard({ g, i, onPremium }: { g: Sig; i: number; onPremium: () => void }) {
  const s = statusOf(g);
  const long = g.side === 'LONG';
  const levels = g.entry != null && g.stop != null && !!g.targets?.length;
  const live = !g.closed && g.price != null;
  const hot = !g.closed && i === 0 && !g.locked;
  const [open, setOpen] = useState(hot);
  const full = open || g.locked;
  return (
    <article
      className={`nx-card nx-sig ${long ? 'long' : 'short'} ${g.closed ? 'done' : ''} ${g.locked ? 'locked' : ''} ${full ? 'open' : ''}`}
      style={{ '--k': Math.min(i, 6) } as CSSProperties}
    >
      {!g.locked && <button type="button" className="px-sig-tap" aria-expanded={open} aria-label={`${g.base} ${long ? 'Long' : 'Short'}: tafsilotlar`} onClick={() => setOpen(!open)} />}
      <header className="nx-sig-h">
        <CoinLogo sym={g.base} src={`./api/coin-icon/${encodeURIComponent(g.base.toLowerCase())}`} className="nx-sig-coin" />
        <span className="nx-sig-t">
          <b>{g.base}<small>/USDT</small></b>
          <span className="px-sig-s"><em className={long ? 'pos' : 'neg'}>{long ? 'Long' : 'Short'} {g.leverage}x</em>{g.auto ? '15M avto' : 'Muallif'} · {ago(g.created)}</span>
        </span>
        {g.locked ? <Ic name="lock" size={18} className="px-sig-lk" /> : (
          <span className={`px-sig-v ${(g.closed ? g.result : g.pnl ?? 0) >= 0 ? 'pos' : 'neg'}`}>
            <b>{g.closed ? `${sign(g.result)}%` : g.pnl != null ? <RollNum text={`${sign(g.pnl)}%`} /> : '—'}</b>
            <small>{g.closed ? s.text : live ? <RollNum text={fmtPx(g.price)} /> : "narx yo'q"}</small>
          </span>
        )}
      </header>

      {!g.locked && live && levels && <Track g={g} />}

      {full && <>
      <div className="nx-sig-chips">
        <span className={`nx-sig-chip st ${s.cls}`}><i aria-hidden="true" />{s.text}</span>
        {g.premium && <span className="nx-sig-chip gold"><Ic name="crown" size={11} /> Premium</span>}
        {g.stopPct != null && <span className="nx-sig-chip">Stop {g.stopPct}%</span>}
      </div>

      {g.locked ? (
        <div className="nx-sig-lock">
          <div className="nx-sig-lock-rows" aria-hidden="true"><i /><i /><i /><i /></div>
          <div className="nx-sig-lock-c">
            <span className="nx-sig-lock-ic"><Ic name="lock" size={18} /></span>
            <b>Darajalar Premium obunachilar uchun</b>
            <button type="button" className="nx-btn" onClick={onPremium}>
              <span>Premium signalni ochish</span>
              <span className="nx-btn-ic"><Ic name="arrow" size={18} /></span>
            </button>
          </div>
        </div>
      ) : (
        <>
          {!g.closed && levels && (
            <div className="nx-sig-chart">
              <SignalChart base={g.base} entry={g.entry!} stop={g.stop!} targets={g.targets!} hit={g.tp} long={long} />
            </div>
          )}
          {levels ? <Ladder g={g} long={long} /> : (
            <p className="nx-note">{`Kirish: ${fmtPx(g.entry)} · SL: ${fmtPx(g.stop)}`}</p>
          )}
        </>
      )}

      {!g.closed && !g.locked && levels && <><RealOpen g={g} /><VirtualOpen g={g} /></>}
      {!g.closed && <AdminClose id={g.id} />}
      {g.closed && <p className="px-quiet">{`#${g.id} · yopildi ${ago(g.closed)}. Natija marjaga nisbatan hisoblangan.`}</p>}
      </>}
    </article>
  );
}
