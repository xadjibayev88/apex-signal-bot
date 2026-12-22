// O'z Binance hisobi tahlili: oy taqvimi, yopilgan savdolar statistikasi, juftliklar va CSV. Manba — /api/portfolio (Binance daromad tarixi).
import { useState, type CSSProperties } from 'react';
import { Ic } from '../components/Icons';
import { CoinLogo } from '../components/CoinLogo';
import { accountApi, useAccount } from '../state/account';
import { ago, usePortfolio, type Portfolio } from '../state/data';
import { money } from './Portfolio';
import { coin, inTelegram } from './control';
import './control.css';

const MON = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'];
const tone = (v: number) => (v > 0.004 ? 'pos' : v < -0.004 ? 'neg' : '');
const short = (v: number) => { const a = Math.abs(v); return `${v < 0 ? '−' : '+'}${a >= 1000 ? `${(a / 1000).toFixed(1)}k` : a >= 10 ? a.toFixed(0) : a.toFixed(1)}`; };

export function TradeStats() {
  const { me } = useAccount();
  const pf = usePortfolio();
  if (!me.user || !pf?.ok || !pf.days) return null;
  return <><Calendar days={pf.days} />{pf.trades && <Trades t={pf.trades} full={pf.complete !== false} />}</>;
}

/** Kunlik sof natija taqvimi (dushanbadan), 90 kun ichida oylar almashtiriladi. */
function Calendar({ days }: { days: NonNullable<Portfolio['days']> }) {
  const months = [...new Set(days.map((d) => d.d.slice(0, 7)))];
  const [i, setI] = useState(months.length - 1);
  const [at, setAt] = useState<string | null>(null);
  const m = months[Math.min(i, months.length - 1)];
  const [y, mo] = m.split('-').map(Number);
  const by = new Map(days.map((d) => [d.d, d]));
  const n = new Date(y, mo, 0).getDate(), pad = (new Date(y, mo - 1, 1).getDay() + 6) % 7;
  const list = days.filter((d) => d.d.startsWith(m));
  const sum = list.reduce((a, d) => a + d.net, 0), max = Math.max(0.01, ...list.map((d) => Math.abs(d.net)));
  const cur = at ? by.get(at) : null;
  const go = (k: number) => { setI(i + k); setAt(null); };
  return (
    <section className="nx-card ct-cal" aria-label="PnL taqvimi">
      <header className="px-sec-h"><b>{MON[mo - 1]} {y}</b><span className={tone(cur ? cur.net : sum)}>{money(cur ? cur.net : sum, true)}</span></header>
      <div className="ct-cal-n"><p className="px-days-s">{cur ? `${Number(cur.d.slice(8))}-kun, ${cur.n} ta yopilish` : 'Kunlik sof natija, USDT'}</p>
        <span><button type="button" aria-label="Oldingi oy" disabled={i <= 0} onClick={() => go(-1)}><Ic name="back" size={16} /></button><button type="button" aria-label="Keyingi oy" disabled={i >= months.length - 1} onClick={() => go(1)}><Ic name="arrow" size={16} /></button></span></div>
      <div className="ct-grid" role="grid">
        {['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'].map((w) => <small key={w}>{w}</small>)}
        {Array.from({ length: pad }, (_, k) => <span key={`p${k}`} />)}
        {Array.from({ length: n }, (_, k) => {
          const id = `${m}-${String(k + 1).padStart(2, '0')}`, d = by.get(id), t = d ? tone(d.net) : '';
          return <button key={id} type="button" disabled={!d} className={`${t} ${at === id ? 'on' : ''}`} style={{ '--a': d && t ? .14 + .42 * Math.abs(d.net) / max : 0 } as CSSProperties} aria-label={d ? `${id}: ${money(d.net, true)}` : id} onClick={() => setAt(at === id ? null : id)}><i>{k + 1}</i>{t && <b>{short(d!.net)}</b>}</button>;
        })}
      </div>
    </section>
  );
}

function Trades({ t, full }: { t: NonNullable<Portfolio['trades']>; full: boolean }) {
  const [all, setAll] = useState(false);
  if (!t.n) return <section className="nx-card ct-an"><header className="px-sec-h"><b>Savdolar tahlili, 90 kun</b></header><p className="px-quiet">Bu davrda yopilgan savdo yo'q. Birinchisi yopilgach, statistika shu yerda chiqadi.</p></section>;
  const max = Math.max(0.01, ...t.symbols.map((s) => Math.abs(s.pnl)));
  const rows: [string, string, string?][] = [
    ['Yopilgan savdolar', `${t.n} ta`], ['Foydali / zararli', `${t.w} / ${t.l}`],
    ["O'rtacha foyda", t.avgWin == null ? '—' : money(t.avgWin, true), 'pos'], ["O'rtacha zarar", t.avgLoss == null ? '—' : money(t.avgLoss, true), 'neg'],
    ['Foyda / zarar nisbati', t.pf == null ? '—' : t.pf.toFixed(2)], ['Eng chuqur pasayish', money(t.dd)],
    ['Eng yaxshi savdo', t.best == null ? '—' : money(t.best, true), 'pos'], ['Eng yomon savdo', t.worst == null ? '—' : money(t.worst, true), 'neg'],
  ];
  return (
    <section className="nx-card ct-an" aria-label="Savdolar tahlili">
      <header className="px-sec-h"><b>Savdolar tahlili, 90 kun</b></header>
      {t.n < 20 && <p className="px-warn"><Ic name="warning" size={15} /> Atigi {t.n} ta savdo: xulosa chiqarishga hali erta.</p>}
      <dl className="px-dl">{rows.map(([l, v, c]) => <div key={l}><dt>{l}</dt><dd className={v === '—' ? '' : c}>{v}</dd></div>)}</dl>
      <h4>Juftliklar bo'yicha</h4>
      <ul className="ct-sym">{t.symbols.map((s) => (
        <li key={s.s}><CoinLogo sym={coin(s.s)} src={`./api/coin-icon/${encodeURIComponent(coin(s.s).toLowerCase())}`} className="px-coin" /><span className="ct-sym-t"><b>{coin(s.s)}</b><small>{s.n} ta savdo, {s.w} ta foydali</small></span><span className="ct-sym-v"><b className={tone(s.pnl)}>{money(s.pnl, true)}</b><i className={tone(s.pnl)} style={{ '--h': Math.abs(s.pnl) / max } as CSSProperties} /></span></li>
      ))}</ul>
      <h4>So'nggi yopilganlar</h4>
      <ul className="ct-last">{t.last.slice(0, all ? 60 : 6).map((c, i) => <li key={`${c.s}${c.t}${i}`}><b>{coin(c.s)}</b><small>{ago(c.t)}</small><b className={tone(c.pnl)}>{money(c.pnl, true)}</b></li>)}</ul>
      {t.last.length > 6 && <button type="button" className="nx-text-btn" onClick={() => setAll(!all)}>{all ? "Yig'ish" : `Yana ${t.last.length - 6} ta`}</button>}
      <Export />
      <p className="nx-note">PnL komissiya va funding'siz; ular «Hisobingiz, 30 kun» kartasida.{full ? '' : " Yozuvlar ko'p: tarixning bir qismi olindi."}</p>
    </section>
  );
}

function Export() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<[boolean, string] | null>(null);
  const tg = inTelegram();
  const run = async () => {
    setBusy(true); setMsg(null);
    try {
      if (tg) {
        const r = await accountApi<{ message?: string }>('portfolio/export', { method: 'POST', body: JSON.stringify({ to: 'telegram' }) });
        setMsg([r.ok, r.ok ? 'Fayl Telegram chatingizga yuborildi' : r.body.message ?? "Yuborib bo'lmadi"]);
      } else {
        const r = await fetch('./api/portfolio/export', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: '{}' });
        if (!r.ok) setMsg([false, ((await r.json().catch(() => ({}))) as { message?: string }).message ?? "Tayyorlab bo'lmadi"]);
        else {
          const url = URL.createObjectURL(await r.blob());
          const a = document.createElement('a');
          a.href = url; a.download = r.headers.get('content-disposition')?.match(/filename="([^"]+)"/)?.[1] ?? 'apextrader.csv';
          a.click();
          window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
          setMsg([true, 'Fayl yuklab olindi']);
        }
      }
    } catch { setMsg([false, "Internet aloqasini tekshiring"]); }
    setBusy(false);
  };
  return (
    <>
      <button type="button" className="nx-btn ghost ct-csv" disabled={busy} onClick={() => void run()}><span>{busy ? 'Tayyorlanmoqda…' : tg ? "CSV'ni Telegram'ga yuborish" : 'CSV yuklab olish'}</span><span className="nx-btn-ic"><Ic name="download" size={16} /></span></button>
      {msg && <p className={msg[0] ? 'ct-msg' : 'nx-err'} role="status">{msg[1]}</p>}
    </>
  );
}
