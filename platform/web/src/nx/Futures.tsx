// Aurora Obsidian (2026-12-22): Binance futures hisobi va avto-savdo boshqaruvi — bosh sahifaning markazi.
// Ma'lumot va chaqiruvlar o'zgarmagan: /api/balance, /api/keys, /api/autotrade. Faqat ko'rinish yangi.
// Avto-savdoni yoqish/pauza qilish har doim tasdiq so'raydi; raqamlar faqat serverdan keladi.
import { memo, useEffect, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Ic } from '../components/Icons';
import { Money } from '../components/ao/Money';
import { CoinLogo } from '../components/CoinLogo';
import { accountApi, useAccount } from '../state/account';
import { fmtPx, load, sign, type Balance } from '../state/data';
import { confirmAction, haptic } from '../engine/tgui';

type Bot = { active: boolean; sizePct: number; leverage: number; maxPositions: number; open: number };

/** Binance kalitini o'chirish (tasdiq bilan). */
export async function deleteKeys(): Promise<boolean> {
  if (!(await confirmAction("Binance kaliti o'chirilsinmi? Avto-savdo to'xtaydi, balans endi ko'rinmaydi."))) return false;
  const k = await accountApi<{ keys?: { id: number }[] }>('keys');
  for (const x of k.body.keys ?? []) await accountApi(`keys/${x.id}`, { method: 'DELETE' });
  await load('balance');
  return true;
}

/** Futures hisobi: equity, bo'sh mablag', ochiq PnL va marja bandligi. */
export const FuturesHero = memo(function FuturesHero({ b }: { b: Balance }) {
  const eq = b.equity ?? 0;
  const avail = b.available ?? 0;
  const upnl = b.upnl ?? 0;
  const used = eq > 0 ? Math.min(100, Math.max(0, ((eq - avail) / eq) * 100)) : 0;
  return (
    <section className="nx-fut nx-aurora" id="nx-futures" aria-label="Binance futures hisobi">
      <header className="nx-fut-h">
        <span className="nx-bn" aria-hidden="true">◆</span>
        <span className="nx-fut-t">
          <b>Binance Futures</b>
          <small className="nx-mono">USDT-M · {b.testnet ? 'testnet' : 'real hisob'}</small>
        </span>
        <span className={`nx-state ${b.ok ? 'on' : 'warn'}`}><i />{b.ok ? 'Ulangan' : 'Xato'}</span>
      </header>
      {!b.ok ? (
        <p className="nx-err"><Ic name="warning" size={16} /> Binance javob bermadi{b.error ? `: ${b.error}` : ''}. Keyinroq yangilanadi.</p>
      ) : (
        <>
          <span className="nx-mono nx-cap">Equity</span>
          <div className="nx-big"><Money value={eq} /></div>
          <div className="nx-fut-grid">
            <div>
              <span className="nx-mono">Bo'sh mablag'</span>
              <b>${fmtPx(avail)}</b>
            </div>
            <div>
              <span className="nx-mono">Ochiq PnL</span>
              <b className={upnl > 0 ? 'pos' : upnl < 0 ? 'neg' : ''}>{upnl === 0 ? '$0.00' : `${upnl > 0 ? '+' : '−'}$${Math.abs(upnl).toFixed(2)}`}</b>
            </div>
          </div>
          <div className="nx-meter" role="img" aria-label={`Marja band: ${used.toFixed(0)}%`}>
            <span className="nx-meter-track"><i style={{ '--w': `${used}%` } as CSSProperties} /></span>
            <span className="nx-mono">marja band {used.toFixed(0)}% · bo'sh {(100 - used).toFixed(0)}%</span>
          </div>
        </>
      )}
    </section>
  );
});

/** Ochiq pozitsiyalar ro'yxati. */
export const Positions = memo(function Positions({ b }: { b: Balance }) {
  const ps = b.positions ?? [];
  return (
    <section className="nx-card nx-pos" aria-label="Ochiq pozitsiyalar">
      <header className="nx-card-h">
        <b>Ochiq pozitsiyalar</b>
        <span className="nx-mono">{ps.length} ta</span>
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
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let on = true;
    void accountApi<{ bot?: Bot | null; live?: boolean }>('autotrade').then((r) => {
      if (!on) return;
      setLive(r.body.live !== false);
      setBot(r.ok ? r.body.bot ?? null : null);
    });
    return () => { on = false; };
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
          <span className="nx-mono">Avto-savdo</span>
          <b>{works ? 'Faol' : on ? 'Yoqilgan, savdo yo‘q' : 'Pauzada'}</b>
          <small>{on && !live ? 'Real savdo serverda o‘chirilgan' : on ? `Signallar bo'yicha ishlayapti · ochiq: ${bot?.open ?? 0}` : 'Signallar faqat ko‘rsatiladi, savdo ochilmaydi'}</small>
        </span>
        <span className={`nx-state ${works ? 'on' : ''}`}><i />{works ? 'FAOL' : on ? 'KUTADI' : 'PAUZA'}</span>
      </div>

      {!live && (
        <p className="nx-at-live"><Ic name="warning" size={15} /> Hozir bot Binance'ga buyurtma yubormaydi va yangi pozitsiya ochmaydi. Signallar odatdagidek chiqadi.</p>
      )}

      {bot && (
        <div className="nx-at-stats">
          <div><span className="nx-mono">Har savdo</span><b>{bot.sizePct}%</b></div>
          <div><span className="nx-mono">Yelka</span><b>{bot.leverage}x</b></div>
          <div><span className="nx-mono">Limit</span><b>{bot.open}/{bot.maxPositions}</b></div>
        </div>
      )}

      <button type="button" className={`nx-btn ${on ? 'ghost' : ''}`} disabled={busy || !bot} onClick={() => void toggle(!on)}>
        <span>{busy ? 'Saqlanmoqda…' : on ? 'Pauza qilish' : 'Ishga tushirish'}</span>
        <span className="nx-btn-ic"><Ic name={on ? 'clock' : 'play'} size={16} /></span>
      </button>
      {err && <p className="nx-err"><Ic name="warning" size={14} /> {err}</p>}

      <button type="button" className="nx-disclose" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Ic name="gear" size={16} /> Sozlamalar <Ic name="arrow" size={14} className={open ? 'nx-rot' : ''} />
      </button>
      {open && bot && (
        <div className="nx-at-set">
          <div className="nx-field">
            <span>Har savdoga <small>bo'sh balansning foizi</small></span>
            <div className="nx-seg">
              {[2, 5, 10, 20].map((v) => (
                <button key={v} type="button" className={bot.sizePct === v ? 'on' : ''} disabled={busy} onClick={() => void save({ sizePct: v })}>{v}%</button>
              ))}
            </div>
          </div>
          <div className="nx-field">
            <span>Bir vaqtda <small>ko'pi bilan ochiq pozitsiya</small></span>
            <div className="nx-seg">
              {[1, 2, 3, 5].map((v) => (
                <button key={v} type="button" className={bot.maxPositions === v ? 'on' : ''} disabled={busy} onClick={() => void save({ maxPositions: v })}>{v}</button>
              ))}
            </div>
          </div>
          <p className="nx-note">
            Yelka {bot.leverage}x · 3 ta Take Profit · TP1 dan keyin stop kirish narxiga ko'chadi. {bot.sizePct}% bilan stop urilsa
            balansning taxminan {(bot.sizePct * 0.88).toFixed(1)}% i yo'qoladi.
          </p>
          <button type="button" className="nx-btn danger" onClick={() => void deleteKeys()}>
            <span>Binance kalitini o'chirish</span><span className="nx-btn-ic"><Ic name="trash" size={16} /></span>
          </button>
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
      <button type="button" className="nx-card nx-connect" onClick={() => setSheet(true)}>
        <span className="nx-bn lg" aria-hidden="true">◆</span>
        <span className="nx-connect-t">
          <span className="nx-mono">Binance Futures</span>
          <b>Hisobingizni ulang</b>
          <small>Balans, pozitsiyalar va avto-savdo shu yerda boshqariladi. Faqat Futures ruxsati — pul yechish yo'q.</small>
        </span>
        <span className="nx-btn-ic solid"><Ic name="plus" size={18} /></span>
      </button>
      {sheet && <KeySheet onClose={() => setSheet(false)} />}
    </>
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
    <div className="modal-back nx-back" onClick={onClose}>
      <div className="sheet nx-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Binance hisobini ulash">
        <span className="nx-grab" aria-hidden="true" />
        <span className="nx-mono">Binance Futures</span>
        <h3>Hisobni ulash</h3>
        <ol className="nx-steps">
          <li>Binance ilovasida qidiruvga <b>«API»</b> yozing → <b>API Management</b> → <b>Create API</b>.</li>
          <li>Faqat <b>Enable Futures</b> ni belgilang. <b>Withdrawals</b> yoqilmasin.</li>
          <li>API Key va Secret Key ni nusxalab, pastga qo'ying.</li>
        </ol>
        <button type="button" className="nx-btn ghost" onClick={openBinance}>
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
