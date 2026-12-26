// Signalni Binance Futures balansidan ochish. Tugma faqat server shu foydalanuvchiga real savdoni ochgan bo'lsa chiqadi (me.mode === 'live').
// Haqiqiy pul: summa, yelka va stop zarari ko'rsatiladi, PIN so'raladi, tugma bosib turiladi.
import { useState } from 'react';
import { tr } from '../i18n';
import { Art3D } from './Art3D';
import { Ic } from '../components/Icons';
import { failed, haptic, succeeded } from '../engine/tgui';
import { useAccount } from '../state/account';
import { fmtPx, load, useControl, type Sig } from '../state/data';
import { act, newRid } from './control';
import { Slider } from './CopyWizard';
import { HoldBtn } from './HoldBtn';
import { money } from './Portfolio';
import { Sheet } from './Virtual';
import { late, maxAmount, stopLoss } from './vmath';

const START_LEV = 5, START_USDT = 10, MIN = 1;

export function RealOpen({ g }: { g: Sig }) {
  const { me } = useAccount();
  const [sheet, setSheet] = useState(false);
  if (me.mode !== 'live' || !me.user || late(g)) return null;
  return (
    <>
      <button type="button" className="nx-btn" onClick={() => { haptic(); setSheet(true); }}>
        <span>Haqiqiy savdo ochish</span><span className="nx-btn-ic"><Ic name="arrow" size={18} /></span>
      </button>
      {sheet && <RealSheet g={g} onClose={() => setSheet(false)} />}
    </>
  );
}

function RealSheet({ g, onClose }: { g: Sig; onClose: () => void }) {
  const d = useControl();
  const pinLen = useAccount().me.pin?.len ?? 4;
  const cap = Math.max(1, Math.min(g.leverage, d?.maxLeverage ?? g.leverage));
  const [lev, setLev] = useState(Math.min(START_LEV, cap));
  const [amount, setAmount] = useState(String(START_USDT));
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(''), [done, setDone] = useState('');
  const a = d?.account, fee = d?.feePct ?? 0.05, free = a?.available ?? 0;
  const max = maxAmount(free, lev, fee), n = Number(amount) || 0, price = g.price ?? g.entry!;
  const held = a?.positions.some((p) => p.symbol === `${g.base}USDT` || p.symbol === g.symbol);
  const stop = !d ? '' : !d.connected ? 'Binance kaliti ulanmagan' : !d.manual ? 'Ilovadan buyurtma yuborish hozir yopiq' : !a ? (d.error ?? "Binance hisobi o'qilmadi") : held ? 'Bu tangada pozitsiya allaqachon ochiq' : '';
  const bad = stop || (amount === '' || !a ? '' : n < MIN ? `Kamida ${money(MIN)}` : n > max ? `Ko'pi bilan ${money(max)}` : '');
  const send = async () => {
    setBusy(true); setErr('');
    const r = await act('open', { signal: g.id, amount: n, leverage: lev, pin }, newRid());
    setBusy(false); setPin('');
    if (r.ok) { succeeded(); setDone(r.body.message ?? 'bajarildi'); }
    else { failed(); setErr(r.body.message ?? "Javob kelmadi. Binance'da holatni tekshiring, keyin qayta urining."); }
    void load('control'); void load('balance');
  };
  return (
    <Sheet title="Haqiqiy savdo ochish" onClose={() => { if (!busy) onClose(); }}>
      <p className="vt-pair"><b>{g.base}/USDT</b> <em className={g.side === 'LONG' ? 'pos' : 'neg'}>{g.side === 'LONG' ? 'Long' : 'Short'} {lev}x</em></p>
      {done ? <>
        <p className="ct-ok"><Ic name="check" size={18} /> {done}</p>
        <p className="nx-note">Pozitsiyani Natijalar → Nazorat bo'limida ko'rasiz va yopasiz.</p>
      </> : !d ? <div className="nx-skel-card" aria-busy="true" /> : <>
        <label className="vt-amt">
          <span>Summa</span><Art3D kind={g.side === 'LONG' ? 'bull' : 'bear'} size={96} className="vt-beast" />
          <span className="vt-amt-in"><i>$</i><input inputMode="decimal" value={amount} aria-invalid={!!bad} onChange={(e) => { setErr(''); setAmount(e.target.value.replace(',', '.').replace(/[^\d.]/g, '')); }} /></span>
        </label>
        {cap > 1 && <Slider label="Yelka" value={lev} min={1} max={cap} unit="x" on={setLev} />}
        <dl className="vt-calc">
          <div><dt>Binance Futures'da bo'sh</dt><dd>{a ? money(free) : '—'}</dd></div>
          <div><dt>Hozirgi narx</dt><dd>{fmtPx(price)}</dd></div>
          <div><dt>Pozitsiya hajmi</dt><dd>{money(n * lev)}</dd></div>
          <div><dt>Stop urilsa, taxminan</dt><dd className="neg">{money(-stopLoss(n, lev, price, g.stop!, fee))}</dd></div>
        </dl>
        <label className="nx-input" htmlFor="ro-pin"><span className="ct-lb">Ilova PIN kodi</span><span className="nx-input-row"><input id="ro-pin" type="password" inputMode="numeric" maxLength={pinLen} autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} placeholder={`${pinLen} ta raqam`} /></span></label>
        {(err || bad) && <p className="nx-err" role="alert"><Ic name="warning" size={14} /> <span>{err || bad}</span></p>}
        <HoldBtn label="Bosib turing: haqiqiy pul bilan ochish" ask={tr("Pozitsiya Binance'da haqiqiy pul bilan ochilsinmi?")} busyLabel="Yuborilmoqda…" busy={busy} disabled={!a || !!bad || !n || pin.length !== pinLen} onDone={() => void send()} />
        <p className="nx-note">Bozor narxida ochiladi, stop va Take Profit signaldan qo'yiladi. Keskin harakatda zarar ko'rsatilgandan katta bo'lishi mumkin.</p>
      </>}
    </Sheet>
  );
}
