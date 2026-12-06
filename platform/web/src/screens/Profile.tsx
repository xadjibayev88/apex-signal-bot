// Profil: hisob, Binance balansi va kalitlari, Telegram xabarlari, Voila sozlamalari (mavzu, menyu, shisha, PIN).
import { Ic } from '../components/Icons';
import { liquidGlassSupported, readLiquidGlass, saveLiquidGlass } from '../components/LiquidGlass';
import { FingerIcon, PinSetupSheet } from '../components/PinLock';
import { bioAvailable, bioEnabled, bioLabel, disableBio, enableBio } from '../engine/biometric';
import { ThemeToggle } from '../components/ThemeToggle';
import { Folder } from '../components/Folder';
import { clearPin, hasPin, setPin, verifyPin } from '../engine/applock';
import { themePref, setThemePref, type ThemePref } from '../engine/theme';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useStore } from '../state/store';
import { AccountCard } from '../components/AccountCard';
import { Avatar, AvatarPicker } from '../components/Avatar';
import { accountApi, useAccount } from '../state/account';
import { fmtPx, load, sign, useBalance } from '../state/data';
import { AuthScreen } from './Auth';
import { Ludo } from './Ludo';
import { InstallCard } from '../components/Install';
import { LANGUAGES, LANG_EVENT, currentLang, type Lang } from '../i18n';
import { chooseLanguage } from '../i18n/choose';

/** t.me havolasi: Telegram ichida — Telegram'ning o'zida, brauzerda — yangi oynada. */
function openTg(e: React.MouseEvent<HTMLAnchorElement>) {
  const tg = (window as unknown as { Telegram?: { WebApp?: { initData?: string; openTelegramLink?: (u: string) => void } } }).Telegram?.WebApp;
  if (tg?.initData && tg.openTelegramLink) {
    e.preventDefault();
    tg.openTelegramLink(e.currentTarget.href);
  }
}

export function Profile({ onPremium }: { onPremium: () => void }) {
  const { me, premium } = useAccount();
  const { state, update } = useStore();
  const [picking, setPicking] = useState(false);
  const [auth, setAuth] = useState(false);
  const [ludo, setLudo] = useState(false);
  const u = me.user;
  return (
    <div className="page profile">
      <div className="pf-hero">
        <button type="button" className="pf-ava" onClick={() => setPicking(true)} aria-label="Avatarni tanlash">
          <Avatar value={state.avatar || u?.avatar || '📈'} size={76} />
        </button>
        <div className="pf-who">
          <h1>{u?.name ?? 'Mehmon'}</h1>
          <div className="pf-chips">
            <span className="pf-chip">{premium ? <><Ic name="crown" size={14} /> Premium</> : 'Bepul'}</span>
            {me.admin && <span className="pf-chip"><Ic name="shield" size={14} /> Admin</span>}
            {me.admin && <a className="pf-chip pf-dash" href="/admin/dashboard">📊 Dashboard</a>}
            {me.telegram?.linked && <span className="pf-chip">✈️ Telegram</span>}
          </div>
        </div>
      </div>
      {picking && <AvatarPicker value={state.avatar} googlePhoto={u?.avatar} onPick={(v) => update((s) => ({ ...s, avatar: v }))} onClose={() => setPicking(false)} />}
      <AccountCard />

      {u ? <BinanceCard /> : (
        <button type="button" className="panel bn-cta" onClick={() => setAuth(true)}>
          <span className="bn-logo">◆</span>
          <span><b>Binance hisobini ulash</b><small className="muted">Avval ilovaga kiring</small></span>
          <Ic name="arrow" size={18} />
        </button>
      )}
      {!premium && (
        <button type="button" className="panel sig-upsell" onClick={onPremium}>
          <span className="sig-upsell-ico"><Ic name="crown" size={22} /></span>
          <span><b>Premium'ga o'tish</b><small>Pullik signallar va Telegram xabarlari</small></span>
          <Ic name="arrow" size={18} />
        </button>
      )}
      {u && <TelegramSetting />}
      <InstallCard />

      <button type="button" className="ludo-entry" style={{ ['--le-a' as string]: '#0F766E', ['--le-b' as string]: '#C9962E' }} onClick={() => setLudo(true)}>
        <span className="ludo-entry-ico" aria-hidden="true"><i /><i /><i /><i /></span>
        <span><b>Ludo <em>4 KISHI</em></b><small>Signal kutayotganda do'stlar bilan jonli o'yin</small></span>
        <span className="ludo-entry-go" aria-hidden="true">▶</span>
      </button>
      {ludo && <Ludo onExit={() => setLudo(false)} api="./api/ludo" name={u?.name ?? ''} appName="ApexTrader" colors={['#14B8A6', '#E5B84B', '#F87171', '#38BDF8']} bg="#061A1C" />}

      <h2 className="section-title">Sozlamalar</h2>
      <div className="settings">
        <LanguageSetting />
        <ThemeSetting />
        {liquidGlassSupported() && (
          <label className="setting">
            <span><Ic name="sparkle" size={18} /> Suyuq shisha (Liquid Glass)</span>
            <input type="checkbox" defaultChecked={readLiquidGlass()} onChange={(e) => saveLiquidGlass(e.target.checked)} />
          </label>
        )}
        <PinSetting />
        <label className="setting">
          <span><Ic name="bolt" size={18} /> Yengil rejim (sekin telefonlar uchun)</span>
          <input
            type="checkbox"
            defaultChecked={document.documentElement.classList.contains('lite')}
            onChange={(e) => {
              document.documentElement.classList.toggle('lite', e.target.checked);
              try {
                localStorage.setItem('salut.lite', e.target.checked ? '1' : '0');
              } catch {
                /* e'tiborsiz */
              }
            }}
          />
        </label>
      </div>
      <p className="legal-links muted">Futures savdosi yuqori xavfli. Signallar moliyaviy maslahat emas. Aloqa: <a href="https://t.me/ApexTrade_Uz_bot?start=aloqa" target="_blank" rel="noreferrer" onClick={openTg}>@ApexTrade_Uz_bot</a></p>
      {auth && <AuthScreen initial="login" onDone={() => setAuth(false)} onSkip={() => setAuth(false)} />}
    </div>
  );
}

/** Binance futures: balans, ochiq pozitsiyalar, kalitni ulash/o'chirish. */
function BinanceCard() {
  const b = useBalance();
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const del = async () => {
    if (!window.confirm("Binance kaliti o'chirilsinmi?")) return;
    setBusy(true);
    const k = await accountApi<{ keys?: { id: number }[] }>('keys');
    for (const x of k.body.keys ?? []) await accountApi(`keys/${x.id}`, { method: 'DELETE' });
    await load('balance');
    setBusy(false);
  };
  if (b && !b.connected) {
    return (
      <>
        <button type="button" className="panel bn-cta" onClick={() => setSheet(true)}>
          <span className="bn-logo">◆</span>
          <span><b>Binance hisobini ulash</b><small className="muted">Balans va pozitsiyalar shu yerda ko'rinadi</small></span>
          <Ic name="arrow" size={18} />
        </button>
        {sheet && <KeySheet onClose={() => setSheet(false)} />}
      </>
    );
  }
  return (
    <section className="panel bn-card">
      <div className="panel-h">
        <b><span className="bn-logo sm">◆</span> Binance futures</b>
        <span className={`pf-chip ${b?.testnet ? '' : 'live'}`}>{b ? (b.testnet ? 'testnet' : 'real') : '…'}</span>
      </div>
      {b && !b.ok && b.connected ? (
        <p className="auth-error">Binance javob bermadi: {b.error}</p>
      ) : (
        <>
          <div className="bn-big">{b?.equity != null ? fmtPx(b.equity) : '…'} <small>USDT</small></div>
          <div className="st-grid">
            <div><small>Bo'sh mablag'</small><b>{b?.available != null ? fmtPx(b.available) : '—'}</b></div>
            <div><small>Ochiq PnL</small><b className={(b?.upnl ?? 0) < 0 ? 'neg' : 'pos'}>{b?.upnl != null ? sign(b.upnl, 2) : '—'}</b></div>
          </div>
          {(b?.positions ?? []).map((p) => (
            <div key={p.symbol + p.side} className="st-row">
              <span className={`st-dot ${p.pnl >= 0 ? 'pos' : 'neg'}`} />
              <span className="st-name"><b>{p.symbol.replace(/USDT$/, '')}</b><small className="muted">{p.side} · {p.lev}x · {fmtPx(p.entry)} → {fmtPx(p.mark)}</small></span>
              <b className={p.pnl >= 0 ? 'pos' : 'neg'}>{sign(p.pnl, 2)}</b>
            </div>
          ))}
        </>
      )}
      <AutoTrade onDelete={() => void del()} busyDel={busy} />
    </section>
  );
}

/** Avto-savdo: signal chiqishi bilan Binance'da balansga nisbatan pozitsiya ochiladi (faqat Premium). */
function AutoTrade({ onDelete, busyDel }: { onDelete: () => void; busyDel: boolean }) {
  type Bot = { active: boolean; sizePct: number; leverage: number; maxPositions: number; open: number };
  const { premium } = useAccount();
  const [bot, setBot] = useState<Bot | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void accountApi<{ bot?: Bot | null }>('autotrade').then((r) => setBot(r.body.bot ?? null));
  }, [premium]);
  const save = async (patch: Partial<Bot>) => {
    setBusy(true);
    const r = await accountApi<{ bot?: Bot | null; message?: string }>('autotrade', { method: 'POST', body: JSON.stringify(patch) });
    setBusy(false);
    if (r.ok) setBot(r.body.bot ?? null);
    else window.alert(r.body.message ?? 'Saqlab bo‘lmadi');
  };
  if (bot === undefined) return null;
  if (!premium) {
    return (
      <div className="at-box locked">
        <div className="setting at-head">
          <span>
            <Ic name="lock" size={18} /> <b>Avto-savdo</b>
            <br />
            <small className="muted">Signal chiqishi bilan Binance'da o‘zi savdo ochadi — faqat Premium obunada</small>
          </span>
        </div>
        <button type="button" className="btn btn-primary at-cta" onClick={() => (location.hash = '#/premium')}>Premium'ga o‘tish</button>
        <Folder className="setting-folder at-folder" icon={<Ic name="gear" size={20} />} title="Kalit sozlamalari" summary="Ulangan kalit">
          <button type="button" className="btn btn-text danger small" disabled={busyDel} onClick={onDelete}>Kalitni o'chirish</button>
        </Folder>
      </div>
    );
  }
  const on = !!bot?.active;
  return (
    <div className={`at-box ${on ? 'on' : ''}`}>
      <label className="setting at-head">
        <span>
          <Ic name="bolt" size={18} /> <b>Avto-savdo</b>
          <br />
          <small className="muted">{on ? `Yoqilgan · signal chiqishi bilan pozitsiya ochiladi · ochiq: ${bot?.open ?? 0}` : 'O‘chiq — signallar faqat ko‘rsatiladi'}</small>
        </span>
        <input type="checkbox" checked={on} disabled={busy} onChange={(e) => void save({ active: e.target.checked })} />
      </label>
      <Folder
        className="setting-folder at-folder"
        icon={<Ic name="gear" size={20} />}
        title="Avto-savdo sozlamalari"
        summary={bot ? `Har savdoga ${bot.sizePct}% · ko‘pi bilan ${bot.maxPositions} ta · ${bot.leverage}x` : 'Standart'}
      >
        {bot && (
          <>
            <div className="setting">
              <span><Ic name="target" size={18} /> Har savdoga<br /><small className="muted">bo‘sh balansning foizi</small></span>
              <div className="seg small">
                {[2, 5, 10, 20].map((v) => (
                  <button key={v} type="button" className={bot.sizePct === v ? 'on' : ''} disabled={busy} onClick={() => void save({ sizePct: v })}>{v}%</button>
                ))}
              </div>
            </div>
            <div className="setting">
              <span><Ic name="shield" size={18} /> Ochiq pozitsiya<br /><small className="muted">bir vaqtda ko‘pi bilan</small></span>
              <div className="seg small">
                {[1, 2, 3, 5].map((v) => (
                  <button key={v} type="button" className={bot.maxPositions === v ? 'on' : ''} disabled={busy} onClick={() => void save({ maxPositions: v })}>{v}</button>
                ))}
              </div>
            </div>
            <p className="at-note muted">
              Yelka {bot.leverage}x · 3 ta Take Profit · TP1 dan keyin stop kirish narxiga ko‘chadi. {bot.sizePct}% bilan stop urilsa balansning
              taxminan {(bot.sizePct * 0.88).toFixed(1)}% i yo‘qoladi.
            </p>
          </>
        )}
        <button type="button" className="btn btn-text danger small" disabled={busyDel} onClick={onDelete}>Kalitni o'chirish</button>
      </Folder>
    </div>
  );
}

function KeySheet({ onClose }: { onClose: () => void }) {
  const [k, setK] = useState('');
  const [s, setS] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Nusxa olingan matnni qo'yish: brauzer ruxsati bo'lsa — darhol; Telegram ichida ruxsat bo'lmasa
  // maydon fokuslanadi va telefonning o'z «Joylash» menyusi ochiladi.
  const paste = async (set: (v: string) => void, id: string) => {
    setErr(null);
    try {
      const t = (await navigator.clipboard.readText()).trim();
      if (t) return set(t);
    } catch {
      /* ruxsat yo'q */
    }
    const tg = (window as unknown as { Telegram?: { WebApp?: { readTextFromClipboard?: (cb: (t: string | null) => void) => void } } }).Telegram?.WebApp;
    if (tg?.readTextFromClipboard) {
      const got = await new Promise<string | null>((ok) => {
        try {
          tg.readTextFromClipboard!((t) => ok(t));
          setTimeout(() => ok(null), 1200);
        } catch {
          ok(null);
        }
      });
      if (got && got.trim()) return set(got.trim());
    }
    const el = document.getElementById(id) as HTMLInputElement | null;
    el?.focus();
    setErr("Maydonni bosib turing va «Joylash / Вставить» ni tanlang");
  };
  const openBinance = () => {
    const https = 'https://app.binance.com/';
    const tg = (window as unknown as { Telegram?: { WebApp?: { initData?: string; openLink?: (u: string) => void } } }).Telegram?.WebApp;
    if (tg?.initData && tg.openLink) return tg.openLink(https);
    if (/Android/i.test(navigator.userAgent))
      location.href = `intent://#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=com.binance.dev;S.browser_fallback_url=${encodeURIComponent('https://play.google.com/store/apps/details?id=com.binance.dev')};end`;
    else location.href = https;
  };
  const save = async () => {
    setBusy(true);
    setErr(null);
    const r = await accountApi<{ message?: string }>('keys', { method: 'POST', body: JSON.stringify({ apiKey: k.trim(), apiSecret: s.trim() }) });
    setBusy(false);
    if (!r.ok) return setErr(r.body.message ?? "Ulab bo'lmadi");
    await load('balance');
    onClose();
  };
  return createPortal(
    <div className="modal-back" onClick={onClose}>
      <div className="sheet bn-sheet" onClick={(e) => e.stopPropagation()}>
        <h3><span className="bn-logo sm">◆</span> Binance hisobini ulash</h3>
        <ol className="card-steps">
          <li>Binance ilovasida qidiruvga <b>«API»</b> yozing → <b>API Management</b> → <b>Create API</b>.</li>
          <li>Faqat <b>Enable Futures</b> ni belgilang. <b>Withdrawals</b> yoqilmasin.</li>
          <li>API Key va Secret Key ni nusxalab, pastga qo'ying.</li>
        </ol>
        <button type="button" className="btn btn-pay bn-open" onClick={openBinance}>Binance ilovasini ochish ↗</button>
        <div className="bn-fields">
          <label className="bn-field" htmlFor="bn-k">
            <span>API Key</span>
            <span className="bn-row">
              <input id="bn-k" value={k} onChange={(e) => setK(e.target.value)} placeholder="API Key ni qo'ying" autoComplete="off" autoCapitalize="off" spellCheck={false} />
              <button type="button" className="bn-paste-btn" onClick={() => void paste(setK, 'bn-k')}><Ic name="receipt" size={16} /> Qo'yish</button>
            </span>
          </label>
          <label className="bn-field" htmlFor="bn-s">
            <span>Secret Key</span>
            <span className="bn-row">
              <input id="bn-s" type="password" value={s} onChange={(e) => setS(e.target.value)} placeholder="Secret Key ni qo'ying" autoComplete="new-password" autoCapitalize="off" spellCheck={false} />
              <button type="button" className="bn-paste-btn" onClick={() => void paste(setS, 'bn-s')}><Ic name="receipt" size={16} /> Qo'yish</button>
            </span>
          </label>
        </div>
        {err && <p className="auth-error">{err}</p>}
        <button type="button" className="btn btn-primary btn-lg" disabled={busy || k.length < 20 || s.length < 20} onClick={() => void save()}>
          {busy ? 'Tekshirilmoqda…' : 'Tekshirish va ulash'}
        </button>
        <button type="button" className="btn btn-text" onClick={onClose}>Bekor qilish</button>
      </div>
    </div>,
    document.body,
  );
}

/** Telegram: signal xabarlarini yoqish/o'chirish yoki hisobga Telegramni ulash. */
function TelegramSetting() {
  const { me, refresh } = useAccount();
  const t = me.telegram;
  const [wait, setWait] = useState(false);
  const toggle = async (on: boolean) => {
    await accountApi('me/notify', { method: 'POST', body: JSON.stringify({ on }) });
    await refresh();
  };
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
      {t?.linked ? (
        <label className="setting">
          <span><Ic name="bell" size={18} /> Telegram signal xabarlari<br /><small className="muted">Yangi signal botga keladi</small></span>
          <input type="checkbox" checked={t.notify} onChange={(e) => void toggle(e.target.checked)} />
        </label>
      ) : (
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

function ThemeSetting() {
  const [pref, setPref] = useState<ThemePref>(themePref());
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme !== 'light');
  const apply = (p: ThemePref) => {
    // Mavzu almashganda ranglar keskin emas, yumshoq o'tadi.
    const html = document.documentElement;
    html.classList.add('theme-anim');
    setPref(p);
    setThemePref(p);
    setDark(html.dataset.theme !== 'light');
    window.setTimeout(() => html.classList.remove('theme-anim'), 700);
  };
  return (
    <div className="setting theme-setting">
      <span>
        <Ic name="palette" size={18} /> Ko'rinish
        <br />
        <small className="muted">{pref === 'auto' ? 'Avto — telefon sozlamasiga qarab' : dark ? 'Tungi rejim' : 'Kunduzgi rejim'}</small>
      </span>
      <div className="theme-controls">
        <ThemeToggle dark={dark} onToggle={(next) => apply(next ? 'dark' : 'light')} />
        <button type="button" className={`theme-auto ${pref === 'auto' ? 'on' : ''}`} aria-pressed={pref === 'auto'} onClick={() => apply(pref === 'auto' ? (dark ? 'dark' : 'light') : 'auto')}>
          <Ic name="moon" size={14} /> Avto
        </button>
      </div>
    </div>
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
    <div className="setting pin-setting">
      <span>
        <Ic name="lock" size={18} /> Kirish paroli (PIN)
        <br />
        <small className="muted">{on ? 'Yoqilgan — ilova ochilganda PIN so‘raladi.' : 'O‘chiq. Shaxsiy 4 xonali PIN qo‘ying.'}</small>
      </span>
      {on ? (
        <span className="pin-actions">
          <button type="button" className="btn btn-ghost small" onClick={() => setSheet('change')}>O'zgartirish</button>
          <button type="button" className="btn btn-text small" onClick={() => setSheet('off')}>O'chirish</button>
        </span>
      ) : (
        <button type="button" className="btn btn-primary small" onClick={() => setSheet('set')}>PIN qo'yish</button>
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
    <div className="setting pin-setting">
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
