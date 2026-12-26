// Binance qo'llanmasi (egasi 2026-12-22): Futures hisobini ochishdan kalitni ulashgacha, bitta tugma — bitta qadam.
// Manba: Binance FAQ 360002502072 (API kalit), 360033772992 (Futures hisobi), 360033773532 (o'tkazma), 360041513552 (rejim).
// Muhim qoida: IP cheklovi yo'q oddiy (HMAC) kalitga Binance faqat o'qish ruxsatini beradi — «Default Security Controls» shuning uchun alohida qadam.
import { T } from '../i18n/T';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Ic } from '../components/Icons';
import { Art3D, type ArtKind } from './Art3D';
import { haptic } from '../engine/tgui';
import { openBinance } from '../engine/binance';
import { BnMark } from './BnMark';

export const GUIDE: { t: string; why: string; do: string[]; warn?: string }[] = [
  {
    t: 'Hisobni tayyorlang', why: 'Bu uchtasi bo\'lmasa, Binance kalit yaratishga ruxsat bermaydi.',
    do: ['Shaxsni tasdiqlang: Verification bo\'limi', 'Ikki bosqichli himoyani (2FA) yoqing', 'Spot hisobga istalgan summa kiritilgan bo\'lsin'],
  },
  {
    t: 'Futures hisobini oching', why: 'Kalitdan oldin qilinadi. Oldin yaratilgan kalitda Futures ruxsati yoqilmaydi.',
    do: ['[[Futures]] bo\'limiga kiring', '[[Open Account]] ni bosing', 'Tajribangizni tanlang, shartlarni o\'qing va [[Open Now]] ni bosing'],
  },
  {
    t: 'USDT ni Futures\'ga o\'tkazing', why: 'Savdo faqat Futures hisobidagi puldan ochiladi, Spot\'dagi pul ishlatilmaydi.',
    do: ['Futures sahifasida [[Transfer]] ni bosing', '[[Spot]] dan [[USDⓈ-M Futures]] ga, tanga [[USDT]]', 'Summani yozing va [[Confirm]]'],
  },
  {
    t: 'One-Way Mode ni tanlang', why: 'Hedge Mode\'da avto-savdo ishlamaydi.',
    do: ['Futures sozlamalarida [[Position Mode]] ni oching', '[[One-Way Mode]] ni tanlang'],
    warn: 'Ochiq pozitsiya yoki order turganda bu sozlama o\'zgarmaydi.',
  },
  {
    t: 'API kalit yarating', why: 'Kalit ilovaga parolsiz, cheklangan ruxsat beradi.',
    do: ['Qidiruvga «API» yozing va [[API Management]] ni oching', '[[Create API]], keyin [[System generated]]', 'Nom bering, masalan Apexory, va kod bilan tasdiqlang', '[[API Key]] va [[Secret Key]] ni nusxalang'],
    warn: 'Secret Key odatda faqat bir marta ko\'rsatiladi. Uni hech kimga, hatto bizga ham yubormang: faqat shu ilovadagi maydonga qo\'ying, eslatma yoki chatda saqlamang.',
  },
  {
    t: 'Futures ruxsatini yoqing', why: 'Shu qadamsiz ilova balansni ko\'radi, lekin savdo ocholmaydi.',
    do: ['Kalit yonidagi tahrirlashni bosing: [[Edit restrictions]]', '[[Enable Futures]] ni belgilang', 'Boshqa ruxsatlarni yoqmang, ayniqsa [[Enable Withdrawals]] ni: u o\'chiq qolsin', '[[Save]] ni bosing va tasdiqlang'],
    warn: 'Belgi bosilmasa: API Management sahifasida [[Default Security Controls]] yoqilgan. IP cheklovi yo\'q kalitga u faqat o\'qishga ruxsat beradi. Avval keraksiz eski kalitlarni o\'chiring. Keyin belgini olib tashlab, xavf ogohlantirishini o\'qib tasdiqlang. Bu butun hisobdagi kalitlarga ta\'sir qiladi va himoyani kamaytiradi.',
  },
];

/** Har qadamning shakli: tasdiqlash, Futures, pul o'tkazish, bitta yo'nalish, kalit, ruxsat. */
const ART: readonly ArtKind[] = ['shield', 'candles', 'stack', 'arrow', 'key', 'lock'];

const FIX: [string, string][] = [
  ['Enable Futures bosilmayapti', 'Uch sababi bor: kalit Futures hisobidan oldin yaratilgan, Default Security Controls yoqilgan yoki Portfolio Margin yoqilgan. Birinchisida yangi kalit yarating.'],
  ['Kalit bir muddatdan keyin savdo qilmay qo\'ydi', 'IP cheklovi yo\'q kalitda Futures ruxsati odatda 90 kundan keyin o\'chadi. API Management\'da uni qayta yoqing.'],
  ['Secret Key yo\'qoldi', 'Uni qayta ko\'rib bo\'lmaydi. Eski kalitni o\'chiring va yangisini yarating.'],
  ['Balans 0 ko\'rinyapti', 'Pul Spot hisobda turibdi. 3-qadamdagidek USDⓈ-M Futures\'ga o\'tkazing.'],
];

/** Qo'llanma oynasi: qadamma-qadam. onDone — «kalitlarni qo'yish» (ulash oynasidan ochilganda u shunchaki yopiladi). */
export function BinanceGuide({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [i, setI] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLHeadingElement>(null);
  const go = (n: number) => { haptic(); setI(n); };
  useEffect(() => { box.current?.scrollTo({ top: 0 }); head.current?.focus({ preventScroll: true }); }, [i]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', esc, true);
    return () => window.removeEventListener('keydown', esc, true);
  }, [onClose]);
  const last = i === GUIDE.length;     // oxirgi sahifa: muammolar
  const s = GUIDE[i];
  return createPortal(
    <div className="modal-back nx-back bg-back" onClick={onClose}>
      <div ref={box} className="sheet nx-sheet bg-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Binance qo'llanmasi">
        <header className="bg-h">
          <BnMark size={34} />
          <b>Binance qo'llanmasi</b>
          <button type="button" onClick={onClose} aria-label="Yopish"><Ic name="close" size={20} /></button>
        </header>
        <nav className="bg-bar" aria-label="Qadamlar">
          {[...GUIDE.map((g) => g.t), 'Muammo chiqsa'].map((t, n) => <button key={t} type="button" className={n <= i ? 'on' : ''} aria-label={t} aria-current={n === i ? 'step' : undefined} onClick={() => go(n)}><i /></button>)}
        </nav>
        <div key={i} className="bg-body">
          <Art3D kind={last ? 'plug' : ART[i]} size={92} className="sh-art" />
          <h3 ref={head} tabIndex={-1}>{last ? 'Muammo chiqsa' : s.t}</h3>
          {last ? (
            <dl className="bg-fix">{FIX.map(([q, a]) => <div key={q}><dt>{q}</dt><dd>{a}</dd></div>)}</dl>
          ) : (
            <>
              <p className="bg-why">{s.why}</p>
              <ol className="bn-steps bg-do">{s.do.map((d, n) => <li key={n}><T s={d} /></li>)}</ol>
              {s.warn && <p className="bg-warn"><Ic name="warning" size={17} /><T s={s.warn} /></p>}
              <button type="button" className="nx-text-btn bg-open" onClick={() => openBinance()}>Binance ilovasini ochish</button>
            </>
          )}
        </div>
        <footer className="bg-foot">
          {i > 0 && <button type="button" className="nx-btn ghost" onClick={() => go(i - 1)}><span>Orqaga</span></button>}
          {last
            ? <button type="button" className="nx-btn" onClick={onDone}><span>Kalitlarni qo'yish</span><span className="nx-btn-ic"><Ic name="check" size={16} /></span></button>
            : <button type="button" className="nx-btn" onClick={() => go(i + 1)}><span>{i === GUIDE.length - 1 ? 'Bajardim' : 'Keyingi qadam'}</span><span className="nx-btn-ic"><Ic name="arrow" size={16} /></span></button>}
        </footer>
      </div>
    </div>,
    document.body,
  );
}

/** Qo'llanmani ochadigan qator (ulash kartasi, ulash oynasi va kalit tekshiruvida). */
export function GuideLink({ onDone }: { onDone?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="bg-link" onClick={() => { haptic(); setOpen(true); }}>
        <span><b>To'liq qo'llanma</b><small>Futures'dan API kalitgacha 6 qadam</small></span><Ic name="arrow" size={17} />
      </button>
      {open && <BinanceGuide onClose={() => setOpen(false)} onDone={() => { setOpen(false); onDone?.(); }} />}
    </>
  );
}
