// Aurora Obsidian (2026-12-22): Binance futures hisobi va avto-savdo boshqaruvi — bosh sahifaning markazi.
// Ma'lumot va chaqiruvlar o'zgarmagan: /api/balance, /api/keys, /api/autotrade. Faqat ko'rinish yangi.
// Avto-savdoni yoqish/pauza qilish har doim tasdiq so'raydi; raqamlar faqat serverdan keladi.
import { T } from '../i18n/T';
import { memo, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Ic } from '../components/Icons';
import { BnMark } from './BnMark';
import { GuideLink } from './BinanceGuide';
import { openBinance as openBinanceApp } from '../engine/binance';
import { CoinLogo } from '../components/CoinLogo';
import { accountApi, useAccount } from '../state/account';
import { fmtPx, load, sign, type Balance } from '../state/data';
import { confirmAction, failed, haptic, succeeded } from '../engine/tgui';
import { COPY_SAVED, openCopyWizard } from './CopyWizard';
import { STRAT, type Bot } from './copy';

/** Binance kalitini o'chirish (tasdiq bilan). */
export async function deleteKeys(): Promise<boolean> {
  if (!(await confirmAction("Binance kaliti o'chirilsinmi? Avto-savdo to'xtaydi, balans endi ko'rinmaydi."))) return false;
  const k = await accountApi<{ keys?: { id: number }[] }>('keys');
  for (const x of k.body.keys ?? []) await accountApi(`keys/${x.id}`, { method: 'DELETE' });
  await load('balance');
  return true;
}

/** Ochiq pozitsiyalar ro'yxati. */
export const Positions = memo(function Positions({ b }: { b: Balance }) {
  const ps = b.positions ?? [];
  return (
    <section className="nx-card nx-pos" aria-label="Ochiq pozitsiyalar">
      <header className="nx-card-h">
        <b>Ochiq pozitsiyalar</b>
        <span className="nx-mono"><T s="{0} ta" v={[ps.length]} /></span>
      </header>
      {ps.length === 0 ? (
        <p className="nx-empty">Hozir ochiq pozitsiya yo'q. Avto-savdo yoqilgan bo'lsa, yangi signal chiqishi bilan shu yerda paydo bo'ladi.</p>
      ) : (
        <ul className="nx-list">
          {ps.map((p) => {
            const base = p.symbol.replace(/USDT$/, '');
            const long = /long|buy/i.test(p.side) || p.amt > 0;
            return (
              <li key={p.symbol + p.side} className="nx-row">
                <CoinLogo sym={base} src={`./api/coin-icon/${encodeURIComponent(base.toLowerCase())}`} className="nx-coin" />
                <span className="nx-row-main">
                  <b>{base} <em className={`nx-side ${long ? 'long' : 'short'}`}>{long ? 'LONG' : 'SHORT'} {p.lev}x</em></b>
                  <small>{fmtPx(p.entry)} → {fmtPx(p.mark)}</small>
                </span>
                <b className={`nx-row-v ${p.pnl >= 0 ? 'pos' : 'neg'}`}>{sign(p.pnl, 2)}$</b>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
});

/** Avto-savdo boshqaruv paneli: holat halqasi, ishga tushirish/pauza (tasdiq bilan), sozlamalar. */
export function AutoTradePanel() {
  const { premium } = useAccount();
  const [bot, setBot] = useState<Bot | null | undefined>(undefined);
  const [live, setLive] = useState(true); // serverda real savdo yoqilganmi
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    let on = true;
    const read = () => void accountApi<{ bot?: Bot | null; live?: boolean }>('autotrade').then((r) => {
      if (!on) return;
      setLive(r.body.live !== false);
      setBot(r.ok ? r.body.bot ?? null : null);
    });
    read();
    window.addEventListener(COPY_SAVED, read);
    return () => { on = false; window.removeEventListener(COPY_SAVED, read); };
  }, [premium]);

  const save = async (patch: Partial<Bot>) => {
    setBusy(true);
    setErr('');
    setBot((x) => (x ? { ...x, ...patch } : x));
    const r = await accountApi<{ bot?: Bot | null; message?: string }>('autotrade', { method: 'POST', body: JSON.stringify(patch) });
    setBusy(false);
    if (r.ok) setBot(r.body.bot ?? null);
    else {
      setErr(r.body.message ?? 'Saqlab bo‘lmadi');
      void accountApi<{ bot?: Bot | null }>('autotrade').then((x) => setBot(x.body.bot ?? null));
    }
  };
  const toggle = async (next: boolean) => {
    const msg = next && !live
      ? "Avto-savdoni yoqasizmi? Hozir serverda real savdo o'chirilgan, shuning uchun pozitsiya ochilmaydi. Real savdo keyin yoqilsa, bot ulangan Binance hisobingizda o'zi savdo qila boshlaydi. Futures savdosi yuqori xavfli, mablag'ni yo'qotish mumkin."
      : next
      ? "Avto-savdoni ishga tushirasizmi? Bot har yangi signalda ulangan Binance hisobingizda pozitsiya ochadi. Futures savdosi yuqori xavfli, mablag'ni yo'qotish mumkin."
      : "Avto-savdoni pauza qilasizmi? Yangi pozitsiyalar ochilmaydi; ochiq pozitsiyalar o'z-o'zidan yopilmaydi.";
    if (!(await confirmAction(msg))) return;
    haptic('medium');
    await save({ active: next });
  };

  if (bot === undefined) return <section className="nx-card nx-at nx-skel-card" aria-busy="true" />;

  if (!premium) {
    return (
      <section className="nx-card nx-at locked" aria-label="Avto-savdo">
        <div className="nx-at-top">
          <span className="nx-orb off" aria-hidden="true"><Ic name="lock" size={22} /></span>
          <span className="nx-at-t">
            <span className="nx-mono">Avto-savdo</span>
            <b>Premium bilan ochiladi</b>
            <small>Signal chiqishi bilan Binance hisobingizda o'zi pozitsiya ochadi.</small>
          </span>
        </div>
        <button type="button" className="nx-btn" onClick={() => (location.hash = '#/wallet')}>
          <span>Premium'ga o'tish</span><span className="nx-btn-ic"><Ic name="arrow" size={16} /></span>
        </button>
      </section>
    );
  }

  const on = !!bot?.active;
  const works = on && live;
  return (
    <section className={`nx-card nx-at ${works ? 'on' : ''}`} aria-label="Avto-savdo boshqaruvi">
      <div className="nx-at-top">
        <span className={`nx-orb ${works ? 'on' : 'off'}`} aria-hidden="true"><Ic name="bolt" size={22} /></span>
        <span className="nx-at-t">
          <b>{works ? 'Faol' : on ? 'Yoqilgan, kutmoqda' : 'Pauzada'}</b>
          <small>{on && !live ? "Real savdo serverda o'chirilgan" : on ? `Signallar bo'yicha ishlayapti · ochiq: ${bot?.open ?? 0}` : "Signallar faqat ko'rsatiladi, savdo ochilmaydi"}</small>
        </span>
      </div>

      {!live && (
        <p className="nx-at-live"><Ic name="warning" size={15} /> Hozir bot Binance'ga buyurtma yubormaydi va yangi pozitsiya ochmaydi. Signallar odatdagidek chiqadi.</p>
      )}

      {bot && (
        <div className="nx-at-stats">
          <div><span className="nx-mono">Har savdo</span><b>{bot.configured && bot.copy?.mode === 'fixed' ? `$${bot.copy.fixedUsdt}` : `${bot.sizePct}%`}</b></div>
          <div><span className="nx-mono">Yelka</span><b>{bot.configured && bot.copy ? bot.copy.leverage : bot.leverage}x</b></div>
          <div><span className="nx-mono">Limit</span><b>{bot.open}/{bot.maxPositions}</b></div>
        </div>
      )}

      <button type="button" className={`nx-btn ${on ? 'ghost' : ''}`} disabled={busy || !bot} onClick={() => void toggle(!on)}>
        <span>{busy ? 'Saqlanmoqda…' : on ? 'Pauza qilish' : 'Ishga tushirish'}</span>
        <span className="nx-btn-ic"><Ic name={on ? 'clock' : 'play'} size={16} /></span>
      </button>
      {err && <p className="nx-err"><Ic name="warning" size={14} /> {err}</p>}

      {bot && (
        <div className="px-links">
          <button type="button" onClick={() => openCopyWizard()}>
            <Ic name="gear" size={18} />
            <span><b>Nusxa sozlamalari</b><small>{bot.configured && bot.copy ? `${bot.copy.sources.map((x) => STRAT[x].name).join(', ')} · kuniga −${bot.copy.dailyLossPct}%` : 'Hali sozlanmagan: standart limitlar ishlaydi'}</small></span>
            <Ic name="arrow" size={16} />
          </button>
          <button type="button" className="neg" onClick={() => void deleteKeys()}><Ic name="trash" size={18} /><span><b>Binance kalitini o'chirish</b></span></button>
        </div>
      )}
    </section>
  );
}

/** Binance ulanmagan: ulash kartasi. */
export function ConnectCard() {
  const [sheet, setSheet] = useState(false);
  return (
    <>
      <section className="nx-card bn-card" aria-label="Binance hisobini ulash">
        <div className="bn-card-h"><BnMark size={54} /><span><b>Binance'ni ulang</b><small>Balans, pozitsiyalar va avto-savdo shu ilovada</small></span></div>
        <ul><li><Ic name="check" size={15} /> Kalit shifrlab saqlanadi</li><li><Ic name="check" size={15} /> Pul yechish ruxsati so'ralmaydi</li></ul>
        <button type="button" className="nx-btn bn-btn" onClick={() => setSheet(true)}><span>Hisobni ulash</span><span className="nx-btn-ic"><Ic name="arrow" size={18} /></span></button>
        <GuideLink onDone={() => setSheet(true)} />
      </section>
      {sheet && <KeySheet onClose={() => setSheet(false)} />}
    </>
  );
}

/** Kalit yaratish tartibi. Futures hisobi kalitdan OLDIN ochilgan bo'lishi shart (Binance qoidasi). */
export function FuturesSteps() {
  return (
    <ol className="bn-steps">
      <li><b>Futures hisobini oching</b><small>Binance → Futures → Open. Bu kalitdan oldin qilinadi, aks holda ruxsat yoqilmaydi.</small></li>
      <li><b>Yangi kalit yarating</b><small>Qidiruvga «API» yozing → API Management → Create API.</small></li>
      <li><b>Enable Futures ni belgilang</b><small>Edit restrictions → Enable Futures → Save. Withdrawals yoqilmasin. Belgi bosilmasa, qo'llanmaning 6-qadamini oching.</small></li>
    </ol>
  );
}

export function KeySheet({ onClose }: { onClose: () => void }) {
  const [k, setK] = useState('');
  const [s, setS] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Nusxa olingan matnni qo'yish: brauzer ruxsati bo'lsa darhol; Telegram ichida — Telegram buferi; bo'lmasa maydonga fokus.
  const paste = async (set: (v: string) => void, id: string) => {
    setErr(null);
    try {
      const t = (await navigator.clipboard.readText()).trim();
      if (t) return set(t);
    } catch { /* ruxsat yo'q */ }
    const tg = (window as unknown as { Telegram?: { WebApp?: { readTextFromClipboard?: (cb: (t: string | null) => void) => void } } }).Telegram?.WebApp;
    if (tg?.readTextFromClipboard) {
      const got = await new Promise<string | null>((ok) => {
        try {
          tg.readTextFromClipboard!((t) => ok(t));
          setTimeout(() => ok(null), 1200);
        } catch { ok(null); }
      });
      if (got && got.trim()) return set(got.trim());
    }
    (document.getElementById(id) as HTMLInputElement | null)?.focus();
    setErr('Maydonni bosib turing va «Joylash / Вставить» ni tanlang');
  };
  const save = async () => {
    setBusy(true);
    setErr(null);
    const r = await accountApi<{ message?: string }>('keys', { method: 'POST', body: JSON.stringify({ apiKey: k.trim(), apiSecret: s.trim() }) });
    setBusy(false);
    if (!r.ok) { failed(); return setErr(r.body.message ?? "Ulab bo'lmadi"); }
    succeeded();
    await Promise.all([load('balance'), load('control')]);
    onClose();
  };
  return createPortal(
    <div className="modal-back nx-back" onClick={onClose}>
      <div className="sheet nx-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Binance hisobini ulash">
        <span className="nx-grab" aria-hidden="true" />
        <div className="bn-card-h"><BnMark size={46} /><span><h3>Binance hisobini ulash</h3><small>3 qadam, taxminan 2 daqiqa</small></span></div>
        <FuturesSteps />
        <GuideLink />
        <button type="button" className="nx-btn bn-btn" onClick={() => openBinanceApp()}>
          <span>Binance ilovasini ochish</span><span className="nx-btn-ic"><Ic name="arrow" size={16} /></span>
        </button>
        <label className="nx-input" htmlFor="bn-k">
          <span className="nx-mono">API Key</span>
          <span className="nx-input-row">
            <input id="bn-k" value={k} onChange={(e) => setK(e.target.value)} placeholder="API Key ni qo'ying" autoComplete="off" autoCapitalize="off" spellCheck={false} />
            <button type="button" onClick={() => void paste(setK, 'bn-k')}>Qo'yish</button>
          </span>
        </label>
        <label className="nx-input" htmlFor="bn-s">
          <span className="nx-mono">Secret Key</span>
          <span className="nx-input-row">
            <input id="bn-s" type="password" value={s} onChange={(e) => setS(e.target.value)} placeholder="Secret Key ni qo'ying" autoComplete="new-password" autoCapitalize="off" spellCheck={false} />
            <button type="button" onClick={() => void paste(setS, 'bn-s')}>Qo'yish</button>
          </span>
        </label>
        {err && <p className="nx-err">{err}</p>}
        <button type="button" className="nx-btn" disabled={busy || k.length < 20 || s.length < 20} onClick={() => void save()}>
          <span>{busy ? 'Tekshirilmoqda…' : 'Tekshirish va ulash'}</span><span className="nx-btn-ic"><Ic name="check" size={16} /></span>
        </button>
        <button type="button" className="nx-text-btn" onClick={onClose}>Bekor qilish</button>
      </div>
    </div>,
    document.body,
  );
}
