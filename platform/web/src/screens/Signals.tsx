import { SignalChart } from '../components/SignalChart';
import { AlertSheet, CalcSheet } from './SignalTools';
import { PriceMeter, RollNum, SwipeConfirm } from '../components/fx/Watch';
import type { CSSProperties } from 'react';
import { BorderBeam, NumberTicker } from '../components/fx/Fx';
import { Odometer } from '../components/fx/Clay';
// Signallar: jonli signal kartalari (kirish, TP, SL, jonli PnL), Premium signal qulfi, filtr.
import { useMemo, useState } from 'react';
import { Ic } from '../components/Icons';
import { ago, fmtPx, reloadAll, sign, useSignals, useStats, type Sig } from '../state/data';
import { accountApi, useAccount } from '../state/account';
import './signal-compact.css';
import { BalanceHero } from '../components/BalanceHero';

type Filter = 'open' | 'closed';
export function Signals({ onPremium }: { onPremium: () => void }) {
  const data = useSignals();
  const st = useStats();
  const { premium } = useAccount();
  const [f, setF] = useState<Filter>('open');
  const src = data?.signals ?? null;
  const list = useMemo(() => (src ?? []).filter((g) => (f === 'open' ? !g.closed : !!g.closed)), [src, f]);
  const wk = st?.periods.week;
  return (
    <div className="page sig-page">
      <BalanceHero weekPnl={wk?.sum} />
      <header className="sig-hero">
        <div className="sig-kpis">
          <div><b><NumberTicker value={st?.open ?? 0} /></b><small>ochiq</small></div>
          <div><b>{wk ? <NumberTicker value={wk.wr} suffix="%" /> : '—'}</b><small>win rate (hafta)</small></div>
          <div><b className={wk && wk.sum < 0 ? 'neg' : 'pos'}>{wk ? <Odometer value={wk.sum} decimals={Math.abs(wk.sum) < 10 ? 1 : 0} suffix="%" signed /> : '—'}</b><small>PnL (hafta)</small></div>
        </div>
      </header>

      <div className="seg sig-seg" role="tablist">
        {(['open', 'closed'] as Filter[]).map((k) => (
          <button key={k} type="button" className={f === k ? 'on' : ''} onClick={() => setF(k)}>
            {k === 'open' ? 'Ochiq' : 'Yopilgan'}
          </button>
        ))}
      </div>

      {!premium && (
        <button type="button" className="panel sig-upsell" onClick={onPremium}>
          <span className="sig-upsell-ico"><Ic name="crown" size={22} /></span>
          <span>
            <b>Premium signallar</b>
            <small>Pullik signallar ochiladi va Telegram botga darhol keladi</small>
          </span>
          <Ic name="arrow" size={18} />
          <BorderBeam duration={5} from="#E2361A" to="#2ED3CE" />
        </button>
      )}

      {!src && Array.from({ length: 3 }, (_, i) => <div key={i} className="panel sig-card sig-skel" />)}
      {src && list.length === 0 && (
        <div className="panel sig-empty">
          <Ic name="clock" size={28} />
          <b>{f === 'closed' ? 'Hali yopilgan signal yo‘q' : 'Hozir ochiq signal yo‘q'}</b>
          <small className="muted">Yangi signal chiqishi bilan shu yerda va Telegram botda paydo bo‘ladi.</small>
        </div>
      )}
      {list.map((g, i) => (
        <SignalCard key={`${f}-${g.id}`} g={g} i={i} onPremium={onPremium} />
      ))}
    </div>
  );
}

function Coin({ g }: { g: Sig }) {
  const [err, setErr] = useState(false);
  return g.icon && !err ? (
    <img className="sig-coin" src={g.icon} alt="" width={40} height={40} loading="lazy" onError={() => setErr(true)} />
  ) : (
    <span className="sig-coin letter">{g.base.slice(0, 3)}</span>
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
    setMsg(r.ok ? `Yopildi: ${sign(r.body.result ?? 0)}%` + (r.body.errors?.length ? ` · xato: ${r.body.errors[0]}` : '') : r.body.error || 'Yopib bo‘lmadi');
    reloadAll();
  };
  return (
    <div className="sig-admin">
      <SwipeConfirm label="Yopish uchun suring" busyLabel="Yopilmoqda…" busy={busy} onConfirm={() => void close()} />
      {msg && <small className="muted">{msg}</small>}
    </div>
  );
}

function SignalCard({ g, i, onPremium }: { g: Sig; i: number; onPremium: () => void }) {
  const s = statusOf(g);
  const long = g.side === 'LONG';
  const [tool, setTool] = useState<'alert' | 'calc' | null>(null);
  return (
    <article className={`panel sig-card fx-in ${long ? 'long' : 'short'} ${g.locked ? 'locked' : ''}`} style={{ '--i': Math.min(i, 6) } as CSSProperties}>
      {!g.closed && i === 0 && !g.locked && <BorderBeam duration={7} />}
      <div className="sig-top">
        <Coin g={g} />
        <div className="sig-name">
          <b>
            ${g.base} <small>/USDT</small>
          </b>
          <small className="muted">
            #{g.id} · {g.auto ? '15M · ' : ''}{ago(g.created)}
          </small>
        </div>
        <span className={`sig-side ${long ? 'long' : 'short'}`}>{long ? '🟢 LONG' : '🔴 SHORT'}</span>
      </div>
      <div className="sig-tags">
        <span className="sig-tag">{g.leverage}x</span>
        {g.premium && <span className="sig-tag gold"><Ic name="crown" size={12} /> Premium</span>}
        <span className={`sig-tag st ${s.cls}`}>{s.text}</span>
        {g.stopPct != null && <span className="sig-tag">stop {g.stopPct}%</span>}
      </div>

      {g.locked ? (
        <button type="button" className="sig-lock" onClick={onPremium}>
          <span className="sig-lock-blur" aria-hidden="true">
            <i /><i /><i />
          </span>
          <span className="sig-lock-cta"><Ic name="lock" size={18} /> Premium signal — ochish</span>
        </button>
      ) : (
        <>
        {!g.closed && g.entry != null && g.stop != null && g.targets?.length ? (
          <SignalChart base={g.base} entry={g.entry} stop={g.stop} targets={g.targets} hit={g.tp} long={long} />
        ) : null}
        <div className="sig-levels">
          <div className="sig-row">
            <span>❇️ Kirish nuqtasi</span>
            <b>{fmtPx(g.entry)}</b>
          </div>
          <div className="sig-row tps">
            <span>✅ Take Profit</span>
            <span className="sig-tps">
              {(g.targets ?? []).map((t, i) => (
                <b key={i} className={i < g.tp ? 'hit' : ''}>{i < g.tp ? '✓ ' : ''}{fmtPx(t)}</b>
              ))}
            </span>
          </div>
          <div className="sig-row">
            <span>🛑 Stop Loss</span>
            <b className="neg">{fmtPx(g.stop)}</b>
          </div>
          {!g.closed && g.price != null && g.entry != null && g.stop != null && g.targets?.length ? (
            <PriceMeter stop={g.stop} entry={g.entry} targets={g.targets} price={g.price} hit={g.tp} />
          ) : null}
          {!g.closed && g.price != null && (
            <div className="sig-row live">
              <span>Hozirgi narx</span>
              <b>
                <RollNum text={fmtPx(g.price)} />
                {g.pnl != null && <em className={g.pnl >= 0 ? 'pos' : 'neg'}> <RollNum text={`${sign(g.pnl)}%`} /></em>}
              </b>
            </div>
          )}
        </div>
        {!g.closed && (
          <div className="sig-tools">
            <button type="button" onClick={() => setTool('alert')}><Ic name="bell" size={16} /> Ogohlantirish</button>
            <button type="button" onClick={() => setTool('calc')}><Ic name="target" size={16} /> Kalkulyator</button>
          </div>
        )}
        </>
      )}
      {tool === 'alert' && <AlertSheet symbol={g.base} onClose={() => setTool(null)} />}
      {tool === 'calc' && <CalcSheet preset={{ entry: g.entry, stop: g.stop, targets: g.targets, leverage: g.leverage, base: g.base }} onClose={() => setTool(null)} />}
      {!g.closed && <AdminClose id={g.id} />}
      {g.closed && (
        <div className={`sig-result ${g.result > 0 ? 'pos' : g.result < 0 ? 'neg' : ''}`}>
          <span>Natija (marjaga nisbatan)</span>
          <b>{sign(g.result)}%</b>
        </div>
      )}
    </article>
  );
}
