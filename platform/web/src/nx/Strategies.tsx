// Strategiyalar: ilovaning ikkita haqiqiy signal manbasi. Raqamlar — yopilgan signallardan (/api/strategies); soxta treyder yo'q.
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Ic } from '../components/Icons';
import { CoinLogo } from '../components/CoinLogo';
import { sign, useBalance, useStrategies, type Strategies as Data, type StratId, type Strategy } from '../state/data';
import { useAccount } from '../state/account';
import { place, smooth } from './chart';
import { openCopyWizard } from './CopyWizard';
import { STRAT } from './copy';

const MON = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const day = (ms: number) => { const d = new Date(ms); return `${d.getDate()}-${MON[d.getMonth()]} ${d.getFullYear()}`; };
const hours = (h: number) => (h < 1 ? `${Math.round(h * 60)} daqiqa` : h < 48 ? `${h.toFixed(h < 10 ? 1 : 0)} soat` : `${(h / 24).toFixed(1)} kun`);
const FEW = 20; // shundan kam signalda statistika ishonchli emas — ochiq yoziladi

function Curve({ v, h }: { v: number[]; h: number }) {
  if (v.length < 2) return null;
  const d = smooth(place(v, 300, h, 6));
  return <svg className={`px-curve ${v[v.length - 1] >= v[0] ? 'up' : 'dn'}`} viewBox={`0 0 300 ${h}`} preserveAspectRatio="none" style={{ height: h }} aria-hidden="true"><path className="f" d={`${d} L300 ${h} L0 ${h}Z`} /><path d={d} /></svg>;
}

export function StrategiesView() {
  const d = useStrategies();
  const [open, setOpen] = useState<StratId | null>(null);
  if (!d) return <div className="nx-card nx-skel-card" aria-busy="true" />;
  const cur = d.strategies.find((s) => s.id === open);
  return (
    <>
      {d.strategies.map((s) => <Card key={s.id} s={s} onOpen={() => setOpen(s.id)} />)}
      <p className="nx-note ns-note">Hisob: har signalga balansning 10% marja, natija keyingi signalga qo'shib boriladi. Bir vaqtdagi pozitsiyalar va narx sirpanishi hisobga olinmagan. O'tgan natija kelajakni kafolatlamaydi.</p>
      {cur && <Sheet s={cur} d={d} onClose={() => setOpen(null)} />}
    </>
  );
}

function Card({ s, onOpen }: { s: Strategy; onOpen: () => void }) {
  const m = STRAT[s.id];
  return (
    <button type="button" className={`px-strat ${s.id}`} onClick={onOpen}>
      <img src={m.art} alt="" width={150} height={150} loading="lazy" />
      <span className="px-strat-t"><b>{m.name}</b><small>{m.line}</small></span>
      {s.n ? (
        <>
          <Curve v={s.curve} h={64} />
          <span className="px-strat-n">
            <span><b className={s.ret >= 0 ? 'pos' : 'neg'}>{sign(s.ret)}%</b>hisobiy o'sish</span>
            <span><b>{s.dd.toFixed(1)}%</b>eng chuqur pasayish</span>
            <span><b>{s.wr}%</b>{s.n} signaldan foydali</span>
          </span>
        </>
      ) : <span className="px-strat-0">Hali yopilgan signal yo'q. Birinchisi yopilishi bilan statistika chiqadi.</span>}
      <span className="px-strat-go">{s.open ? `${s.open} ta signal ochiq` : 'Batafsil'}<Ic name="arrow" size={16} /></span>
    </button>
  );
}

function Sheet({ s, d, onClose }: { s: Strategy; d: Data; onClose: () => void }) {
  const m = STRAT[s.id];
  const { me } = useAccount();
  const bal = useBalance();
  const a = d.auto;
  const rows: [string, string, string?][] = [
    ["O'rtacha foyda", s.avgWin == null ? '—' : `+${s.avgWin}%`, 'pos'], ["O'rtacha zarar", s.avgLoss == null ? '—' : `${s.avgLoss}%`, 'neg'],
    ['Foyda / zarar nisbati', s.pf == null ? '—' : s.pf.toFixed(2)], ["O'rtacha davomiyligi", s.holdH == null ? '—' : hours(s.holdH)],
    ['Long / Short', `${s.long} / ${s.short}`], ['Yelka', s.leverage ? `${s.leverage}x gacha` : '—'],
  ];
  const how = s.id === 'auto'
    ? [`${a.timeframe} grafikda trend (EMA ${a.ema.join('/')}) va impuls (RSI) bir tomonga qaraganda kiradi.`, `Kuniga ko'pi bilan ${a.dailyMax} ta signal, faqat eng kuchli nomzod.`, a.stopPct ? `Stop kirishdan ${a.stopPct}% masofada, ${a.tpR.length} ta Take Profit.` : `${a.tpR.length} ta Take Profit, stop volatillikka qarab.`]
    : ["Har signalni jamoa a'zosi tekshirib e'lon qiladi, shuning uchun signallar soni kunlab farq qiladi.", 'Stop va Take Profit har savdoga alohida belgilanadi.'];
  return createPortal(
    <div className="modal-back nx-back" onClick={onClose}>
      <div className={`sheet nx-sheet px-ssheet ${s.id}`} onClick={(e) => e.stopPropagation()} role="dialog" aria-label={m.name}>
        <span className="nx-grab" aria-hidden="true" />
        <header className="px-ssheet-h"><span><h3>{m.name}</h3><p>{s.since ? `${day(s.since)} dan beri kuzatiladi` : 'Yangi strategiya'}</p></span><img src={m.art} alt="" width={96} height={96} /></header>
        {s.n > 0 && <Curve v={s.curve} h={110} />}
        {s.n > 0 && s.n < FEW && <p className="px-warn"><Ic name="warning" size={15} /> Atigi {s.n} ta yopilgan signal: bu raqamlar bo'yicha xulosa chiqarishga hali erta.</p>}
        <dl className="px-dl">{rows.map(([l, v, c]) => <div key={l}><dt>{l}</dt><dd className={v === '—' ? '' : c}>{v}</dd></div>)}</dl>
        {s.coins.length > 0 && <div className="px-coins"><span>Ko'p uchragan juftliklar</span>{s.coins.map((c) => <CoinLogo key={c} sym={c} src={`./api/coin-icon/${encodeURIComponent(c.toLowerCase())}`} className="px-coin" />)}</div>}
        <ul className="px-how">{how.map((x) => <li key={x}><Ic name="check" size={14} />{x}</li>)}</ul>
        <button type="button" className="nx-btn" onClick={() => {
          onClose();
          if (!me.user) location.hash = '#/profile';
          else if (!bal?.connected) location.hash = '#/signals';
          else openCopyWizard(s.id);
        }}>
          <span>{!me.user ? 'Kirish' : !bal?.connected ? 'Binance hisobini ulash' : 'Nusxa sozlamalari'}</span><span className="nx-btn-ic"><Ic name="arrow" size={16} /></span>
        </button>
        <p className="nx-note">Futures savdosi yuqori xavfli. O'tgan natija kelajakni kafolatlamaydi.</p>
      </div>
    </div>, document.body);
}
