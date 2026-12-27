// Profil — shisha (2026-12-26): katta dumaloq avatar, ism, hisob holati, menyu.
// Hisob, Xavfsizlik, Ilova, Fikr va Avto-savdo — har biri alohida ochiladigan oynada (egasi 2026-12-22). Avto-savdo oxirgi qatorda.
import { Folder } from '../components/Folder';
import { Ic } from '../components/Icons';
import { useCallback, useEffect, useState, type ComponentProps } from 'react';
import { useStore } from '../state/store';
import { AccountCard } from '../components/AccountCard';
import { SecurityCenter } from '../components/SecurityCenter';
import { ReviewForm } from '../components/ReviewForm';
import { Ava, AvatarPicker } from '../components/Avatar';
import { accountApi, useAccount } from '../state/account';
import { useBalance } from '../state/data';
import { AuthScreen } from './Auth';
import { LANGUAGES, LANG_EVENT, currentLang, type Lang } from '../i18n';
import { chooseLanguage } from '../i18n/choose';
import { ThemeSetting } from '../components/ThemeSetting';
import { SkinToggle } from '../ui/SkinToggle';
import { useSkin } from '../nx/useSkin';
import { MotionSetting } from '../components/MotionSetting';
import { SoundSetting } from '../components/SoundSetting';
import { AutoTradePanel } from '../nx/Futures';
import { openControl } from './Stats';
import { BnMark } from '../nx/BnMark';
import { ProfileSheet } from '../nx/ProfileSheet';
import { Art3D } from '../nx/Art3D';
import { haptic } from '../engine/tgui';

type Section = 'account' | 'security' | 'app' | 'review' | 'auto';
const MENU: [Section, ComponentProps<typeof Ic>['name'], string, string][] = [
  ['account', 'user', 'Hisob', 'Kirish, Telegram va nazorat'],
  ['security', 'lock', 'Xavfsizlik', 'PIN kod, barmoq izi, faol kirishlar'],
  ['app', 'globe', 'Ilova', "Til, ko'rinish, harakat va ovoz"],
  ['review', 'pencil', 'Fikr qoldirish', 'Ilovaga baho va izoh'],
  ['auto', 'bolt', 'Avto-savdo', "Yoqish, o'chirish va savdo sozlamalari"],
];

/** t.me havolasi: Telegram ichida — Telegram'ning o'zida, brauzerda — yangi oynada. */
function openTg(e: React.MouseEvent<HTMLAnchorElement>) {
  const w = window as unknown as {
    Telegram?: { WebApp?: { initData?: string; openTelegramLink?: (u: string) => void } };
    TelegramWebviewProxy?: { postEvent: (type: string, data: string) => void };
  };
  const tg = w.Telegram?.WebApp;
  const url = new URL(e.currentTarget.href);
  if (tg?.initData && tg.openTelegramLink) {
    e.preventDefault();
    tg.openTelegramLink(url.href);
  } else if (w.TelegramWebviewProxy) {
    // Telegram skripti hali yuklanmagan: WebView oddiy yangi oynani ochmaydi, ilovaning o'z ko'prigi ishlaydi.
    e.preventDefault();
    w.TelegramWebviewProxy.postEvent('web_app_open_tg_link', JSON.stringify({ path_full: url.pathname + url.search }));
  }
}

export function Profile(_: { onPremium?: () => void }) {
  const { me, premium } = useAccount();
  const { state, update } = useStore();
  const bal = useBalance();
  const [picking, setPicking] = useState(false);
  const [auth, setAuth] = useState(false);
  const [open, setOpen] = useState<Section | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const u = me.user;
  const via = u ? (u.provider === 'telegram' ? 'Telegram' : u.provider === 'google' ? 'Google' : 'Email') : null;
  const toFutures = () => {
    location.hash = '#/signals';
    window.setTimeout(() => document.getElementById('nx-futures')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
  };
  return (
    <div className="page profile nx-profile">
      <header className="nx-id">
        <button type="button" className="nx-id-ava" onClick={() => setPicking(true)} aria-label="Avatarni tanlash">
          <Art3D kind="halo" size={168} />
          <Ava value={state.avatar || u?.avatar} name={u?.name} size={104} />
          <span className="nx-id-edit" aria-hidden="true"><Ic name="pencil" size={18} /></span>
        </button>
        <h1>{u?.name ?? 'Mehmon'}</h1>
        <span className="nx-mono">{u ? `${via} orqali kirilgan` : 'Mehmon rejimi'}</span>
        {me.admin && <span className="nx-badges"><span className="nx-badge violet"><Ic name="shield" size={16} /> Admin</span></span>}
      </header>
      {picking && <AvatarPicker value={state.avatar} googlePhoto={u?.avatar} onPick={(v) => update((s) => ({ ...s, avatar: v }))} onClose={() => setPicking(false)} />}

      <div className="nx-card nx-tiles">
        <button type="button" className="nx-tile" onClick={() => (location.hash = '#/wallet')}>
          <span className="nx-tile-ic"><Ic name="crown" size={24} /></span>
          <span className="nx-mono">Tarif</span>
          <b>{u ? (premium ? 'Premium' : 'Free') : '—'}</b>
        </button>
        <div className="nx-tile">
          <span className="nx-tile-ic"><Ic name="bell" size={24} /></span>
          <span className="nx-mono">Telegram</span>
          <b>{me.telegram?.linked ? (me.telegram.notify ? 'Yoqiq' : 'Ulangan') : 'Ulanmagan'}</b>
        </div>
        <button type="button" className="nx-tile" onClick={toFutures}>
          <span className="nx-tile-ic"><BnMark size={30} /></span>
          <span className="nx-mono">Binance</span>
          <b>{bal?.connected ? (bal.testnet ? 'Testnet' : 'Ulangan') : 'Ulanmagan'}</b>
        </button>
      </div>

      <SkinCard />

      <div className="nx-group pf-menu">
        {MENU.map(([k, icon, title, sub]) => (k === 'auto' && !u ? null : (
          <button key={k} type="button" className="nx-group-row" aria-haspopup="dialog" onClick={() => { haptic(); setOpen(k); }}>
            <span className={`nx-row-ic hue-${k}`}><Ic name={icon} size={23} /></span>
            <span className="nx-row-t"><b>{title}</b><small>{sub}</small></span>
            <Ic name="caret" size={20} />
          </button>
        )))}
      </div>

      {open === 'account' && (
        <ProfileSheet title="Hisob" art="key" onClose={close}>
          <div className="nx-group">
            <AccountCard />
            {u && <TelegramSetting />}
            {!u && (
              <button type="button" className="nx-group-row" onClick={() => { close(); setAuth(true); }}>
                <span className="nx-row-ic"><Ic name="user" size={23} /></span>
                <span className="nx-row-t"><b>Kirish yoki ro'yxatdan o'tish</b><small>Telegram, Google yoki email orqali</small></span>
                <Ic name="caret" size={20} />
              </button>
            )}
            {u && (
              <button type="button" className="nx-group-row" onClick={() => { close(); openControl(); }}>
                <span className="nx-row-ic"><Ic name="shield" size={23} /></span>
                <span className="nx-row-t"><b>Nazorat</b><small>Limitlar, nusxa jurnali, kalit holati va xabarlar</small></span>
                <Ic name="caret" size={20} />
              </button>
            )}
            {me.admin && (
              <a className="nx-group-row" href="/admin/dashboard">
                <span className="nx-row-ic"><Ic name="shield" size={23} /></span>
                <span className="nx-row-t"><b>Admin paneli</b><small>Foydalanuvchilar va statistika</small></span>
                <Ic name="caret" size={20} />
              </a>
            )}
          </div>
        </ProfileSheet>
      )}
      {open === 'security' && <ProfileSheet title="Xavfsizlik" art="lock" onClose={close}><div className="nx-group settings"><SecurityCenter /></div></ProfileSheet>}
      {open === 'app' && (
        <ProfileSheet title="Ilova" art="gears" onClose={close}>
          <div className="nx-group settings"><LanguageSetting /><ThemeSetting /><MotionSetting /><SoundSetting /></div>
        </ProfileSheet>
      )}
      {open === 'review' && (
        <ProfileSheet title="Fikr qoldirish" art="star" onClose={close}>
          <div className="nx-group nx-review"><ReviewForm loggedIn={!!u} placeholder="Apexory haqida fikringiz…" /></div>
        </ProfileSheet>
      )}
      {open === 'auto' && u && (
        <ProfileSheet title="Avto-savdo" art="bolt" onClose={close}>
          {bal?.connected ? <div className="nx-profile-at"><AutoTradePanel /></div> : (
            <div className="nx-group">
              <button type="button" className="nx-group-row" onClick={() => { close(); toFutures(); }}>
                <span className="nx-row-ic"><BnMark size={28} /></span>
                <span className="nx-row-t"><b>Binance Futures'ni ulash</b><small>Avto-savdo uchun avval hisobni ulang</small></span>
                <Ic name="caret" size={20} />
              </button>
            </div>
          )}
        </ProfileSheet>
      )}
      <p className="nx-foot">
        Aloqa: <a href="https://t.me/Apexory_bot?start=aloqa" target="_blank" rel="noreferrer" onClick={openTg}>@Apexory_bot</a>
        <br />Futures savdosi yuqori xavfli. Signallar moliyaviy maslahat emas.
        <br /><small data-no-i18n>O'zbekcha ovoz: <a href="https://gapi.uz" target="_blank" rel="noreferrer">Gapiring by Gapi</a>, an adaptation of <a href="https://huggingface.co/kyutai/pocket-tts" target="_blank" rel="noreferrer">Kyutai Pocket TTS</a>, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a></small>
        <span className="nx-foot-links">
          <a href="/legal/terms" target="_blank" rel="noreferrer">Foydalanish shartlari</a>
          <a href="/legal/privacy" target="_blank" rel="noreferrer">Maxfiylik</a>
          <a href="/legal/risk" target="_blank" rel="noreferrer">Xavflar haqida</a>
          <a href={`https://t.me/share/url?url=${encodeURIComponent(`${location.origin}/open`)}&text=Apexory`} target="_blank" rel="noreferrer" onClick={openTg}>Ilovani ulashish</a>
        </span>
      </p>
      {auth && <AuthScreen initial="login" onDone={() => setAuth(false)} onSkip={() => setAuth(false)} />}
    </div>
  );
}

/** Kun va tun: katta shisha tugma. */
function SkinCard() {
  const dark = useSkin() === 'dark';
  return (
    <section className="nx-card rj-card" aria-label="Ko'rinish">
      <span className="nx-row-t"><b>Ko'rinish</b><small>{dark ? 'Tungi rejim' : 'Kunduzgi rejim'}</small></span>
      <SkinToggle />
    </section>
  );
}

/** Telegram: signal xabarlarini yoqish/o'chirish yoki hisobga Telegramni ulash. */
function TelegramSetting() {
  const { me, refresh } = useAccount();
  const t = me.telegram;
  const [wait, setWait] = useState(false);
  const link = async () => {
    const r = await accountApi<{ code?: string; bot?: string }>('auth/telegram/start', { method: 'POST', body: '{}' });
    if (!r.body.code) return;
    const code = r.body.code;
    location.href = `tg://resolve?domain=${r.body.bot}&start=login_${code}`;
    setWait(true);
    const started = Date.now();
    const id = window.setInterval(async () => {
      const c = await accountApi<{ status?: string }>(`auth/telegram/check?code=${encodeURIComponent(code)}`);
      if (c.body.status === 'ok') {
        clearInterval(id);
        await accountApi('auth/telegram', { method: 'POST', body: JSON.stringify({ loginCode: code }) });
        setWait(false);
        await refresh();
      } else if (c.body.status === 'expired' || Date.now() - started > 600_000) {
        clearInterval(id);
        setWait(false);
      }
    }, 2000);
  };
  return (
    <div className="settings">
      {t?.linked ? null : (
        <div className="setting">
          <span><Ic name="bell" size={20} /> Telegramni ulash<br /><small className="muted">{wait ? 'Botda «Tasdiqlash» ni bosing…' : 'Signallar botga darhol keladi'}</small></span>
          <button type="button" className="btn btn-primary small" disabled={wait} onClick={() => void link()}>Ulash</button>
        </div>
      )}
    </div>
  );
}

function LanguageSetting() {
  const [lang, setL] = useState<Lang>(() => currentLang());
  useEffect(() => {
    const on = (e: Event) => setL((e as CustomEvent<Lang>).detail);
    window.addEventListener(LANG_EVENT, on);
    return () => window.removeEventListener(LANG_EVENT, on);
  }, []);
  const cur = LANGUAGES.find((l) => l.id === lang) ?? LANGUAGES[0];
  return (
    <Folder className="setting-folder lang-folder" icon={<Ic name="globe" size={22} />} title="Ilova tili" summary={<span data-no-i18n>{cur.name}</span>}>
      {LANGUAGES.map((l) => (
        <button key={l.id} type="button" role="radio" aria-checked={lang === l.id} className={`lang-chip ${lang === l.id ? 'on' : ''}`} onClick={() => void chooseLanguage(l.id)} data-no-i18n>
          <span className="lang-flag">{l.flag}</span>
          <b>{l.name}</b>
          {lang === l.id && <span className="lang-tick"><Ic name="check" size={20} /></span>}
        </button>
      ))}
    </Folder>
  );
}
