// Bosh sahifa (egasi 2026-12-22, «faqat Binance futures va signallar»): sarlavha, Binance Futures hisobi
// (balans yoki ulash kartasi; avto-savdo tugmasi Profil oxirida, pozitsiyalar ro'yxati egasi so'rovi bilan olib tashlandi) — undan keyin Signals ekrani signallar ro'yxatini chiqaradi.
// Ilova balansi, natijalar egri chizig'i va Market havolasi bosh sahifadan olindi: Market — sarlavhadagi tugma,
// Virtual hisob (egasi 2026-12-22) — nx/Virtual.tsx: Binance ulanmagan bo'lsa birinchi, ulangan bo'lsa ikkinchi karta.
// natijalar — «Natijalar» bo'limi, balans — «Balans» bo'limi. Hamma raqam haqiqiy (/api/balance), soxta raqam yo'q.
import { memo, useState } from 'react';
import { useAccount } from '../state/account';
import { useBalance } from '../state/data';
import { ConnectCard } from '../nx/Futures';
import { FuturesHero } from '../nx/Portfolio';
import { VirtualCard } from '../nx/Virtual';
import { ModeStrip } from '../nx/ModeStrip';
import { Art3D } from '../nx/Art3D';
import { ChatEntry } from '../nx/Chat';
import { Ic } from './Icons';

type Tx = { kind: 'deposit' | 'withdraw' | 'pnl'; amount: number; status: string; created: number };
let shown = false; // kirish harakati bir marta

/** Bugun (qurilma vaqti bo'yicha) yozilgan haqiqiy savdo natijalari yig'indisi. */
export function todayPnl(history: Tx[] | undefined, now = new Date()): number | null {
  if (!history) return null;
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return history.filter((x) => x.kind === 'pnl' && x.status !== 'rejected' && x.created >= start).reduce((s, x) => s + x.amount, 0);
}

export const Dashboard = memo(function Dashboard() {
  const { me } = useAccount();
  const bal = useBalance();
  const [first] = useState(() => { const f = !shown; shown = true; return f; });
  const user = !!me.user;
  const firstName = (me.user?.name ?? '').split(' ')[0];

  return (
    <section className={`nx-home ${first ? 'nx-first' : ''}`} aria-label="Asosiy">
      <header className="nx-top">
        <img src="./apex-mark.svg?v=4" alt="" width={36} height={36} className="nx-top-mark" />
        <span className="nx-top-t">
          <small className="nx-mono">{user ? 'Xush kelibsiz' : 'Futures signallari'}</small>
          <b>{user && firstName ? firstName : 'ApexTrader'}</b>
        </span>
        <a className="nx-icon-btn nx-top-mk" href="#/market" aria-label="Kripto bozor (Market)"><Ic name="market" size={19} /></a>
        {user && <ChatEntry />}
      </header>
      <ModeStrip />

      {!user ? (
        <section className="nx-aurora nx-lux nx-guest" aria-label="Binance Futures">
          <Art3D kind="candles" size={150} light className="nx-hero-art" />
          <h2>Signal chiqadi —<br />bot o'zi savdo qiladi</h2>
          <p>Kiring, Binance Futures kalitini ulang va avto-savdoni o'zingiz yoqing. Pul yechish ruxsati kerak emas.</p>
          <a className="nx-btn" href="#/profile">
            <span>Kirish va boshlash</span>
            <span className="nx-btn-ic"><Ic name="arrow" size={18} /></span>
          </a>
        </section>
      ) : !bal ? (
        <div className="nx-card nx-skel-card" aria-busy="true" />
      ) : bal.connected ? (
        <><FuturesHero b={bal} /><VirtualCard /></>
      ) : (
        <><VirtualCard /><ConnectCard /></>
      )}
    </section>
  );
});
