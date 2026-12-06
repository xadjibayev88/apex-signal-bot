// Signallar: jonli signal kartalari (kirish, TP, SL, jonli PnL), Premium signal qulfi, filtr.
import { useEffect, useMemo, useState } from 'react';
import { Ic } from '../components/Icons';
import { ago, fmtPx, reloadAll, sign, useSignals, useStats, type Sig } from '../state/data';
import { accountApi, useAccount } from '../state/account';
import { AlertSheet, CalcSheet } from './SignalTools';

type Filter = 'all' | 'open' | 'closed';
type Res = '' | 'win' | 'loss';
type Tool = null | { kind: 'alert'; symbol?: string } | { kind: 'calc'; g?: Sig };

/** Qidiruv yoki natija/davr filtri tanlanganda signallar serverdan alohida olinadi (300 tagacha). */
function useSearch(q: string, res: Res, days: number) {
  const [data, setData] = useState<Sig[] | null>(null);
  const active = q.trim() !== '' || res !== '' || days > 0;
  useEffect(() => {
    if (!active) {
      setData(null);
      return;
    }
    let dead = false;
    const t = window.setTimeout(async () => {
      const qs = new URLSearchParams({ q: q.trim(), res, days: String(days), limit: '300' });
      const r = await accountApi<{ signals?: Sig[] }>(`signals?${qs}`);
      if (!dead && r.ok) setData(r.body.signals ?? []);
    }, 300);
    return () => {
      dead = true;
      clearTimeout(t);
    };
  }, [q, res, days, active]);
  return { active, data };
}

export function Signals({ onPremium }: { onPremium: () => void }) {
  const data = useSignals();
  const st = useStats();
  const { premium } = useAccount();
  const [f, setF] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const [res, setRes] = useState<Res>('');
  const [days, setDays] = useState(0);
  const [tool, setTool] = useState<Tool>(null);
  const search = useSearch(q, res, days);
  const src = search.active ? search.data : data?.signals ?? null;
  const list = useMemo(() => (src ?? []).filter((g) => (f === 'all' ? true : f === 'open' ? !g.closed : !!g.closed)), [src, f]);
  const wk = st?.periods.week;
  return (
    <div className="page sig-page">
      <header className="sig-hero">
        <span className="sig-live"><i /> Jonli signallar</span>
        <h1 className="sig-title">Signallar</h1>
        <p className="muted">Kuniga 3–5 ta saralangan signal · har birining natijasi ochiq · 20x · 3 ta TP</p>
        <div className="sig-kpis">
          <div><b>{st?.open ?? 0}</b><small>ochiq</small></div>
          <div><b>{wk ? `${wk.wr}%` : '—'}</b><small>win rate (hafta)</small></div>
          <div><b className={wk && wk.sum < 0 ? 'neg' : 'pos'}>{wk ? `${sign(wk.sum)}%` : '—'}</b><small>PnL (hafta)</small></div>
        </div>
      </header>

      <div className="sig-tools">
        <button type="button" className="panel sig-tool" onClick={() => setTool({ kind: 'alert' })}>
          <Ic name="bell" size={20} /><span><b>Narx ogohlantirishi</b><small className="muted">Telegram'ga xabar</small></span>
        </button>
        <button type="button" className="panel sig-tool" onClick={() => setTool({ kind: 'calc' })}>
          <Ic name="target" size={20} /><span><b>Kalkulyator</b><small className="muted">Hajm va yelka</small></span>
        </button>
      </div>

      <div className="sig-search">
        <span className="bn-row">
          <Ic name="compass" size={16} />
          <input value={q} onChange={(e) => setQ(e.target.value.toUpperCase())} placeholder="Juftlikni qidirish: BTC, ALGO…" autoCapitalize="characters" spellCheck={false} />
          {q && <button type="button" className="tool-del" aria-label="Tozalash" onClick={() => setQ('')}><Ic name="close" size={14} /></button>}
        </span>
        <div className="tool-chips">
          {([['', 'Har qanday'], ['win', '✅ Foyda'], ['loss', '❌ Stop']] as [Res, string][]).map(([k, l]) => (
            <button key={k || 'any'} type="button" className={res === k ? 'on' : ''} onClick={() => setRes(k)}>{l}</button>
          ))}
          <span className="tool-sep" />
          {([[0, 'Hammasi'], [7, '7 kun'], [30, '30 kun']] as [number, string][]).map(([k, l]) => (
            <button key={k} type="button" className={days === k ? 'on' : ''} onClick={() => setDays(k)}>{l}</button>
          ))}
        </div>
      </div>

      <div className="seg sig-seg" role="tablist">
        {(['all', 'open', 'closed'] as Filter[]).map((k) => (
          <button key={k} type="button" className={f === k ? 'on' : ''} onClick={() => setF(k)}>
            {k === 'all' ? 'Barchasi' : k === 'open' ? 'Ochiq' : 'Yopilgan'}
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
        </button>
      )}

      {!src && Array.from({ length: 3 }, (_, i) => <div key={i} className="panel sig-card sig-skel" />)}
      {src && list.length === 0 && (
        <div className="panel sig-empty">
          <Ic name="clock" size={28} />
          <b>{search.active ? 'Bunday signal topilmadi' : f === 'closed' ? 'Hali yopilgan signal yo‘q' : 'Hozir ochiq signal yo‘q'}</b>
          <small className="muted">Yangi signal chiqishi bilan shu yerda va Telegram botda paydo bo‘ladi.</small>
        </div>
      )}
      {list.map((g) => (
        <SignalCard key={g.id} g={g} onPremium={onPremium} onTool={setTool} />
      ))}
      {search.active && list.length > 0 && <p className="muted sig-count">{list.length} ta signal topildi</p>}
      {tool?.kind === 'alert' && <AlertSheet symbol={tool.symbol} onClose={() => setTool(null)} />}
      {tool?.kind === 'calc' && (
        <CalcSheet
          onClose={() => setTool(null)}
          preset={tool.g ? { entry: tool.g.price ?? tool.g.entry, stop: tool.g.stop, targets: tool.g.targets, leverage: tool.g.leverage, base: tool.g.base } : undefined}
        />
      )}
      <p className="sig-fine muted">Futures savdosi yuqori xavfli: mablag'ning hammasini yo'qotish mumkin. Signallar moliyaviy maslahat emas.</p>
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
    if (!window.confirm(`#${id} signal yopilsinmi? Barcha ochiq savdolar bozor narxida yopiladi.`)) return;
    setBusy(true);
    const r = await accountApi<{ ok?: boolean; result?: number; error?: string; errors?: string[] }>(`signals/${id}/close`, { method: 'POST', body: '{}' });
    setBusy(false);
    setMsg(r.ok ? `Yopildi: ${sign(r.body.result ?? 0)}%` + (r.body.errors?.length ? ` · xato: ${r.body.errors[0]}` : '') : r.body.error || 'Yopib bo‘lmadi');
    reloadAll();
  };
  return (
    <div className="sig-admin">
      <button type="button" className="sig-close-btn" disabled={busy} onClick={close}>
        <Ic name="close" size={16} /> {busy ? 'Yopilmoqda…' : 'Signalni yopish'}
      </button>
      {msg && <small className="muted">{msg}</small>}
    </div>
  );
}

function SignalCard({ g, onPremium, onTool }: { g: Sig; onPremium: () => void; onTool: (t: Tool) => void }) {
  const s = statusOf(g);
  const long = g.side === 'LONG';
  return (
    <article className={`panel sig-card ${long ? 'long' : 'short'} ${g.locked ? 'locked' : ''}`}>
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
          {!g.closed && g.price != null && (
            <div className="sig-row live">
              <span>Hozirgi narx</span>
              <b>
                {fmtPx(g.price)}
                {g.pnl != null && <em className={g.pnl >= 0 ? 'pos' : 'neg'}> {sign(g.pnl)}%</em>}
              </b>
            </div>
          )}
        </div>
      )}
      {!g.closed && !g.locked && (
        <div className="sig-actions">
          <button type="button" onClick={() => onTool({ kind: 'calc', g })}><Ic name="target" size={15} /> Hajmni hisoblash</button>
          <button type="button" onClick={() => onTool({ kind: 'alert', symbol: g.base })}><Ic name="bell" size={15} /> Ogohlantirish</button>
        </div>
      )}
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
