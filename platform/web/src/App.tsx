// ApexTrader — Voila ilovasining qobig'i (yuqori panel, sahifalar, pastki menyu, PIN, Liquid Glass) 1:1,
// ichi signal botga moslangan: Signallar · Natijalar · Premium · Profil.
import { SafeMount } from './components/pal/SafeMount';
import { PalWatcher } from './components/pal/PalWatcher';
import { Intro } from './components/Intro';
import { WelcomeBack } from './components/WelcomeBack';
import { InstallPill } from './components/Install';
import { GlassRefraction, useLiquidGlassOn } from './components/LiquidGlass';
import { motionAllowed } from './engine/motion';
import { BoltIcon } from './components/TopBarIcons';
import { Ic } from './components/Icons';
import { type CSSProperties, lazy, memo, Suspense, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useAccount } from './state/account';
import { TabIcon } from './components/TabIcons';
import { CountUp } from './components/CountUp';
import type { TabItem } from './components/TabBar';
import { Signals } from './screens/Signals';
import { reloadAll, useSignals, useStats } from './state/data';
import { FxLayer } from './components/fx/Fx';
import { ClayBubbles, RailNav, useClayScroll } from './components/fx/Clay';
import { MobileHead } from './components/MobileShell';
import { PullToRefresh } from './components/PullToRefresh';
import './components/page-fx.css';
import { Confetti } from './components/Confetti';
import { BurstCheck } from './components/StripeFx';
import { ApexAssistant } from './components/ApexAssistant';

const loaders = {
  Market: () => import('./screens/Market').then((m) => ({ default: m.MarketPage })),
  Stats: () => import('./screens/Stats').then((m) => ({ default: m.StatsPage })),
  Wallet: () => import('./screens/Wallet').then((m) => ({ default: m.WalletPage })),
  Premium: () => import('./screens/Super').then((m) => ({ default: m.SuperPage })),
  Profile: () => import('./screens/Profile').then((m) => ({ default: m.Profile })),
};
const MarketPage = lazy(loaders.Market);
const StatsPage = lazy(loaders.Stats);
const WalletPage = lazy(loaders.Wallet);
const Premium = lazy(loaders.Premium);
const Profile = lazy(loaders.Profile);
if (typeof window !== 'undefined') {
  const idle = (window as Window & { requestIdleCallback?: (f: () => void) => void }).requestIdleCallback ?? ((f: () => void) => setTimeout(f, 1200));
  idle(() => Object.values(loaders).forEach((l) => void l().catch(() => undefined)));
}

function useMedia(q: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(q);
      m.addEventListener('change', cb);
      return () => m.removeEventListener('change', cb);
    },
    () => window.matchMedia(q).matches,
    () => false,
  );
}

const Loading = () => <div className="page-loading" aria-busy="true" />;

type Tab = 'signals' | 'market' | 'stats' | 'wallet' | 'premium' | 'profile';
const TABS: { id: Tab; label: string }[] = [
  { id: 'signals', label: 'Signallar' },
  { id: 'market', label: 'Market' },
  { id: 'wallet', label: 'Balans' },
  { id: 'stats', label: 'Natijalar' },
  { id: 'premium', label: 'Premium' },
  { id: 'profile', label: 'Profil' },
];
const TAB_ITEMS: readonly TabItem<Tab>[] = TABS.map((t) => ({ id: t.id, label: t.label, icon: (on: boolean) => <TabIcon id={t.id} on={on} /> }));

// Pastki menyu: 5 bo'lim — Signallar, Balans, Natijalar, o'ng tomonda Premium va Profil (egasi 2026-12-13).
const NAV_TABS = TAB_ITEMS;

function readTab(): Tab {
  const h = location.hash.replace('#/', '').split('?')[0] as Tab;
  return TABS.some((t) => t.id === h) ? h : 'signals';
}

const PaneBody = memo(function PaneBody({ id, go }: { id: Tab; go: (t: Tab) => void }) {
  return (
    <Suspense fallback={<Loading />}>
      {id === 'signals' && <Signals onPremium={() => go('premium')} />}
      {id === 'market' && <MarketPage />}
      {id === 'stats' && <StatsPage />}
      {id === 'wallet' && <WalletPage />}
      {id === 'premium' && <Premium onStats={() => go('stats')} />}
      {id === 'profile' && <Profile onPremium={() => go('premium')} />}
    </Suspense>
  );
});

/** Tab almashganda ko'rinayotgan bloklar navbatma-navbat prujinadek o'z joyiga tushadi (Voila). */
function morphPaneIn(): (() => void) | undefined {
  if (!motionAllowed() || document.documentElement.classList.contains('lite')) return;
  // Telefonda sahifa butunicha yon tomondan sirpanadi; bloklarning alohida «tushishi» bilan birga qaltirardi.
  if (window.matchMedia('(max-width: 899px)').matches) return;
  const pane = document.querySelector<HTMLElement>('.content > .tab-pane:not([hidden]):not(.pane-out)');
  const root = pane?.firstElementChild as HTMLElement | null;
  if (!pane || !root) return;
  const vh = window.innerHeight;
  let blocks = Array.from(root.children) as HTMLElement[];
  if (blocks.length === 1) blocks = Array.from(blocks[0].children) as HTMLElement[];
  const shown: HTMLElement[] = [];
  for (const el of blocks) {
    const r = el.getBoundingClientRect();
    if (el.matches('[data-no-morph], .modal-back')) continue;
    if (r.height === 0 || r.bottom < 0) continue;
    if (r.top > vh) break;
    shown.push(el);
    if (shown.length >= 5) break;
  }
  shown.forEach((el, i) => {
    el.style.setProperty('--mi', String(i));
    el.classList.add('pane-morph');
  });
  const t = window.setTimeout(() => shown.forEach((el) => el.classList.remove('pane-morph')), 900);
  return () => {
    clearTimeout(t);
    shown.forEach((el) => el.classList.remove('pane-morph'));
  };
}

const Pane = memo(function Pane({ id, on, dir, go, wipe, leaveY }: { id: Tab; on: boolean; dir: 'fwd' | 'back'; go: (t: Tab) => void; wipe?: number; leaveY?: number }) {
  const out = !on && leaveY !== undefined;
  return (
    <div
      className={`tab-pane page-${dir}${on && wipe ? ' pane-in' : ''}${out ? ' pane-out' : ''}`}
      hidden={!on && !out}
      aria-hidden={!on}
      style={out ? ({ '--oy': `${-leaveY}px` } as CSSProperties) : undefined}
    >
      <PaneBody id={id} go={go} />
    </div>
  );
}, (a, b) => a.on === b.on && a.id === b.id && (!b.on || a.dir === b.dir) && a.wipe === b.wipe && a.leaveY === b.leaveY);

// Apex maskoti har sahifada qanday kayfiyatda va nima deydi (kunda bir marta).
const APEX_PAL_PAGES = {
  signals: { mood: 'curious', say: 'Bugungi signallarni birga ko‘rib chiqamiz.' },
  wallet: { mood: 'think', say: 'Balans va to‘ldirish shu yerda.' },
  stats: { mood: 'happy', say: 'Natijalar ochiq: har bir savdo shu yerda.' },
  premium: { mood: 'wink' },
  profile: { mood: 'love' },
} as const;

// Ilova birinchi marta ochilganmi (oldin hech qanday apex.* yozuvi bo'lmagan) — tanishuv sahnasi uchun.
const APEX_FRESH = (() => { try { return !Object.keys(localStorage).some((x) => x.startsWith('apex.')); } catch { return false; } })();

export function App() {
  const palSigs = useSignals();
  const { sync } = useAccount();
  const syncRef = useRef(sync);
  syncRef.current = sync;
  const [refreshAll] = useState(() => () => { reloadAll(); return syncRef.current(); });
  const [tab, setTab] = useState<Tab>(readTab);
  const [visited, setVisited] = useState<Tab[]>(() => [readTab()]);
  const scrolls = useRef<Partial<Record<Tab, number>>>({});
  const [leaving, setLeaving] = useState<{ id: Tab; y: number; n: number } | null>(null);
  const leaveTimer = useRef(0);
  useEffect(() => setVisited((v) => (v.includes(tab) ? v : [...v, tab])), [tab]);
  // Boshqa sahifalarni ham fonda (yashirin) oldindan tayyorlab qo'yamiz: birinchi o'tishda bo'sh ekran lipillamaydi.
  useEffect(() => {
    const all = TAB_ITEMS.map((t) => t.id);
    const id = window.setTimeout(() => setVisited((v) => [...v, ...all.filter((t) => !v.includes(t))]), 1200);
    return () => window.clearTimeout(id);
  }, []);
  // Bo'sh paytda qolgan bo'limlar yashirin chizib qo'yiladi — keyin o'tish bir zumda.
  useEffect(() => {
    const order: Tab[] = ['stats', 'wallet', 'premium', 'profile', 'signals'];
    const idle = (window as Window & { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback ?? ((f: () => void) => window.setTimeout(f, 200));
    let i = 0;
    let timer = 0;
    const step = () => {
      const next = order[i++];
      if (!next) return;
      idle(() => {
        setVisited((v) => (v.includes(next) ? v : [...v, next]));
        timer = window.setTimeout(step, 600);
      }, { timeout: 3000 });
    };
    timer = window.setTimeout(step, 1800);
    return () => clearTimeout(timer);
  }, []);
  const firstPane = useRef(true);
  useLayoutEffect(() => {
    window.scrollTo(0, 0);   // har bo'lim tepadan ochiladi
    if (firstPane.current) {
      firstPane.current = false;
      return;
    }
    return morphPaneIn();
  }, [tab]);
  useEffect(() => {
    const on = () => setTab(readTab());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const wide = useMedia('(min-width: 1180px)');
  const [dir, setDir] = useState<'fwd' | 'back'>('fwd');
  useClayScroll();
  const go = useRef((t: Tab) => void t);
  go.current = (t: Tab) => {
    if (t === tab) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    scrolls.current[tab] = window.scrollY;
    if (motionAllowed() && !document.documentElement.classList.contains('lite') && !window.matchMedia('(max-width: 899px)').matches) {
      const n = (leaving?.n ?? 0) + 1;
      setLeaving({ id: tab, y: window.scrollY, n });
      window.clearTimeout(leaveTimer.current);
      leaveTimer.current = window.setTimeout(() => setLeaving(null), 420);
    }
    const from = TABS.findIndex((x) => x.id === tab);
    const to = TABS.findIndex((x) => x.id === t);
    setDir(to >= from ? 'fwd' : 'back');
    history.replaceState(null, '', `#/${t}`);
    setVisited((v) => (v.includes(t) ? v : [...v, t]));
    setTab(t);
  };
  const [goStable] = useState(() => (t: Tab) => go.current(t));

  return (
    <div className="shell">
      <nav className="sidebar">
        <div className="logo">
          <img src="./apex-mark.svg?v=4" alt="" width={38} height={38} className="logo-cat" style={{ borderRadius: 11 }} /> ApexTrader
        </div>
        {TABS.map((t) => (
          <button key={t.id} type="button" className={`nav-item ${tab === t.id ? 'active' : ''}`} onClick={() => goStable(t.id)}>
            <span className="nav-icon"><TabIcon id={t.id} on={tab === t.id} /></span>
            <span>{t.label}</span>
          </button>
        ))}
      </nav>

      <div className="main">
        <MobileHead onMenu={() => goStable('profile')} onBell={() => goStable('signals')} />
        <div className="content">
          {visited.map((id) => (
            <Pane key={id} id={id} on={id === tab} dir={dir} go={goStable} wipe={id === tab ? leaving?.n : undefined} leaveY={leaving && leaving.id === id && id !== tab ? leaving.y : undefined} />
          ))}
        </div>
      </div>

      {wide && (
        <aside className="rightbar">
          <TopBar onGo={goStable} />
          <SidePanel onGo={goStable} />
        </aside>
      )}

      <FxLayer />
      <PageFx />
      <PremiumCelebrate />
      <RailNav tabs={NAV_TABS} active={tab} onSelect={goStable} />
      <SafeMount>{APEX_FRESH && <Intro app="apex" variant="apex" color="#10B981" name="Apex" desc="Signallar, natijalar va risk hisobini bir joyda ko‘rsatadigan savdo yordamchingiz." lines={["Salom!", "Bugungi signallar tayyor", "Risk hisobini birga qilamiz", "Har savdoda stop bilan"]} note="Futures savdosi yuqori xavfli. Bu moliyaviy maslahat emas." />}</SafeMount>
      <SafeMount><PalWatcher
        kind="blob"
        app="apex"
        pages={APEX_PAL_PAGES}
        watch={() => {
          const sig = palSigs?.signals?.find((x) => !x.closed && Date.now() - x.created < 3 * 3600 * 1000);
          if (sig) return { text: `Yangi signal: ${sig.base} ${sig.side === 'LONG' ? 'LONG' : 'SHORT'}. Ko‘rib chiqamizmi?`, mood: 'shock' };
          return null;
        }}
      /></SafeMount>
      <SafeMount><WelcomeBack app="apex" variant="apex" title="Qaytdingizmi?! Bozor sizni kutyapti" sub={(n) => (n > 1 ? `${n} kun ko‘rinmadingiz. Yangi signallar va natijalar sizni kutmoqda.` : "Kecha ko‘rinmadingiz. Bugungi signallar tayyor.")} /></SafeMount>
      <SafeMount><ApexAssistant onGo={goStable} /></SafeMount>
      <PullToRefresh onRefresh={refreshAll} />
      <ClayBubbles />
    </div>
  );
}

/** Barcha sahifalar orqasida sekin suzuvchi och yashil shakllar (yon menyudagi fon bilan bir xil uslub). */
function PageFx() {
  return (
    <div className="page-fx" aria-hidden="true">
      <i />
      <i />
      <i />
    </div>
  );
}

function useScrolledPast(px: number): boolean {
  const [past, setPast] = useState(() => typeof window !== 'undefined' && window.scrollY > px);
  useEffect(() => {
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setPast((was) => (was ? window.scrollY > px * 0.55 : window.scrollY > px * 1.45)));
    };
    window.addEventListener('scroll', on, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', on);
    };
  }, [px]);
  return past;
}

/** Yuqori panel: logotip, ochiq signallar, haftalik win rate va haftalik PnL. */
function TopBar({ onGo }: { onGo: (t: Tab) => void }) {
  const st = useStats();
  const { premium } = useAccount();
  const compact = useScrolledPast(28);
  const glass = useLiquidGlassOn();
  const wk = st?.periods.week;
  return (
    <header className={`topbar ${compact ? 'compact' : ''} ${glass ? 'lg-on' : ''}`}>
      {glass && <GlassRefraction radius={30} />}
      <button type="button" className="stat flag apex-brand" title="ApexTrader" aria-label="Profil" onClick={() => onGo('profile')}>
        <img src="./apex-mark.svg?v=4" alt="" width={26} height={26} />
        {premium && <span className="apex-pro">PRO</span>}
      </button>
      <span className="topbar-gap" />
      <InstallPill />
      <button type="button" className="stat streak on" title="Ochiq signallar" onClick={() => onGo('signals')}>
        <span className="ico-anim"><BoltIcon /></span> <b><CountUp value={st?.open ?? 0} /></b>
      </button>
      <button type="button" className="stat gems" title="Haftalik win rate" onClick={() => onGo('stats')}>
        <span className="ico-anim apex-ico"><Ic name="target" size={20} /></span> <b><CountUp value={wk?.wr ?? 0} />%</b>
      </button>
      <button type="button" className={`stat heart ${wk && wk.sum < 0 ? 'neg' : 'pos'}`} title="Haftalik natija" onClick={() => onGo('stats')}>
        <span className="ico-anim apex-ico"><Ic name="trophy" size={20} /></span> <b>{wk ? `${wk.sum > 0 ? '+' : ''}${Math.round(wk.sum)}%` : '0%'}</b>
      </button>
    </header>
  );
}

function SidePanel({ onGo }: { onGo: (t: Tab) => void }) {
  const st = useStats();
  const p = st?.periods;
  return (
    <>
      <div className="panel" onClick={() => onGo('stats')}>
        <div className="panel-h">
          <b>Bu hafta</b>
          <span className="link">Natijalar</span>
        </div>
        <div className="panel-row">
          <span className="panel-big">{p ? `${p.week.sum > 0 ? '+' : ''}${p.week.sum}%` : '—'}</span>
          <span className="muted">{p ? `${p.week.n} ta signal · win rate ${p.week.wr}%` : ''}</span>
        </div>
      </div>
      <div className="panel" onClick={() => onGo('premium')}>
        <div className="panel-h">
          <b>Premium signallar</b>
          <span className="link">Ko'rish</span>
        </div>
        <p className="muted">Pullik signallar, 20x, 3 ta Take Profit. Yangi signal Telegram botga darhol keladi.</p>
      </div>
    </>
  );
}

/** Admin to'lovni tasdiqlab Premium yoqilganda — bir marta tabrik: konfetti, belgi, avto-savdo ishga tushdi. */
function PremiumCelebrate() {
  const { premium, loaded, me } = useAccount();
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!loaded || !me.user) return;
    const key = `apex.premiumSeen.${me.user.id}`;
    let seen: string | null = null;
    try {
      seen = localStorage.getItem(key);
    } catch {
      /* e'tiborsiz */
    }
    if (premium && seen !== '1') {
      // Admin hisobi yoki oldindan Premium bo'lganlar uchun tabrik chiqmaydi — faqat yangi tasdiqlanganlar.
      if (seen === '0') setShow(true);
      try {
        localStorage.setItem(key, '1');
      } catch {
        /* e'tiborsiz */
      }
    } else if (!premium && seen === null) {
      try {
        localStorage.setItem(key, '0');
      } catch {
        /* e'tiborsiz */
      }
    }
  }, [premium, loaded, me.user]);
  if (!show) return null;
  return (
    <div className="modal-back prem-cele" onClick={() => setShow(false)}>
      <Confetti count={90} />
      <div className="sheet prem-cele-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="super-badge">PREMIUM</div>
        <BurstCheck label="Tabriklaymiz! Premium yoqildi" />
        <p className="muted">Premium signallar ochildi. Binance ulangan bo'lsa, avto-savdo endi signal chiqishi bilan o'zi pozitsiya ochadi.</p>
        <button type="button" className="btn btn-primary btn-lg" onClick={() => { setShow(false); location.hash = '#/profile'; }}>
          Avto-savdoni ko'rish
        </button>
      </div>
    </div>
  );
}
