// Signallar asboblari: narx ogohlantirishi (Telegram'ga xabar) va pozitsiya kalkulyatori (hajm, yelka, marja, TP foydasi).
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Ic } from '../components/Icons';
import { accountApi } from '../state/account';
import { ago, fmtPx } from '../state/data';

interface Alert { id: number; symbol: string; base: string; above: boolean; price: number; created: number; fired: number | null; firedPrice: number | null }

const num = (s: string) => {
  const v = parseFloat(s.replace(',', '.').replace(/\s/g, ''));
  return Number.isFinite(v) ? v : NaN;
};

function Sheet({ title, icon, onClose, children }: { title: string; icon: Parameters<typeof Ic>[0]['name']; onClose: () => void; children: React.ReactNode }) {
  return createPortal(
    <div className="modal-back" onClick={onClose}>
      <div className="sheet bn-sheet tool-sheet" onClick={(e) => e.stopPropagation()}>
        <h3><Ic name={icon} size={20} /> {title}</h3>
        {children}
        <button type="button" className="btn btn-text" onClick={onClose}>Yopish</button>
      </div>
    </div>,
    document.body,
  );
}

function Field({ label, value, set, ph, mode = 'decimal', suffix }: { label: string; value: string; set: (v: string) => void; ph?: string; mode?: 'decimal' | 'text'; suffix?: string }) {
  return (
    <label className="bn-field">
      <span>{label}</span>
      <span className="bn-row">
        <input value={value} onChange={(e) => set(e.target.value)} placeholder={ph} inputMode={mode} autoComplete="off" autoCapitalize={mode === 'text' ? 'characters' : 'off'} spellCheck={false} />
        {suffix && <em className="tool-suffix">{suffix}</em>}
      </span>
    </label>
  );
}

// ---------------------------------------------------------------- narx ogohlantirishi
export function AlertSheet({ onClose, symbol = '' }: { onClose: () => void; symbol?: string }) {
  const [list, setList] = useState<Alert[] | null>(null);
  const [tg, setTg] = useState(true);
  const [sym, setSym] = useState(symbol);
  const [price, setPrice] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const reload = async () => {
    const r = await accountApi<{ alerts?: Alert[]; telegram?: boolean; message?: string }>('alerts');
    if (!r.ok) return setErr(r.body.message ?? 'Yuklab bo‘lmadi');
    setList(r.body.alerts ?? []);
    setTg(!!r.body.telegram);
  };
  useEffect(() => {
    void reload();
  }, []);
  const add = async () => {
    setBusy(true);
    setErr(null);
    setOk(null);
    const r = await accountApi<{ alert?: Alert; current?: number; message?: string }>('alerts', { method: 'POST', body: JSON.stringify({ symbol: sym, price }) });
    setBusy(false);
    if (!r.ok || !r.body.alert) return setErr(r.body.message ?? 'Qo‘shib bo‘lmadi');
    const a = r.body.alert;
    setOk(`${a.base} ${fmtPx(a.price)} ${a.above ? 'dan oshsa' : 'ga tushsa'} xabar keladi (hozir ${fmtPx(r.body.current)})`);
    setPrice('');
    void reload();
  };
  const del = async (id: number) => {
    await accountApi(`alerts/${id}`, { method: 'DELETE' });
    void reload();
  };
  const active = (list ?? []).filter((a) => !a.fired);
  const done = (list ?? []).filter((a) => a.fired).slice(0, 5);
  return (
    <Sheet title="Narx ogohlantirishi" icon="bell" onClose={onClose}>
      <p className="muted tool-lead">Narx siz yozgan darajaga yetganda Telegram botga xabar keladi.</p>
      {!tg && <p className="tool-warn"><Ic name="warning" size={16} /> Xabar kelishi uchun hisobingizni Telegram orqali ulang (Profil).</p>}
      <div className="tool-grid2">
        <Field label="Juftlik" value={sym} set={(v) => setSym(v.toUpperCase())} ph="BTC" mode="text" suffix="USDT" />
        <Field label="Narx" value={price} set={setPrice} ph="0.1100" />
      </div>
      {err && <p className="auth-error">{err}</p>}
      {ok && <p className="tool-ok"><Ic name="check" size={16} /> {ok}</p>}
      <button type="button" className="btn btn-primary btn-lg" disabled={busy || !sym.trim() || !(num(price) > 0)} onClick={() => void add()}>
        {busy ? 'Tekshirilmoqda…' : 'Ogohlantirish qo‘yish'}
      </button>
      {list && (
        <div className="tool-list">
          <small className="muted">{`Faol: ${active.length} / 20`}</small>
          {active.length === 0 && <small className="muted">Hali ogohlantirish yo‘q</small>}
          {active.map((a) => (
            <div key={a.id} className="tool-alert">
              <span className={`tool-arrow ${a.above ? 'pos' : 'neg'}`}>{a.above ? '▲' : '▼'}</span>
              <span className="tool-alert-n"><b>${a.base}</b><small className="muted"><span>{a.above ? 'oshsa' : 'tushsa'}</span> · {ago(a.created)}</small></span>
              <b>{fmtPx(a.price)}</b>
              <button type="button" className="tool-del" aria-label="O‘chirish" onClick={() => void del(a.id)}><Ic name="trash" size={16} /></button>
            </div>
          ))}
          {done.length > 0 && <small className="muted">Bajarilgan</small>}
          {done.map((a) => (
            <div key={a.id} className="tool-alert done">
              <span className="tool-arrow"><Ic name="check" size={14} /></span>
              <span className="tool-alert-n"><b>${a.base}</b><small className="muted">{ago(a.fired!)} · {fmtPx(a.firedPrice)}</small></span>
              <b>{fmtPx(a.price)}</b>
              <button type="button" className="tool-del" aria-label="O‘chirish" onClick={() => void del(a.id)}><Ic name="trash" size={16} /></button>
            </div>
          ))}
        </div>
      )}
    </Sheet>
  );
}

// ---------------------------------------------------------------- pozitsiya kalkulyatori
export const SAFE_LOSS = 0.5; // stopda marjaning ko'pi bilan 50% i (bot bilan bir xil qoida)

export interface CalcIn { balance: number; riskPct: number; entry: number; stop: number; maxLev: number; targets?: number[] }
export interface CalcOut {
  side: 'LONG' | 'SHORT'; stopPct: number; riskUsd: number; notional: number; qty: number; leverage: number; margin: number;
  liq: number; capped: boolean; tps: { price: number; r: number; profit: number }[];
}

/** Xavf asosidagi hajm: stopda balansning riskPct % i yo'qoladi; yelka — stopda marjaning SAFE_LOSS qismidan ko'pi ketmaydigan eng kattasi. */
export function calc(i: CalcIn): CalcOut | null {
  const { balance, riskPct, entry, stop, maxLev } = i;
  if (!(balance > 0 && riskPct > 0 && entry > 0 && stop > 0) || entry === stop) return null;
  const side = stop < entry ? 'LONG' : 'SHORT';
  const frac = Math.abs(entry - stop) / entry;
  const leverage = Math.max(1, Math.min(Math.max(1, Math.floor(maxLev)), Math.floor(SAFE_LOSS / frac)));
  let riskUsd = (balance * riskPct) / 100;
  let notional = riskUsd / frac;
  let margin = notional / leverage;
  const capped = margin > balance;
  if (capped) {
    margin = balance;
    notional = margin * leverage;
    riskUsd = notional * frac;
  }
  const sgn = side === 'LONG' ? 1 : -1;
  const tgts = i.targets?.length ? i.targets : [1, 2, 3].map((k) => entry + sgn * k * Math.abs(entry - stop));
  const tps = tgts.filter((t) => (t - entry) * sgn > 0).map((t) => ({ price: t, r: Math.abs(t - entry) / Math.abs(entry - stop), profit: (notional * Math.abs(t - entry)) / entry }));
  return { side, stopPct: frac * 100, riskUsd, notional, qty: notional / entry, leverage, margin, liq: entry * (1 - sgn / leverage), capped, tps };
}

const usd = (v: number) => `$${v >= 1000 ? Math.round(v).toLocaleString('en-US').replace(/,/g, ' ') : v.toFixed(2)}`;

export function CalcSheet({ onClose, preset }: { onClose: () => void; preset?: { entry?: number; stop?: number; targets?: number[]; leverage?: number; base?: string } }) {
  const saved = (() => {
    try {
      return JSON.parse(localStorage.getItem('apex.calc.v1') || '{}') as { b?: string; r?: string };
    } catch {
      return {};
    }
  })();
  const [bal, setBal] = useState(saved.b ?? '100');
  const [risk, setRisk] = useState(saved.r ?? '2');
  const [entry, setEntry] = useState(preset?.entry ? String(preset.entry) : '');
  const [stop, setStop] = useState(preset?.stop ? String(preset.stop) : '');
  const [lev, setLev] = useState(String(preset?.leverage ?? 20));
  useEffect(() => {
    try {
      localStorage.setItem('apex.calc.v1', JSON.stringify({ b: bal, r: risk }));
    } catch {
      /* saqlash bloklangan */
    }
  }, [bal, risk]);
  const out = useMemo(
    () => calc({ balance: num(bal), riskPct: num(risk), entry: num(entry), stop: num(stop), maxLev: num(lev) || 20, targets: preset?.targets }),
    [bal, risk, entry, stop, lev, preset?.targets],
  );
  return (
    <Sheet title={preset?.base ? `Kalkulyator · $${preset.base}` : 'Pozitsiya kalkulyatori'} icon="target" onClose={onClose}>
      <p className="muted tool-lead">Stop urilsa balansingizning qancha qismi ketishini o‘zingiz belgilaysiz — hajm va yelka shunga qarab hisoblanadi.</p>
      <div className="tool-grid2">
        <Field label="Balans" value={bal} set={setBal} suffix="$" />
        <Field label="Xavf (stopda)" value={risk} set={setRisk} suffix="%" />
        <Field label="Kirish narxi" value={entry} set={setEntry} ph="0.1199" />
        <Field label="Stop Loss" value={stop} set={setStop} ph="0.1272" />
      </div>
      <div className="tool-chips">
        <span className="muted">Maks. yelka</span>
        {[...new Set(['5', '10', '20', '50', String(preset?.leverage ?? 20)])].sort((a, b) => +a - +b).map((v) => (
          <button key={v} type="button" className={lev === v ? 'on' : ''} onClick={() => setLev(v)}>{v}x</button>
        ))}
      </div>
      {!out ? (
        <p className="muted tool-lead">Kirish va stop narxini kiriting.</p>
      ) : (
        <div className="tool-out">
          <div className="tool-out-head">
            <span className={`sig-side ${out.side === 'LONG' ? 'long' : 'short'}`}>{out.side === 'LONG' ? 'LONG' : 'SHORT'}</span>
            <span className="muted">stop {out.stopPct.toFixed(2)}%</span>
          </div>
          <div className="st-grid">
            <div><small>Yelka</small><b>{out.leverage}x</b></div>
            <div><small>Marja</small><b>{usd(out.margin)}</b></div>
            <div><small>Pozitsiya hajmi</small><b>{usd(out.notional)}</b></div>
            <div><small>Stopda zarar</small><b className="neg">−{usd(out.riskUsd)}</b></div>
          </div>
          <div className="tool-tps">
            {out.tps.map((t, k) => (
              <div key={k} className="sig-row">
                <span><Ic name="target" size={14} /> TP{k + 1} · {fmtPx(t.price)} <small className="muted">({t.r.toFixed(1)}R)</small></span>
                <b className="pos">+{usd(t.profit)}</b>
              </div>
            ))}
            <div className="sig-row"><span>Miqdor</span><b>{+out.qty.toPrecision(5)} {preset?.base ?? ''}</b></div>
            <div className="sig-row"><span>Taxminiy likvidatsiya</span><b>{fmtPx(out.liq)}</b></div>
          </div>
          {out.capped && <p className="tool-warn"><Ic name="warning" size={16} /> {`Balans yetmaydi: marja butun balansga tenglashtirildi, xavf ${usd(out.riskUsd)} ga tushdi.`}</p>}
          <small className="muted">Komissiya va funding hisobga olinmagan. Moliyaviy maslahat emas.</small>
        </div>
      )}
    </Sheet>
  );
}
