// Binance futures hisobi va avto-savdo boshqaruvi — bosh sahifaning markazi.
// Ma'lumot va chaqiruvlar o'zgarmagan: /api/balance, /api/keys, /api/autotrade. Faqat ko'rinish yangi.
// Avto-savdoni yoqish/pauza qilish har doim tasdiq so'raydi; raqamlar faqat serverdan keladi.
import { T } from '../i18n/T';
import { memo, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Ic } from '../components/Icons';
import { Art3D } from './Art3D';
import { BnMark } from './BnMark';
import { GuideLink } from './BinanceGuide';
import { openBinance as openBinanceApp } from '../engine/binance';
import { pickKeys, readClipboard } from '../engine/clipboard';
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
        <span className={`nx-orb ${works ? 'on' : 'off'}`} aria-hidden="true"><Ic name="bolt" size={30} /></span>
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
            <Ic name="gear" size={23} />
            <span><b>Nusxa sozlamalari</b><small>{bot.configured && bot.copy ? `${bot.copy.sources.map((x) => STRAT[x].name).join(', ')} · kuniga −${bot.copy.dailyLossPct}%` : 'Hali sozlanmagan: standart limitlar ishlaydi'}</small></span>
            <Ic name="caret" size={20} />
          </button>
          <button type="button" className="neg" onClick={() => void deleteKeys()}><Ic name="trash" size={23} /><span><b>Binance kalitini o'chirish</b></span></button>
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

type Slot = 'k' | 's';
const LEN = 64;

/** Bitta kalit maydoni: qo'yish tugmasi va ostida holat (to'liq nusxalandimi). Secret ham parol maydoni emas: brauzer uni «parol» deb saqlab qo'ymaydi. */
function KeyField({ id, label, hint, v, note, set, onPaste }: { id: string; label: string; hint: string; v: string; note: string; set: (v: string) => void; onPaste: () => void }) {
  const full = v.length === LEN;
  return (
    <div className="nx-input bn-in">
      <label className="nx-mono" htmlFor={id}>{label}</label>
      <span className="nx-input-row">
        <input id={id} className={id === 'bn-s' ? 'bn-secret' : ''} type="text" inputMode="text" value={v} onChange={(e) => set(e.target.value)} placeholder={hint}
          autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} data-1p-ignore data-lpignore="true" aria-describedby={`${id}-n`} />
        <button type="button" onClick={onPaste}>Qo'yish</button>
      </span>
      <small id={`${id}-n`} className={full && !note ? 'ok' : ''} aria-live="polite">
        {note || (full ? <><Ic name="check" size={14} /> <span>To'liq nusxalandi</span></> : v ? <T s="{0} ta belgi. Binance kaliti odatda {1} ta belgi bo'ladi" v={[v.length, LEN]} /> : null)}
      </small>
    </div>
  );
}

export function KeySheet({ onClose }: { onClose: () => void }) {
  const [k, setK] = useState('');
  const [s, setS] = useState('');
  const [note, setNote] = useState<{ at: Slot; text: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ balance: number; futures: boolean } | null>(null);
  // Bitta nusxada ikkala kalit ham bo'lsa (Binance sahifasidan birga ko'chirilgan) — ikkala maydon to'ladi.
  const put = (at: Slot, raw: string) => {
    setNote(null); setErr(null);
    const [one, two] = pickKeys(raw);
    if (two) { setK(one); setS(two); } else (at === 'k' ? setK : setS)(one);
  };
  // Nusxa olingan matnni qo'yish: brauzer ruxsati bo'lsa darhol; Telegram ichida — Telegram buferi; bo'lmasa maydonga fokus.
  const paste = async (at: Slot) => {
    haptic('light');
    const got = await readClipboard();
    if (got) return put(at, got);
    document.getElementById(`bn-${at}`)?.focus();
    setNote({ at, text: 'Maydonni bosib turing va «Joylash / Вставить» ni tanlang' });
  };
  const save = async () => {
    const miss: Slot | null = !k ? 'k' : !s ? 's' : null;
    if (miss) {
      failed();
      setNote({ at: miss, text: miss === 'k' ? "Avval API Key ni qo'ying" : "Endi Secret Key ni qo'ying" });
      return document.getElementById(`bn-${miss}`)?.focus();
    }
    setBusy(true);
    setErr(null);
    const r = await accountApi<{ message?: string; balance?: number; futures?: boolean }>('keys', { method: 'POST', body: JSON.stringify({ apiKey: k, apiSecret: s }) });
    setBusy(false);
    if (!r.ok) { failed(); return setErr(r.body.message ?? "Ulab bo'lmadi. Internetni tekshirib, qayta urining."); }
    succeeded();
    setK(''); setS('');                 // kalit ekranda va xotirada qolmaydi
    setDone({ balance: r.body.balance ?? 0, futures: r.body.futures !== false });
  };
  // Balans oyna yopilgach yangilanadi: aks holda ulash kartasi yo'qoladi va natija oynasini o'zi bilan olib ketadi.
  const close = () => {
    onClose();
    if (done) void Promise.all([load('balance'), load('control')]);
  };
  return createPortal(
    <div className="modal-back nx-back" onClick={busy ? undefined : close}>
      <div className="sheet nx-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Binance hisobini ulash">
        <span className="nx-grab" aria-hidden="true" />
        {done ? (
          <div className="bn-done" role="status">
            <span className="bn-done-ic"><BnMark size={64} /><i><Ic name="check" size={18} /></i></span>
            <h3>Binance ulandi</h3>
            <p><T s="Futures balansi: {0} USDT" v={[<b key="b" data-no-i18n>{done.balance.toFixed(2)}</b>]} /></p>
            {!done.futures
              ? <p className="bn-done-n"><Ic name="warning" size={17} /><span>Kalitda Futures ruxsati yoqilmagan: balans ko'rinadi, lekin savdo ochilmaydi. Binance'da Edit restrictions → Enable Futures ni belgilang.</span></p>
              : done.balance <= 0 && <p className="bn-done-n"><Ic name="info" size={17} /><span>Futures hamyoni hozir bo'sh. Binance'da Futures → Transfer orqali Spot'dan USDT o'tkazing.</span></p>}
            <button type="button" className="nx-btn" onClick={close}><span>Tayyor</span><span className="nx-btn-ic"><Ic name="check" size={16} /></span></button>
          </div>
        ) : (
          <>
            <div className="bn-card-h"><BnMark size={46} /><span><h3>Binance hisobini ulash</h3><small>3 qadam, taxminan 2 daqiqa</small></span><Art3D kind="key" size={86} /></div>
            <FuturesSteps />
            <GuideLink />
            <button type="button" className="nx-btn bn-btn" onClick={() => openBinanceApp()}>
              <span>Binance ilovasini ochish</span><span className="nx-btn-ic"><Ic name="arrow" size={16} /></span>
            </button>
            <KeyField id="bn-k" label="API Key" hint="API Key ni qo'ying" v={k} note={note?.at === 'k' ? note.text : ''} set={(v) => put('k', v)} onPaste={() => void paste('k')} />
            <KeyField id="bn-s" label="Secret Key" hint="Secret Key ni qo'ying" v={s} note={note?.at === 's' ? note.text : ''} set={(v) => put('s', v)} onPaste={() => void paste('s')} />
            {err && <p className="nx-err" role="alert"><Ic name="warning" size={16} /> <span>{err}</span></p>}
            <button type="button" className="nx-btn" disabled={busy} aria-busy={busy} onClick={() => void save()}>
              <span>{busy ? 'Binance tekshirmoqda…' : 'Tekshirish va ulash'}</span><span className="nx-btn-ic"><Ic name="check" size={16} /></span>
            </button>
            <p className="bn-safe"><Ic name="lock" size={15} /><span>Kalit shifrlab saqlanadi. Pul yechish ruxsati bor kalit qabul qilinmaydi.</span></p>
            <button type="button" className="nx-text-btn" disabled={busy} onClick={onClose}>Bekor qilish</button>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
