// Profil (Aurora Obsidian, 2026-12-22): ixcham shaxs bloki, hisob holati plitalari, guruhlangan sozlamalar.
// Binance futures bosh sahifada; avto-savdoni yoqish/o'chirish — Profil oxirida (egasi 2026-12-22). Ko'rinish almashtirgichi olib tashlandi — bitta mavzu.
import { Folder } from '../components/Folder';
import { Ic } from '../components/Icons';
import { FingerIcon, PinSetupSheet } from '../components/PinLock';
import { bioAvailable, bioEnabled, bioLabel, disableBio, enableBio } from '../engine/biometric';
import { clearPin, hasPin, setPin, verifyPin } from '../engine/applock';
import { useEffect, useState } from 'react';
import { useStore } from '../state/store';
import { AccountCard } from '../components/AccountCard';
import { ReviewForm } from '../components/ReviewForm';
import { Avatar, AvatarPicker } from '../components/Avatar';
import { accountApi, useAccount } from '../state/account';
import { useBalance } from '../state/data';
import { AuthScreen } from './Auth';
import { LANGUAGES, LANG_EVENT, currentLang, type Lang } from '../i18n';
import { chooseLanguage } from '../i18n/choose';
import { MotionSetting } from '../components/MotionSetting';
import { AutoTradePanel } from '../nx/Futures';

/** t.me havolasi: Telegram ichida — Telegram'ning o'zida, brauzerda — yangi oynada. */
function openTg(e: React.MouseEvent<HTMLAnchorElement>) {
  const tg = (window as unknown as { Telegram?: { WebApp?: { initData?: string; openTelegramLink?: (u: string) => void } } }).Telegram?.WebApp;
  if (tg?.initData && tg.openTelegramLink) {
    e.preventDefault();
    tg.openTelegramLink(e.currentTarget.href);
  }
}

export function Profile(_: { onPremium?: () => void }) {
  const { me, premium } = useAccount();
  const { state, update } = useStore();
  const bal = useBalance();
  const [picking, setPicking] = useState(false);
  const [auth, setAuth] = useState(false);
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
          <Avatar value={state.avatar || u?.avatar || '📈'} size={64} />
          <span className="nx-id-edit" aria-hidden="true"><Ic name="pencil" size={12} /></span>
        </button>
        <div className="nx-id-t">
          <span className="nx-mono">{u ? `${via} orqali kirilgan` : 'Mehmon rejimi'}</span>
          <h1>{u?.name ?? 'Mehmon'}</h1>
          <div className="nx-badges">
            {me.admin && <span className="nx-badge violet"><Ic name="shield" size={12} /> Admin</span>}
            {u && <span className={`nx-badge ${premium ? 'mint' : ''}`}><Ic name="crown" size={12} /> {premium ? 'Premium' : 'Free'}</span>}
            {me.telegram?.linked && <span className="nx-badge cyan">✈ Telegram</span>}
          </div>
        </div>
      </header>
      {picking && <AvatarPicker value={state.avatar} googlePhoto={u?.avatar} onPick={(v) => update((s) => ({ ...s, avatar: v }))} onClose={() => setPicking(false)} />}

      <div className="nx-tiles">
        <button type="button" className="nx-tile" onClick={() => (location.hash = '#/wallet')}>
          <span className="nx-tile-ic mint"><Ic name="crown" size={18} /></span>
          <span className="nx-mono">Tarif</span>
          <b>{u ? (premium ? 'Premium' : 'Free') : '—'}</b>
        </button>
        <div className="nx-tile">
          <span className="nx-tile-ic cyan"><Ic name="bell" size={18} /></span>
          <span className="nx-mono">Telegram</span>
          <b>{me.telegram?.linked ? (me.telegram.notify ? 'Yoqiq' : 'Ulangan') : 'Ulanmagan'}</b>
        </div>
        <button type="button" className="nx-tile" onClick={toFutures}>
          <span className="nx-tile-ic violet"><span aria-hidden="true">◆</span></span>
          <span className="nx-mono">Binance</span>
          <b>{bal?.connected ? (bal.testnet ? 'Testnet' : 'Ulangan') : 'Ulanmagan'}</b>
        </button>
      </div>

      <h2 className="nx-group-t">Hisob</h2>
      <div className="nx-group">
        <AccountCard />
        {u && <TelegramSetting />}
        {u && !bal?.connected && (
          <button type="button" className="nx-group-row" onClick={toFutures}>
            <span className="nx-row-ic"><span aria-hidden="true">◆</span></span>
            <span className="nx-row-t"><b>Binance Futures'ni ulash</b><small>Balans — Asosiy sahifada, avto-savdo — shu sahifa oxirida</small></span>
            <Ic name="arrow" size={16} />
          </button>
        )}
        {!u && (
          <button type="button" className="nx-group-row" onClick={() => setAuth(true)}>
            <span className="nx-row-ic"><Ic name="user" size={18} /></span>
            <span className="nx-row-t"><b>Kirish yoki ro'yxatdan o'tish</b><small>Telegram, Google yoki email orqali</small></span>
            <Ic name="arrow" size={16} />
          </button>
        )}
        {me.admin && (
          <a className="nx-group-row" href="/admin/dashboard">
            <span className="nx-row-ic"><Ic name="shield" size={18} /></span>
            <span className="nx-row-t"><b>Admin paneli</b><small>Foydalanuvchilar va statistika</small></span>
            <Ic name="arrow" size={16} />
          </a>
        )}
      </div>

      <h2 className="nx-group-t">Ilova</h2>
      <div className="nx-group settings">
        <LanguageSetting />
        <MotionSetting />
      </div>

      <h2 className="nx-group-t">Xavfsizlik</h2>
      <div className="nx-group settings">
        <PinSetting />
      </div>

      <h2 className="nx-group-t">Fikringiz</h2>
      <div className="nx-group nx-review">
        <ReviewForm loggedIn={!!u} placeholder="ApexTrader haqida fikringiz…" />
      </div>

      {u && bal?.connected && (
        <>
          <h2 className="nx-group-t">Avto-savdo</h2>
          <div className="nx-profile-at"><AutoTradePanel /></div>
        </>
      )}
      <p className="nx-foot">
        Aloqa: <a href="https://t.me/ApexTrade_Uz_bot?start=aloqa" target="_blank" rel="noreferrer" onClick={openTg}>@ApexTrade_Uz_bot</a>
        <br />Futures savdosi yuqori xavfli. Signallar moliyaviy maslahat emas.
      </p>
      {auth && <AuthScreen initial="login" onDone={() => setAuth(false)} onSkip={() => setAuth(false)} />}
    </div>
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
          <span><Ic name="bell" size={18} /> Telegramni ulash<br /><small className="muted">{wait ? 'Botda «Tasdiqlash» ni bosing…' : 'Signallar botga darhol keladi'}</small></span>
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
    <Folder className="setting-folder lang-folder" icon={<Ic name="globe" size={22} />} title="Ilova tili" summary={<span data-no-i18n>{cur.flag} {cur.name}</span>}>
      {LANGUAGES.map((l) => (
        <button key={l.id} type="button" role="radio" aria-checked={lang === l.id} className={`lang-chip ${lang === l.id ? 'on' : ''}`} onClick={() => void chooseLanguage(l.id)} data-no-i18n>
          <span className="lang-flag">{l.flag}</span>
          <b>{l.name}</b>
          {lang === l.id && <span className="lang-tick">✓</span>}
        </button>
      ))}
    </Folder>
  );
}

const APP_NAME = 'ApexTrader';

/** Shaxsiy PIN: qo'yilsa, ilova ochilganda «OTP» uslubidagi qulf ekrani PIN so'raydi. */
function PinSetting() {
  const [on, setOn] = useState(hasPin);
  const [sheet, setSheet] = useState<null | 'set' | 'change' | 'off'>(null);
  const verifyCurrent = async (pin: string): Promise<true | string> => {
    const r = await verifyPin(pin);
    return r.ok ? true : r.waitMs ? `Juda ko'p urinish. ${Math.ceil(r.waitMs / 1000)} soniya kuting.` : "Noto'g'ri PIN.";
  };
  return (
    <>
    <div className="setting pin-setting sx-row">
      <span>
        <Ic name="lock" size={18} /> PIN kod
      </span>
      {on ? (
        <span className="pin-actions">
          <button type="button" className="sx-chip" onClick={() => setSheet('change')}>O'zgartirish</button>
          <button type="button" className="sx-chip danger" onClick={() => setSheet('off')}>O'chirish</button>
        </span>
      ) : (
        <button type="button" className="sx-chip" onClick={() => setSheet('set')}>PIN qo'yish</button>
      )}
      {sheet && (
        <PinSetupSheet
          mode={sheet}
          verifyCurrent={verifyCurrent}
          save={setPin}
          remove={() => {
            clearPin();
            disableBio();
          }}
          onClose={() => {
            setSheet(null);
            setOn(hasPin());
          }}
        />
      )}
    </div>
    {on && <BioSetting />}
    </>
  );
}

/** Barmoq izi / Face ID: PIN yoqilgan bo'lsa, qulfni bir tegishda ochish (PIN zaxira bo'lib qoladi). */
function BioSetting() {
  const [can, setCan] = useState(false);
  const [bio, setBio] = useState(bioEnabled);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    void bioAvailable().then(setCan);
  }, []);
  if (!can) return null;
  const label = bioLabel();
  const toggle = async () => {
    setMsg('');
    if (bio) {
      disableBio();
      setBio(false);
      return;
    }
    const r = await enableBio(APP_NAME);
    if (r === true) setBio(true);
    else setMsg(r);
  };
  return (
    <div className="setting pin-setting sx-row">
      <span>
        <FingerIcon size={18} /> {label} bilan ochish
        <br />
        <small className="muted">{msg || (bio ? 'Yoqilgan — ilova ochilganda bir tegishda ochiladi.' : 'PIN o‘rniga barmoq izi yoki yuz bilan oching.')}</small>
      </span>
      <button type="button" className={`btn small ${bio ? 'btn-text' : 'btn-primary'}`} onClick={() => void toggle()}>
        {bio ? "O'chirish" : 'Yoqish'}
      </button>
    </div>
  );
}
