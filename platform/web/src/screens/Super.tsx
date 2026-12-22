import { dateText, locale, tr } from '../i18n';
import { T } from '../i18n/T';
import { DaysRing, useSeq } from '../components/fx/Watch';
import { BorderBeam } from '../components/fx/Fx';
import { Ic } from '../components/Icons';
// ApexTrader Premium (Voila Super 1:1): obuna sahifasi — taqqoslash narxi, tariflar (chegirma bilan), to'lov usullari:
// Payme / Click (avtomatik) va karta orqali o'tkazma (chek yuklanadi, admin tasdiqlaydi).
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { postWithProgress, ReceiptDrop, receiptProblem, type ReceiptStage } from '../components/ReceiptDrop';
import { accountApi, useAccount, type PlanId } from '../state/account';
import { AuthScreen } from './Auth';
import { BurstCheck, GlassPayCard, KineticTitle, RollNumber, SendButton } from '../components/StripeFx';

const PERKS: [React.ReactNode, string, string][] = [
  [<Ic key="a" name="crown" size={22} />, 'Premium signallar', 'Juftlik, kirish, TP va SL — signal chiqishi bilan'],
  [<Ic key="b" name="bell" size={22} />, 'Telegram botga darhol', 'Yangi signal shaxsiy xabar bo‘lib keladi'],
  [<Ic key="c" name="target" size={22} />, '3 ta Take Profit · 1:2', 'TP1 dan keyin stop kirish narxiga ko‘chadi'],
  [<Ic key="d" name="shield" size={22} />, 'Saralangan signallar', 'Kuniga 3–4 ta, faqat kuchli trend bo‘yicha'],
  [<Ic key="e" name="trophy" size={22} />, 'Shaffof natijalar', 'Har bir signal natijasi PnL bilan ochiq'],
];

const fmt = (n: number) => n.toLocaleString('ru-RU').replace(/[, ]/g, ' ');

/** Rasmni chek sifatida yuborish uchun kichraytiradi (PDF o'zgarishsiz). */
export async function fileToDataUrl(f: File): Promise<string> {
  if (f.type === 'application/pdf') {
    return await new Promise((ok, fail) => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result));
      r.onerror = () => fail(r.error);
      r.readAsDataURL(f);
    });
  }
  const url = URL.createObjectURL(f);
  try {
    const img = await new Promise<HTMLImageElement>((ok, fail) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => fail(new Error('img'));
      i.src = url;
    });
    const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * scale);
    c.height = Math.round(img.naturalHeight * scale);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

type Kind = 'card' | 'visa' | 'visauzs' | 'usdt_trc20' | 'usdt_bep20';
const isUsdt = (k: Kind) => k === 'usdt_trc20' || k === 'usdt_bep20';
function CardPay({ plan, amount, usd, kind = 'card', onDone, onClose }: { plan: PlanId; amount: number; usd: number; kind?: Kind; onDone: (orderId: number) => void; onClose: () => void }) {
  const { me } = useAccount();
  const card = (kind === 'visa' ? me.billing.visa : kind === 'visauzs' ? me.billing.visauzs : me.billing.card) ?? { number: '', owner: '', bank: '' };
  const net = kind === 'usdt_trc20' ? 'trc20' : 'bep20';
  const addr = isUsdt(kind) ? me.billing.usdt?.[net] ?? '' : '';
  const [copied, setCopied] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [stage, setStage] = useState<ReceiptStage>('idle');
  const [progress, setProgress] = useState(0);
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const pickId = useRef(0);

  /** Fayl tanlandi/tashlandi: tekshiramiz, rasmni siqamiz (progress bilan), so'ng «tayyor». */
  const pick = async (f: File) => {
    const problem = receiptProblem(f);
    if (problem) {
      setFile(null);
      setStage('error');
      setErr(problem);
      return;
    }
    const id = ++pickId.current;
    setErr(null);
    setFile(f);
    setDataUrl(null);
    setStage('preparing');
    setProgress(0);
    // Siqish bir zumda tugashi ham mumkin — foiz silliq o'sib boradi, tayyor bo'lgach 100% ga yetadi.
    let shown = 0;
    const tick = window.setInterval(() => {
      shown = Math.min(0.9, shown + (0.9 - shown) * 0.18 + 0.02);
      if (pickId.current === id) setProgress(shown);
    }, 60);
    try {
      const [url] = await Promise.all([fileToDataUrl(f), new Promise((r) => setTimeout(r, 650))]);
      if (pickId.current !== id) return;
      setDataUrl(url);
      setProgress(1);
      window.setTimeout(() => pickId.current === id && setStage('ready'), 220);
    } catch {
      if (pickId.current !== id) return;
      setFile(null);
      setStage('error');
      setErr("Chekni o'qib bo'lmadi — boshqa rasm tanlang");
    } finally {
      clearInterval(tick);
    }
  };
  const submit = async () => {
    if (!file || !dataUrl || stage !== 'ready') return setErr('Avval chekni yuklang');
    setBusy(true);
    setErr(null);
    setStage('uploading');
    setProgress(0);
    const r = await postWithProgress<{ id?: number; message?: string }>('billing/card', { plan, receipt: dataUrl, kind }, setProgress);
    setBusy(false);
    if (!r.ok || !r.body.id) {
      setStage('ready');
      return setErr(r.body.message ?? "Yuborib bo'lmadi — internetni tekshirib, qayta urinib ko'ring");
    }
    setStage('done');
    const orderId = r.body.id;
    window.setTimeout(() => onDone(orderId), 1100);
  };
  return createPortal(
    <div className="modal-back" onClick={onClose}>
      <div className="sheet card-pay" onClick={(e) => e.stopPropagation()}>
        <h3><Ic name="card" size={22} /> {isUsdt(kind) ? `USDT (${net.toUpperCase()}) orqali to'lash` : "Karta orqali to'lash"}</h3>
        <ol className="card-steps">
          {isUsdt(kind) ? (
            <li>
              <T s="Quyidagi manzilga **{0}** yuboring — faqat **{1}** tarmog'i:" v={[`${usd} USDT`, net === 'trc20' ? 'TRC20 (Tron)' : 'BEP20 (BNB Smart Chain)']} />
              <button type="button" className={`usdt-addr ${copied ? 'ok' : ''}`} onClick={() => { void navigator.clipboard?.writeText(addr).then(() => setCopied(true)); }}>
                <span className="usdt-net">{net === 'trc20' ? 'TRON · TRC20' : 'BNB CHAIN · BEP20'}</span>
                <code>{addr}</code>
                <small>{copied ? '✓ Nusxalandi' : 'Bosing — manzil nusxalanadi'}</small>
              </button>
              <small className="muted usdt-warn">Boshqa tarmoq orqali yuborilgan mablag' qaytmaydi. Birja komissiyasini hisobga oling: hamyonga to'liq {usd} USDT kelishi kerak.</small>
            </li>
          ) : (
          <li>
              {kind === 'visa' ? (
                <>
                  <T s="Quyidagi Visa kartaga **{0}** o'tkazing:" v={[`$${usd}`]} />
                </>
              ) : kind === 'visauzs' ? (
                <>
                  <T s="Quyidagi Visa (so'm) kartaga **{0} so'm** o'tkazing:" v={[fmt(amount)]} />
                </>
              ) : (
                <>
                  <T s="Quyidagi kartaga **{0} so'm** o'tkazing:" v={[fmt(amount)]} />
                </>
              )}
              <GlassPayCard
                number={card.number}
                owner={card.owner}
                bank={card.bank}
                kind={kind === 'card' ? 'card' : 'visa'}
                amount={kind === 'visa' ? `$${usd}` : `${fmt(amount)} so'm`}
              />
            </li>
          )}
          <li>
            {isUsdt(kind) ? "O'tkazma skrinshotini (TxID ko'rinib tursin) yuklang:" : "To'lov chekini (skrinshot yoki PDF) yuklang:"}
            <ReceiptDrop
              stage={stage}
              file={file}
              progress={progress}
              error={err}
              onPick={(f) => void pick(f)}
              onOver={(over) => setStage((st) => (over ? (st === 'idle' || st === 'error' || st === 'ready' ? 'over' : st) : st === 'over' ? (file && dataUrl ? 'ready' : 'idle') : st))}
            />
          </li>
          <li>Tekshiruvdan so'ng (odatda bir necha daqiqa) Premium avtomatik yoqiladi.</li>
        </ol>
        {err && stage !== 'error' && <p className="auth-error">{err}</p>}
        <SendButton
          stage={stage === 'uploading' ? 'busy' : stage === 'done' ? 'done' : 'idle'}
          progress={progress}
          disabled={busy || stage !== 'ready'}
          onClick={submit}
          label="Chekni yuborish"
          busyLabel="Chek yuborilmoqda…"
          doneLabel="Chek yuborildi"
        />
        <button type="button" className="btn btn-text" onClick={onClose}>
          Bekor qilish
        </button>
      </div>
    </div>,
    document.body,
  );
}

/** Gradient → flow: sarlavha ortida sekin oqib yuruvchi rang lentalari (faqat transform). */
function SuperFlow() {
  return (
    <div className="super-flow" aria-hidden="true">
      <i className="sf1" />
      <i className="sf2" />
      <i className="sf3" />
    </div>
  );
}

export function SuperPage({ onClose, onStats }: { onClose?: () => void; onStats?: () => void }) {
  const { me, premium, refresh } = useAccount();
  const plans = me.billing.plans;
  const perksRef = useSeq<HTMLUListElement>();
  const [plan, setPlan] = useState<PlanId>(() => (plans.find((p) => p.id === 'quarter') ?? plans[0])?.id ?? 'quarter');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needAuth, setNeedAuth] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const [cardOpen, setCardOpen] = useState(false);
  const [cardKind, setCardKind] = useState<Kind>('card');
  const [review, setReview] = useState<{ id: number; status: string } | null>(null);
  const sel = plans.find((p) => p.id === plan) ?? plans[0];
  const anchor = me.billing.anchor;

  // To'lovdan qaytganda (#/shop?paid=ID) yoki chek yuborilgach — buyurtma holatini kuzatamiz.
  useEffect(() => {
    const fromHash = /[?&]paid=(\d+)/.exec(location.hash)?.[1];
    const id = review?.id ?? (fromHash ? Number(fromHash) : null);
    if (!id) return;
    let tries = 0;
    let stop = false;
    const tick = async () => {
      const r = await accountApi<{ status?: string }>(`billing/order?id=${id}`);
      if (stop) return;
      if (r.ok && r.body.status === 'paid') {
        await refresh();
        setCelebrate(true);
        setReview(null);
        history.replaceState(null, '', '#/premium');
        return;
      }
      if (r.ok && r.body.status === 'rejected') return setReview({ id, status: 'rejected' });
      if (++tries < 400 && (!r.ok || r.body.status === 'pending' || r.body.status === 'review')) setTimeout(tick, review ? 8000 : 3000);
    };
    void tick();
    return () => {
      stop = true;
    };
  }, [refresh, review?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const pay = async (provider: 'payme' | 'click' | 'paynet' | Kind | 'telegram') => {
    if (!me.user) return setNeedAuth(true);
    if (provider === 'card' || provider === 'visa' || provider === 'visauzs' || provider === 'usdt_trc20' || provider === 'usdt_bep20') {
      setCardKind(provider);
      return setCardOpen(true);
    }
    if (provider === 'telegram') {
      // Oynani darhol ochamiz (iOS Safari popup blokidan qochish uchun), havolani keyin beramiz.
      const w = window.open('', '_blank');
      setBusy('telegram');
      const r = await accountApi<{ url?: string; message?: string }>('billing/telegram', { method: 'POST', body: '{}' });
      setBusy(null);
      if (!r.ok || !r.body.url) {
        w?.close();
        return setError(r.body.message ?? "Telegram botni ochib bo'lmadi");
      }
      if (w) w.location.href = r.body.url;
      else location.href = r.body.url;
      return;
    }
    setBusy(provider);
    setError(null);
    const r = await accountApi<{ payUrl?: string; message?: string }>('billing/order', { method: 'POST', body: JSON.stringify({ plan, provider }) });
    setBusy(null);
    if (!r.ok || !r.body.payUrl) return setError(r.body.message ?? "To'lovni boshlab bo'lmadi");
    location.href = r.body.payUrl;
  };

  if (needAuth) {
    return (
      <div className="page">
        <AuthScreen initial="register" title="Obuna uchun profil yarating" onDone={() => setNeedAuth(false)} onSkip={() => setNeedAuth(false)} />
      </div>
    );
  }

  if (premium) {
    return (
      <div className="super super-active">
        <BorderBeam duration={6} from="#7B83FF" to="#2ED3CE" width={2} />
        <SuperFlow />
        <div className="super-badge">PREMIUM</div>
        {me.expiresAt && !me.admin && <DaysRing expiresAt={me.expiresAt} total={plans.find((p) => p.id === me.plan)?.days ?? 30} />}
        {celebrate ? <BurstCheck label="Tabriklaymiz! Premium yoqildi" /> : <h2>Siz Premium'dasiz</h2>}
        <p className="muted">
          {me.admin ? 'Admin hisobi' : `${plans.find((p) => p.id === me.plan)?.label ?? 'Premium'} obuna`}
          {me.expiresAt && !me.admin ? ` · ${tr(`${new Date(me.expiresAt).toLocaleDateString(locale())} gacha`)}` : ''}
        </p>
        <ul ref={perksRef} className="super-perks wseq">
          {PERKS.map(([i, t]) => (
            <li key={t}>
              <span>{i}</span>
              <b>{t}</b>
              <em>✓</em>
            </li>
          ))}
        </ul>
        {onStats && (
          <button type="button" className="btn btn-primary btn-lg" onClick={onStats}>
            Natijalarni ko'rish
          </button>
        )}
        {onClose && (
          <button type="button" className="btn btn-text" onClick={onClose}>
            Davom etish
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="super">
      <BorderBeam duration={6} from="#E2361A" to="#2ED3CE" width={2} />
      <SuperFlow />
      <div className="super-badge">PREMIUM</div>
      <KineticTitle lines={['Premium', 'signallar —', 'birinchi bo‘lib.']} />
      {me.billing.hike && <HikeTimer at={me.billing.hike.at} factor={me.billing.hike.factor} />}
      <button type="button" className="prem-free" onClick={() => (location.hash = '#/wallet')}>
        <span className="prem-free-ico"><Ic name="gift" size={22} /></span>
        <span>
          <b>Balansni to'ldirsangiz — Premium va avto-bot bepul!</b>
          <small>Premium sotib olmasdan: balansni to'ldiring, signallar va avto-savdo o'zi ishlaydi</small>
        </span>
        <Ic name="arrow" size={18} />
      </button>

      {anchor && sel && (
        <div className="price-anchor">
          <span>
            <Ic name="sparkle" size={16} /> {anchor.label}: <s>{`${fmt(anchor.uzs)} so'm`}</s>
          </span>
          <b>
            <T s="Bizda atigi {0} so'm!" v={[<RollNumber value={sel.uzs} format={fmt} />]} />
          </b>
        </div>
      )}

      {plans.length > 0 && (
        <div className={`plan-grid n${Math.min(3, plans.length)}`} role="radiogroup" aria-label="Tarif">
          {plans.map((p) => {
            const off = p.oldUzs && p.oldUzs > p.uzs ? Math.round((1 - p.uzs / p.oldUzs) * 100) : 0;
            return (
              <button key={p.id} type="button" role="radio" aria-checked={plan === p.id} className={`plan-card ${plan === p.id ? 'on' : ''} ${p.id === 'quarter' ? 'popular' : ''}`} onClick={() => setPlan(p.id)}>
                {p.id === 'quarter' && <span className="plan-pop">Ommabop</span>}
                {(() => { const d = p.oldUsd && p.oldUsd > p.usd ? Math.round((1 - p.usd / p.oldUsd) * 100) : off || p.save; return d > 0 ? <span className="plan-tag">−{d}%</span> : null; })()}
                <b className="plan-name">{p.label ?? p.name}</b>
                {p.oldUzs && p.oldUzs > p.uzs ? <s className="plan-old">{fmt(p.oldUzs)}</s> : null}
                {p.oldUsd && p.oldUsd > p.usd ? <s className="plan-old">${p.oldUsd}</s> : null}
                <span className="plan-price">
                  <RollNumber value={p.usd} format={(n) => `$${n}`} />
                </span>
                <small className="muted">≈ {`${fmt(p.uzs)} so'm`}{p.id !== 'month' ? <> · <span>{`$${p.perMonth}/oy`}</span></> : ''}</small>
              </button>
            );
          })}
        </div>
      )}

      <ul ref={perksRef} className="super-perks wseq">
        {PERKS.map(([i, t, d]) => (
          <li key={t}>
            <span>{i}</span>
            <div>
              <b>{t}</b>
              <small>{d}</small>
            </div>
          </li>
        ))}
      </ul>

      {review?.status === 'rejected' ? (
        <p className="auth-error">Chek tasdiqlanmadi. To'lov summasi va chekni tekshirib, qayta yuboring yoki biz bilan bog'laning.</p>
      ) : review ? (
        <div className="review-note"><Ic name="clock" size={18} /> Chekingiz tekshirilmoqda. Tasdiqlangach, Premium o'zi yoqiladi — bu sahifani yopsangiz ham bo'ladi.</div>
      ) : null}

      {me.billing.providers.length > 0 ? (
        <div className="pay-buttons">
          {me.billing.providers.includes('payme') && (
            <button type="button" className="btn btn-pay payme" disabled={!!busy} onClick={() => pay('payme')}>
              {busy === 'payme' ? 'Kuting…' : "Payme orqali to'lash"}
            </button>
          )}
          {me.billing.providers.includes('click') && (
            <button type="button" className="btn btn-pay click" disabled={!!busy} onClick={() => pay('click')}>
              {busy === 'click' ? 'Kuting…' : "Click orqali to'lash"}
            </button>
          )}
          {me.billing.providers.includes('paynet') && (
            <button type="button" className="btn btn-pay paynet" disabled={!!busy} onClick={() => pay('paynet')}>
              {busy === 'paynet' ? 'Kuting…' : "Paynet orqali to'lash"}
            </button>
          )}
          {me.billing.providers.includes('card') && (
            <button type="button" className="btn btn-pay card" disabled={!!busy} onClick={() => pay('card')}>
              <Ic name="card" size={18} /> Karta orqali (Uzcard / Humo)
            </button>
          )}
          {me.billing.providers.includes('visauzs') && (
            <button type="button" className="btn btn-pay visa" disabled={!!busy} onClick={() => pay('visauzs')}>
              <Ic name="card" size={18} /> Visa karta (so'm)
            </button>
          )}
          {me.billing.providers.includes('visa') && (
            <button type="button" className="btn btn-pay visa" disabled={!!busy} onClick={() => pay('visa')}>
              <Ic name="globe" size={18} /> Visa / Mastercard ($)
            </button>
          )}
          {me.billing.providers.includes('usdt_trc20') && (
            <button type="button" className="btn btn-pay usdt" disabled={!!busy} onClick={() => pay('usdt_trc20')}>
              <span className="usdt-ico">₮</span> USDT · TRC20
            </button>
          )}
          {me.billing.providers.includes('usdt_bep20') && (
            <button type="button" className="btn btn-pay usdt bep" disabled={!!busy} onClick={() => pay('usdt_bep20')}>
              <span className="usdt-ico">₮</span> USDT · BEP20
            </button>
          )}
          {me.billing.telegram && (
            <button type="button" className="btn btn-pay telegram" disabled={!!busy} onClick={() => pay('telegram')}>
              {busy === 'telegram' ? 'Kuting…' : "Telegram bot orqali to'lash"}
            </button>
          )}
        </div>
      ) : (
        <p className="vh-note">To'lov tizimi tez orada ulanadi.</p>
      )}
      <p className="super-fine pay-terms" role="note">
        <b>Bir martalik to'lov.</b> Premium avtomatik uzaytirilmaydi va kartangizdan qayta pul yechilmaydi.
        Bekor qilish shart emas: tanlangan muddat tugagach Premium o'zi to'xtaydi. Davom ettirish uchun qayta to'laysiz.
      </p>
      {error && <p className="auth-error">{error}</p>}
      <p className="super-fine muted">Obuna avtomatik yangilanmaydi — muddati tugagach qayta to'laysiz. Payme, Click va Paynet'da to'lov so'mda.</p>
      {cardOpen && sel && (
        <CardPay
          kind={cardKind}
          plan={sel.id}
          amount={sel.uzs}
          usd={sel.usd}
          onClose={() => setCardOpen(false)}
          onDone={(id) => {
            setCardOpen(false);
            setReview({ id, status: 'review' });
          }}
        />
      )}
    </div>
  );
}

/** Narx oshishigacha qolgan vaqt: «ulgurib qoling» taymeri (har soniya yangilanadi). */
function HikeTimer({ at, factor }: { at: number; factor: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, at - now);
  if (!left) return null;
  const d = Math.floor(left / 864e5);
  const h = Math.floor((left % 864e5) / 36e5);
  const m = Math.floor((left % 36e5) / 6e4);
  const s = Math.floor((left % 6e4) / 1e3);
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = dateText(new Date(new Date(at).toLocaleString('en-US', { timeZone: 'Asia/Tashkent' })));
  return (
    <div className="price-anchor hike-timer" role="timer">
      <span>
        <Ic name="sparkle" size={16} /> {`${date}dan narxlar ${factor} barobar oshadi — ulgurib qoling!`}
      </span>
      <b style={{ fontVariantNumeric: 'tabular-nums' }}>
        {d > 0 ? `${d} kun ` : ''}
        {pad(h)}:{pad(m)}:{pad(s)}
      </b>
    </div>
  );
}
