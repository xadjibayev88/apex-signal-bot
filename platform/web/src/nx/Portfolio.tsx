// Bosh sahifa: Binance Futures hisobi. Equity, tanlangan davr natijasi (Binance daromad tarixi), hisob grafigi va risk ekspozitsiyasi.
// Hamma raqam foydalanuvchining Binance hisobidan (/api/balance, /api/portfolio); tarix bo'lmasa — grafik o'rniga sababi yoziladi.
import { dateText, tr } from '../i18n';
import { T } from '../i18n/T';
import { memo, useState, type CSSProperties } from 'react';
import { Ic } from '../components/Icons';
import { BnMark } from './BnMark';
import { Money } from '../components/ao/Money';
import { useAccount } from '../state/account';
import { traded, usePortfolio, type Balance } from '../state/data';
import { AreaChart } from './AreaChart';
import { Art3D } from './Art3D';
import { series, type PfSpan, type Pt } from './chart';

const SPANS: [PfSpan, string, string][] = [['day', 'Kun', 'bugun'], ['week', 'Hafta', '7 kunda'], ['month', 'Oy', '30 kunda'], ['all', '90 kun', '90 kunda']];
export const money = (v: number, plus = false) => `${v < 0 ? '−' : plus && v > 0 ? '+' : ''}$${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const tone = (v: number) => (v > 0.004 ? 'pos' : v < -0.004 ? 'neg' : '');

function when(p: Pt, span: PfSpan): string {
  const d = new Date(p.t);
  return span === 'day' ? `${String(d.getHours()).padStart(2, '0')}:00` : dateText(d);
}

export const FuturesHero = memo(function FuturesHero({ b }: { b: Balance }) {
  const pf = usePortfolio();
  const [span, setSpan] = useState<PfSpan>('week');
  const [hit, setHit] = useState<Pt | null>(null);
  const eq = b.equity ?? 0;
  const pts = series(pf, span);
  const p = pf?.periods?.[span];
  const none = pts.length > 1 && pts.every((x) => Math.abs(x.v) < 0.005);   // bo'sh hamyon: nol chiziq chizilmaydi
  const other = Object.entries(b.other ?? {});
  const words = SPANS.find(([k]) => k === span)![2];
  const source = span === 'day' || !pf?.wallet?.length ? 'equity' : 'hamyon balansi';
  return (
    <section className="px-acct" id="nx-futures" aria-label="Binance Futures hisobi">
      <header className="px-acct-h">
        <BnMark size={30} />
        <b>Binance Futures</b>
        <span className={`px-dot ${b.ok ? 'on' : 'warn'}`}>{b.ok ? (b.testnet ? 'Testnet' : 'Ulangan') : 'Xato'}</span>
      </header>
      {!b.ok ? (
        <p className="nx-err"><Ic name="warning" size={16} /> <span>Binance javob bermadi. Keyinroq yangilanadi. {b.error && <span>{b.error}</span>}</span></p>
      ) : (
        <>
          {eq < 10_000 && <Art3D kind="candles" size={104} className="nx-hero-art eq" />}
          <div className="px-eq" aria-live="off">{hit ? <span className="ao-money"><span className="ao-money-int">{money(hit.v).split('.')[0]}</span><span className="ao-money-dec">.{money(hit.v).split('.')[1]}</span></span> : <Money value={eq} />}</div>
          <p className="px-eq-s">
            {hit ? <>{when(hit, span)} · <span>{source}</span></> : p ? <T s="{0} {1}, sof natija" v={[<b className={tone(p.net)}>{money(p.net, true)}</b>, tr(words)]} /> : pf && !pf.ok ? "Natija tarixi hozir o'qilmadi" : 'Natija hisoblanmoqda…'}
          </p>

          {other.length > 0 && <p className="px-quiet">{`Hisobda yana ${other.slice(0, 4).map(([a, v]) => `${+v.toFixed(4)} ${a}`).join(', ')} bor. Avto-savdo faqat USDT bilan ishlaydi.`}</p>}

          {none ? (
            <div className="px-chart-none"><Ic name="market" size={22} /><span>Futures hamyonida USDT yo'q. Pul o'tkazilgach, grafik shu yerda chiqadi.</span></div>
          ) : pts.length > 1 ? (
            <AreaChart pts={pts} up={(p?.net ?? pts[pts.length - 1].v - pts[0].v) >= 0} onPick={setHit} label={`Hisob grafigi, ${words}`} />
          ) : (
            <div className={`px-chart-none ${pf ? '' : 'wait'}`}>
              {pf && <><Ic name="market" size={22} /><span>{span === 'day' && pf.ok ? "Kunlik grafik soatiga bitta o'lchovdan yig'iladi. Birinchi soatlardan keyin shu yerda chiqadi." : pf.ok ? "Bu davr uchun hisob tarixi hali yo'q." : 'Binance daromad tarixini bermadi. Birozdan keyin qayta uriniladi.'}</span></>}
            </div>
          )}

          <div className="px-tabs" role="tablist" aria-label="Davr">
            {SPANS.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={span === k} className={span === k ? 'on' : ''} onClick={() => { setHit(null); setSpan(k); }}>{l}</button>)}
          </div>
          <Risk b={b} />
        </>
      )}
    </section>
  );
});

/** Bo'sh mablag', ochiq PnL va haqiqiy yelka (pozitsiyalar hajmi / equity), long–short nisbati. */
function Risk({ b }: { b: Balance }) {
  const e = b.exposure;
  const upnl = b.upnl ?? 0;
  const lev = e?.lev ?? 0;
  const mood = lev >= 10 ? 'hot' : lev >= 4 ? 'mid' : 'calm';
  return (
    <div className="px-panel px-risk">
      <dl className="px-trio">
        <div><dt>Bo'sh mablag'</dt><dd>{money(b.available ?? 0)}</dd></div>
        <div><dt>Ochiq PnL</dt><dd className={tone(upnl)}>{money(upnl, true)}</dd></div>
        <div><dt>Haqiqiy yelka</dt><dd className={`lev ${mood}`}>{lev.toFixed(1)}x</dd></div>
      </dl>
      {e && e.n > 0 ? (
        <>
          <div className="px-ls" style={{ '--l': e.gross ? e.long / e.gross : 0 } as CSSProperties} role="img" aria-label={`Long ${money(e.long)}, short ${money(e.short)}`}><i className="l" /><i className="s" /></div>
          <p className="px-ls-t"><span><i className="l" />Long {money(e.long)}</span><span><i className="s" />Short {money(e.short)}</span></p>
          {mood === 'hot' && <p className="px-warn"><Ic name="warning" size={15} /> {`Pozitsiyalar hajmi hisobingizdan ${lev.toFixed(0)} barobar katta: narx ${(100 / lev).toFixed(0)}% teskari ketsa, hisob katta qismini yo'qotadi.`}</p>}
        </>
      ) : <p className="px-quiet">Ochiq pozitsiya yo'q, hisob bozor ta'siridan tashqarida.</p>}
    </div>
  );
}

/** Natijalar sahifasi: hisobning so'nggi 30 kundagi kunlik sof natijasi. */
export function AccountDays() {
  const { me } = useAccount();
  return me.user ? <Days /> : null;
}

function Days() {
  const pf = usePortfolio();
  const [at, setAt] = useState<number | null>(null);
  if (!pf?.ok || !pf.days || !pf.periods) return null;
  if (!traded(pf)) return (
    <section className="nx-card px-days" aria-label="Hisobingiz natijasi">
      <header className="px-sec-h"><b>Binance hisobingiz</b></header>
      <p className="px-quiet">So'nggi 90 kunda yopilgan futures savdosi topilmadi. Savdolaringiz boshqa Binance hisobida bo'lsa, o'sha hisobning kalitini ulang.</p>
    </section>
  );
  const rows = pf.days.slice(-30);
  const p = pf.periods.month;
  const max = Math.max(0.01, ...rows.map((r) => Math.abs(r.net)));
  const cur = at == null ? null : rows[at];
  const d = cur ? new Date(`${cur.d}T12:00:00`) : null;
  return (
    <section className="nx-card px-days" aria-label="Hisobingiz natijasi, 30 kun">
      <header className="px-sec-h">
        <b>Hisobingiz, 30 kun</b>
        <span className={tone(cur ? cur.net : p.net)}>{money(cur ? cur.net : p.net, true)}</span>
      </header>
      <p className="px-days-s">{cur && d ? `${dateText(d)}, ${cur.n} ta yopilish` : `${p.green} kun foydada, ${p.red} kun zararda`}</p>
      <div className="px-dbars">
        {rows.map((r, i) => (
          <button key={r.d} type="button" className={`${tone(r.net)} ${at === i ? 'on' : ''}`} aria-label={`${r.d}: ${money(r.net, true)}`} onClick={() => setAt(at === i ? null : i)}>
            <i style={{ '--h': Math.abs(r.net) / max } as CSSProperties} />
          </button>
        ))}
      </div>
      <dl className="px-trio">
        <div><dt>Savdo PnL</dt><dd className={tone(p.pnl)}>{money(p.pnl, true)}</dd></div>
        <div><dt>Komissiya</dt><dd>{money(p.fees)}</dd></div>
        <div><dt>Funding</dt><dd>{money(p.funding, true)}</dd></div>
      </dl>
      {pf.otherFees && <p className="nx-note">BNB bilan to'langan komissiya bu hisobga kirmagan.</p>}
      {!pf.complete && <p className="nx-note">Yozuvlar juda ko'p: Binance tarixining bir qismi olindi, jami to'liq bo'lmasligi mumkin.</p>}
    </section>
  );
}
