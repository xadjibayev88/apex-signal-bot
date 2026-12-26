// Apexory qobig'i: sahifalar, pastki menyu (Dock), AI, chat, tortib yangilash. Ko'rinishi — ui/ papkasida («Aurora shisha», egasi 2026-12-26).
import { lazy, memo, Suspense, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Ic, type IconName } from './components/Icons';
import { useAccount } from './state/account';
import { RollNum } from './components/fx60/RollNumber';
import { Signals } from './screens/Signals';
import { reloadAll, useStats } from './state/data';
import { PullToRefresh } from './components/PullToRefresh';
import { useTelegramChrome } from './engine/tgui';
import { Dock, AI_EVENT, type DockItem } from './nx/Dock';
import { CopyWizardHost } from './nx/CopyWizard';
import { Chat, ChatButton, CHAT_EVENT } from './nx/Chat';
import { loadVoice, VOICE_EVENT, type VoiceOpen } from './voice/open';
import { PaneGuard } from './nx/PaneGuard';
import { whenCalm } from './engine/calm';

const WARM_GAP_MS = 250;

const loaders = {
  Market: () => import('./screens/Market').then((m) => ({ default: m.MarketPage })),
  Stats: () => import('./screens/Stats').then((m) => ({ default: m.StatsPage })),
  Wallet: () => import('./screens/Wallet').then((m) => ({ default: m.WalletPage })),
  Profile: () => import('./screens/Profile').then((m) => ({ default: m.Profile })),
};
const ApexAI = lazy(() => import('./nx/ApexAI').then((m) => ({ default: m.ApexAI })));
const VoiceScene = lazy(loadVoice);
const CalcSheet = lazy(() => import('./screens/SignalTools').then((m) => ({ default: m.CalcSheet })));
const MarketPage = lazy(loaders.Market);
const StatsPage = lazy(loaders.Stats);
const WalletPage = lazy(loaders.Wallet);
const Profile = lazy(loaders.Profile);
whenCalm(() => [...Object.values(loaders), loadVoice].forEach((l) => void l().catch(() => undefined)));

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
type Tab = 'signals' | 'market' | 'stats' | 'wallet' | 'profile';
const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'signals', label: 'Signallar', icon: 'signal' },
  { id: 'market', label: 'Market', icon: 'market' },
  { id: 'wallet', label: 'Balans', icon: 'wallet' },
  { id: 'stats', label: 'Natijalar', icon: 'bars' },
  { id: 'profile', label: 'Profil', icon: 'user' },
];
// Pastki menyuda 4 bo'lim; Market bosh sahifa tepasidagi tugmadan ochiladi (#/market). Premium yo'q: hammasi bepul (egasi 2026-12-19).
const NAV_TABS: DockItem<Tab>[] = TABS.filter((t) => t.id !== 'market').map((t) => (t.id === 'signals' ? { ...t, label: 'Asosiy' } : t));

function readTab(): Tab {
  const h = location.hash.replace('#/', '').split('?')[0] as Tab;
  return TABS.some((t) => t.id === h) ? h : 'signals';
}

const PaneBody = memo(function PaneBody({ id, go }: { id: Tab; go: (t: Tab) => void }) {
  return (
    <PaneGuard><Suspense fallback={<Loading />}>
      {id === 'signals' && <Signals onPremium={() => go('wallet')} />}
      {id === 'market' && <MarketPage />}
      {id === 'stats' && <StatsPage />}
      {id === 'wallet' && <WalletPage />}
      {id === 'profile' && <Profile onPremium={() => go('wallet')} />}
    </Suspense></PaneGuard>
  );
});

/** Yashirin sahifa o'chirilmaydi. Yangi sahifa bloklari menyu yo'nalishidan sirg'alib keladi (ui/shell.css); birinchi ochilishda — harakatsiz. */
const Pane = memo(function Pane({ id, on, dir, go }: { id: Tab; on: boolean; dir: Dir; go: (t: Tab) => void }) {
  return (
    <div className={`tab-pane ${dir ? `go ${dir}` : ''}`} hidden={!on} aria-hidden={!on}>
      <PaneBody id={id} go={go} />
    </div>
  );
}, (a, b) => a.on === b.on && a.id === b.id && (!b.on || a.dir === b.dir));

export function App() {
  const { sync } = useAccount();
  const syncRef = useRef(sync);
  syncRef.current = sync;
  const [refreshAll] = useState(() => () => { void syncRef.current(); return reloadAll(); });
  const openRef = useRef<(t: Tab) => void>(() => {});
  const [tab, setTab] = useState<Tab>(readTab);
  const [visited, setVisited] = useState<Tab[]>(() => [readTab()]);
  useEffect(() => setVisited((v) => (v.includes(tab) ? v : [...v, tab])), [tab]);
  // Birinchi ekran tinchigach qolgan bo'limlar bittalab, yashirin chizib qo'yiladi — keyin o'tish bir zumda, bo'sh ekran lipillamaydi.
  useEffect(() => {
    let timer = 0;
    let gone = false;
    const rest = TABS.map((t) => t.id);
    const step = () => {
      const next = rest.shift();
      if (!next || gone) return;
      setVisited((v) => (v.includes(next) ? v : [...v, next]));
      timer = window.setTimeout(step, WARM_GAP_MS);
    };
    whenCalm(step);
    return () => { gone = true; window.clearTimeout(timer); };
  }, []);
  useLayoutEffect(() => { window.scrollTo(0, 0); document.documentElement.dataset.tab = tab; }, [tab]);   // har bo'lim tepadan ochiladi, fon sekin suriladi
  useEffect(() => {
    const on = () => openRef.current(readTab());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const wide = useMedia('(min-width: 1180px)');
  const [dir, setDir] = useState<Dir>('');
  const [navTab, setNavTab] = useState<Tab>(tab);
  useEffect(() => setNavTab(tab), [tab]);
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
  const [voice, setVoice] = useState<VoiceOpen | null>(null);
  useEffect(() => {
    const on = (e: Event) => { setVoice((v) => v ?? (e as CustomEvent<VoiceOpen>).detail); setAi(false); };
    window.addEventListener(VOICE_EVENT, on);
    return () => window.removeEventListener(VOICE_EVENT, on);
  }, []);
  const [closeVoice] = useState(() => () => setVoice(null));
  const [voiceToText] = useState(() => () => { setVoice(null); setAi(true); });
  const [calc, setCalc] = useState(false);
  const [chat, setChat] = useState(false);
  const [openChat] = useState(() => () => setChat(true));
  const [closeChat] = useState(() => () => setChat(false));
  useEffect(() => {
    window.addEventListener(CHAT_EVENT, openChat);
    return () => window.removeEventListener(CHAT_EVENT, openChat);
  }, [openChat]);
  useLayoutEffect(() => { // AI yoki chat ochilsa menyu pastga cho'kadi, fon yaqinlashadi
    const d = document.documentElement.dataset;
    if (ai || chat || voice) d.over = chat ? 'chat' : 'ai'; else delete d.over;
  }, [ai, chat, voice]);
  useTelegramChrome(ai || chat || !!voice || tab !== 'signals', () => (!window.dispatchEvent(new Event('apex:back', { cancelable: true })) ? undefined : voice ? setVoice(null) : ai ? setAi(false) : chat ? setChat(false) : goStable('signals')));

  return (
    <div className="shell">
      <nav className="sidebar" aria-label="Bo'limlar">
        <span className="logo"><img src="./apex-mark.svg?v=5" alt="" width={40} height={40} /> Apexory</span>
        {TABS.map((t) => (
          <button key={t.id} type="button" className={`nav-item ${navTab === t.id ? 'on' : ''}`} aria-current={navTab === t.id ? 'page' : undefined} onClick={() => goStable(t.id)}>
            <Ic name={t.icon} size={24} /><span>{t.label}</span>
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
          <SidePanel onGo={goStable} />
        </aside>
      )}

      <CopyWizardHost />
      <Dock items={NAV_TABS} active={navTab} onSelect={goStable} aiOpen={ai || !!voice} />
      {voice && (
        <Suspense fallback={null}>
          <VoiceScene from={voice} onClose={closeVoice} onText={voiceToText} onGo={(p) => { setVoice(null); if (p === 'calc') setCalc(true); else if (p === 'chat') setChat(true); else goStable(p); }} />
        </Suspense>
      )}
      {calc && <Suspense fallback={null}><CalcSheet onClose={() => setCalc(false)} /></Suspense>}
      {ai && (
        <Suspense fallback={null}>
          <ApexAI onClose={closeAi} onGo={(t) => goStable(t === 'premium' ? 'wallet' : (t as Tab))} />
        </Suspense>
      )}
      <ChatButton onOpen={openChat} open={chat} home={navTab === 'signals'} />
      {chat && <Chat onClose={closeChat} />}
      <PullToRefresh onRefresh={refreshAll} />
    </div>
  );
}

/** Keng ekranda o'ngdagi ustun: haftalik natija va ochiq signallar. */
function SidePanel({ onGo }: { onGo: (t: Tab) => void }) {
  const st = useStats();
  const wk = st?.periods.week;
  return (
    <>
      <button type="button" className="panel" onClick={() => onGo('stats')}>
        <span className="panel-h"><b>Bu hafta</b><Ic name="caret" size={18} /></span>
        <span className={`panel-big ${wk ? (wk.sum > 0 ? 'pos' : wk.sum < 0 ? 'neg' : '') : ''}`}>{wk ? <RollNum text={`${wk.sum > 0 ? '+' : wk.sum < 0 ? '−' : ''}${Math.abs(wk.sum)}%`} from0 /> : '—'}</span>
        <span className="muted">{wk ? `${wk.n} ta signal · win rate ${wk.wr}%` : ''}</span>
      </button>
      <button type="button" className="panel" onClick={() => onGo('signals')}>
        <span className="panel-h"><b>Ochiq signallar</b><Ic name="caret" size={18} /></span>
        <span className="panel-big"><RollNum text={String(st?.open ?? 0)} from0 /></span>
      </button>
    </>
  );
}
