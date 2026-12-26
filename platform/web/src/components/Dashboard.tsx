// Bosh sahifa (egasi 2026-12-22, «faqat Binance futures va signallar»): sarlavha, Binance Futures hisobi
// (balans yoki ulash kartasi; avto-savdo tugmasi Profil oxirida, pozitsiyalar ro'yxati egasi so'rovi bilan olib tashlandi) — undan keyin Signals ekrani signallar ro'yxatini chiqaradi.
// Ilova balansi, natijalar egri chizig'i va Market havolasi bosh sahifadan olindi: Market — sarlavhadagi tugma,
// Virtual hisob (egasi 2026-12-22) — nx/Virtual.tsx: Binance ulanmagan bo'lsa birinchi, ulangan bo'lsa ikkinchi karta.
// natijalar — «Natijalar» bo'limi, balans — «Balans» bo'limi. Hamma raqam haqiqiy (/api/balance), soxta raqam yo'q.
import { memo, useRef, useState, type CSSProperties } from 'react';
import { useKeep } from '../engine/keep';
import { useAccount } from '../state/account';
import { useBalance } from '../state/data';
import { ConnectCard } from '../nx/Futures';
import { FuturesHero } from '../nx/Portfolio';
import { VirtualCard } from '../nx/Virtual';
import { ModeStrip } from '../nx/ModeStrip';
import { Art3D } from '../nx/Art3D';
import { ChatEntry } from '../nx/Chat';
import { Ic } from './Icons';
import { Ava } from './Avatar';
import { useStore } from '../state/store';

type Tx = { kind: 'deposit' | 'withdraw' | 'pnl'; amount: number; status: string; created: number };
let shown = false; // kirish harakati bir marta

/** Bugun (qurilma vaqti bo'yicha) yozilgan haqiqiy savdo natijalari yig'indisi. */
export function todayPnl(history: Tx[] | undefined, now = new Date()): number | null {
  if (!history) return null;
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return history.filter((x) => x.kind === 'pnl' && x.status !== 'rejected' && x.created >= start).reduce((s, x) => s + x.amount, 0);
}

export const Dashboard = memo(function Dashboard() {
  const { me, loaded } = useAccount();
  const { state } = useStore();
  const bal = useBalance();
  const [first] = useState(() => { const f = !shown; shown = true; return f; });
  const user = !!me.user;
  const firstName = (me.user?.name ?? '').split(' ')[0];
  const lead = useRef<HTMLDivElement>(null);
  const kept = useKeep('lead', lead, user && !!bal, loaded && !user);
  const guest = !user && (loaded || !kept); // hisob holati kelguncha kirgan odamga mehmon sahifasi ko'rinmasin

  return (
    <section className={`nx-home ${first ? 'nx-first' : ''}`} aria-label="Asosiy">
      <header className="nx-top">
        <a className="hd-who" href="#/profile" title="Profil">
          {user ? <Ava value={state.avatar || me.user?.avatar} name={firstName} size={40} /> : <img src="./apex-mark.svg?v=5" alt="" width={40} height={40} />}
          <b data-no-i18n>{user && firstName ? firstName : 'Apexory'}</b>
        </a>
        {user && <Art3D kind="signal" size={82} className="hd-art" />}
        <span className="hd-acts">
          <a className="hd-ib" href="#/market" aria-label="Kripto bozor (Market)"><Ic name="market" size={25} /></a>
          {user && <ChatEntry />}
        </span>
      </header>

      {guest ? (<>
        <ModeStrip />
        <section className="nx-guest" aria-label="Binance Futures">
          <Art3D kind="candles" size={210} />
          <h1>Signal chiqadi, bot o'zi savdo qiladi</h1>
          <p>Kiring, Binance Futures kalitini ulang va avto-savdoni o'zingiz yoqing. Pul yechish ruxsati kerak emas.</p>
          <a className="nx-btn" href="#/profile">
            <span>Kirish va boshlash</span>
            <span className="nx-btn-ic"><Ic name="arrow" size={18} /></span>
          </a>
        </section>
      </>) : (
        <div className="nx-lead" ref={lead} style={{ '--lead': `${kept}px` } as CSSProperties}>
          <ModeStrip />
          {!bal ? <div className="nx-card nx-skel-card" aria-busy="true" /> : bal.connected ? <><FuturesHero b={bal} /><VirtualCard /></> : <><VirtualCard /><ConnectCard /></>}
        </div>
      )}
    </section>
  );
});
