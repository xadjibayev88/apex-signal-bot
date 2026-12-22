// ApexTrader — Voila ilovasining qobig'i (yuqori panel, sahifalar, pastki menyu, PIN, Liquid Glass) 1:1,
// ichi signal botga moslangan: Signallar · Natijalar · Premium · Profil.
import { GlassRefraction, useLiquidGlassOn } from './components/LiquidGlass';
import { BoltIcon } from './components/TopBarIcons';
import { Ic } from './components/Icons';
import { lazy, memo, Suspense, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useAccount } from './state/account';
import { TabIcon } from './components/TabIcons';
import { CountUp } from './components/CountUp';
import type { TabItem } from './components/TabBar';
import { Signals } from './screens/Signals';
import { reloadAll, useStats } from './state/data';
import { FxLayer } from './components/fx/Fx';
import { ClayBubbles, useClayScroll } from './components/fx/Clay';
import { PullToRefresh } from './components/PullToRefresh';
import { useTelegramChrome } from './engine/tgui';
import { Dock, AI_EVENT } from './nx/Dock';
import { CopyWizardHost } from './nx/CopyWizard';
import { Scene3D } from './nx/Scene3D';
import { Chat, ChatButton, CHAT_EVENT } from './nx/Chat';
import './components/page-fx.css';

const loaders = {
  Market: () => import('./screens/Market').then((m) => ({ default: m.MarketPage })),
  Stats: () => import('./screens/Stats').then((m) => ({ default: m.StatsPage })),
  Wallet: () => import('./screens/Wallet').then((m) => ({ default: m.WalletPage })),
  Premium: () => import('./screens/Super').then((m) => ({ default: m.SuperPage })),
  Profile: () => import('./screens/Profile').then((m) => ({ default: m.Profile })),
};
const ApexAI = lazy(() => import('./nx/ApexAI').then((m) => ({ default: m.ApexAI })));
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

type Dir = '' | 'fwd' | 'back';
type Tab = 'signals' | 'market' | 'stats' | 'wallet' | 'premium' | 'profile';
const TABS: { id: Tab; label: string }[] = [
  { id: 'signals', label: 'Signallar' },
  { id: 'market', label: 'Market' },
  { id: 'wallet', label: 'Balans' },
  { id: 'stats', label: 'Natijalar' },
  { id: 'profile', label: 'Profil' },
];
const TAB_ITEMS: readonly TabItem<Tab>[] = TABS.map((t) => ({ id: t.id, label: t.label, icon: (on: boolean) => <TabIcon id={t.id} on={on} /> }));

// Pastki menyu: Signallar, Market, Balans, Natijalar, Profil. Premium olib tashlandi — hammasi bepul (egasi 2026-12-19).
// Aurora Obscura (2026-12-21): pastki menyuda 4 ta asosiy bo'lim; Market bosh sahifadagi havola orqali ochiladi (#/market).
// Aurora Obsidian (2026-12-22): yangi «Dock» — 4 bo'lim nomi bilan + o'rtada Apex AI.
const DOCK_LABEL: Partial<Record<Tab, string>> = { signals: 'Asosiy', wallet: 'Balans', stats: 'Natijalar', profile: 'Profil' };
const NAV_TABS = TAB_ITEMS.filter((t) => t.id !== 'market').map((t) => ({ ...t, label: DOCK_LABEL[t.id] ?? t.label }));

function readTab(): Tab {
  const h = location.hash.replace('#/', '').split('?')[0] as Tab;
  return TABS.some((t) => t.id === h) ? h : 'signals';
}

const PaneBody = memo(function PaneBody({ id, go }: { id: Tab; go: (t: Tab) => void }) {
  return (
    <Suspense fallback={<Loading />}>
      {id === 'signals' && <Signals onPremium={() => go('wallet')} />}
      {id === 'market' && <MarketPage />}
      {id === 'stats' && <StatsPage />}
      {id === 'wallet' && <WalletPage />}
      {id === 'premium' && <Premium onStats={() => go('stats')} />}
      {id === 'profile' && <Profile onPremium={() => go('wallet')} />}
    </Suspense>
  );
});

/** Yashirin sahifa o'chirilmaydi. Yangi sahifa menyu yo'nalishi bo'yicha sirpanib kiradi (nx/page.css); birinchi ochilishda — harakatsiz. */
const Pane = memo(function Pane({ id, on, dir, go }: { id: Tab; on: boolean; dir: Dir; go: (t: Tab) => void }) {
  return (
    <div className={`tab-pane ${dir ? `go ${dir}` : ''}`} hidden={!on} aria-hidden={!on}>
      <PaneBody id={id} go={go} />
    </div>
  );
}, (a, b) => a.on === b.on && a.id === b.id && (!b.on || a.dir === b.dir));

/** 3D fon sahifa joyiga tushgach almashadi: og'ir rasmlar o'tish paytida chizilmaydi. */
function useSettled<T>(v: T, ms: number): T {
  const [s, setS] = useState(v);
  useEffect(() => {
    const t = window.setTimeout(() => setS(v), ms);
    return () => clearTimeout(t);
  }, [v, ms]);
  return s;
}

export function App() {
  const { sync } = useAccount();
  const syncRef = useRef(sync);
  syncRef.current = sync;
  const [refreshAll] = useState(() => () => { void syncRef.current(); return reloadAll(); });
  const openRef = useRef<(t: Tab) => void>(() => {});
  const [tab, setTab] = useState<Tab>(readTab);
  const [visited, setVisited] = useState<Tab[]>(() => [readTab()]);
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
  useLayoutEffect(() => { window.scrollTo(0, 0); }, [tab]);   // har bo'lim tepadan ochiladi
  useEffect(() => {
    const on = () => openRef.current(readTab());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const wide = useMedia('(min-width: 1180px)');
  const [dir, setDir] = useState<Dir>('');
  const [navTab, setNavTab] = useState<Tab>(tab);
  useEffect(() => setNavTab(tab), [tab]);
  useClayScroll();
  const pending = useRef(0);
  useEffect(() => () => cancelAnimationFrame(pending.current), []);
  const go = useRef((t: Tab) => void t);
  go.current = (t: Tab) => {
    cancelAnimationFrame(pending.current);
    if (t === tab) {
      setNavTab(t);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    // Avval menyu yonadi, keyin sahifa almashadi: og'ir sahifa chizilayotganda ham tugma darhol javob beradi.
    // Ketma-ket bosilsa — faqat oxirgi tanlov ochiladi.
    setNavTab(t);
    pending.current = requestAnimationFrame(() => {
      pending.current = requestAnimationFrame(() => {
        history.replaceState(null, '', `#/${t}`);
        window.dispatchEvent(new Event('tab:change'));
        openRef.current(t);
      });
    });
  };
  const open = (t: Tab) => {
    const from = TABS.findIndex((x) => x.id === tab);
    const to = TABS.findIndex((x) => x.id === t);
    setDir(to >= from ? 'fwd' : 'back');
    setVisited((v) => (v.includes(t) ? v : [...v, t]));
    setNavTab(t);
    setTab(t);
  };
  openRef.current = open;
  const [goStable] = useState(() => (t: Tab) => go.current(t));
  const [ai, setAi] = useState(false);
  useEffect(() => {
    const on = () => setAi(true);
    window.addEventListener(AI_EVENT, on);
    return () => window.removeEventListener(AI_EVENT, on);
  }, []);
  const [closeAi] = useState(() => () => setAi(false));
  const [chat, setChat] = useState(false);
  const [openChat] = useState(() => () => setChat(true));
  const [closeChat] = useState(() => () => setChat(false));
  useEffect(() => {
    window.addEventListener(CHAT_EVENT, openChat);
    return () => window.removeEventListener(CHAT_EVENT, openChat);
  }, [openChat]);
  const scene = useSettled(tab, 340);
  useTelegramChrome(ai || chat || tab !== 'signals', () => (!window.dispatchEvent(new Event('apex:back', { cancelable: true })) ? undefined : ai ? setAi(false) : chat ? setChat(false) : goStable('signals')));

  return (
    <div className="shell">
      <nav className="sidebar">
        <div className="logo">
          <img src="./apex-mark.svg?v=4" alt="" width={38} height={38} className="logo-cat" style={{ borderRadius: 11 }} /> ApexTrader
        </div>
        {TABS.map((t) => (
          <button key={t.id} type="button" className={`nav-item ${navTab === t.id ? 'active' : ''}`} onClick={() => goStable(t.id)}>
            <span className="nav-icon"><TabIcon id={t.id} on={navTab === t.id} /></span>
            <span>{t.label}</span>
          </button>
        ))}
      </nav>

      <div className="main">
        <div className="content">
          {visited.map((id) => (
            <Pane key={id} id={id} on={id === tab} dir={dir} go={goStable} />
          ))}
        </div>
      </div>

      {wide && (
        <aside className="rightbar">
          <TopBar onGo={goStable} />
          <SidePanel onGo={goStable} />
        </aside>
      )}

      <Scene3D tab={scene} />
      <FxLayer />
      <PageFx />
      <CopyWizardHost />
      <Dock items={NAV_TABS} active={navTab} onSelect={goStable} aiOpen={ai} />
      {ai && (
        <Suspense fallback={null}>
          <ApexAI onClose={closeAi} onGo={(t) => goStable(t as Tab)} />
        </Suspense>
      )}
      <ChatButton onOpen={openChat} open={chat} />
      {chat && <Chat onClose={closeChat} />}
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
  const compact = useScrolledPast(28);
  const glass = useLiquidGlassOn();
  const wk = st?.periods.week;
  return (
    <header className={`topbar ${compact ? 'compact' : ''} ${glass ? 'lg-on' : ''}`}>
      {glass && <GlassRefraction radius={30} />}
      <button type="button" className="stat flag apex-brand" title="ApexTrader" aria-label="Profil" onClick={() => onGo('profile')}>
        <img src="./apex-mark.svg?v=4" alt="" width={26} height={26} />
      </button>
      <span className="topbar-gap" />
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
    </>
  );
}

