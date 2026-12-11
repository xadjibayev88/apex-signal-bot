// «Kartalarim»: foydalanuvchi o'z kartalarini qo'shadi (Visa, Mastercard, Humo, Uzcard, UnionPay, Mir, Amex, boshqa).
// Kartalar faqat shu qurilmada saqlanadi va yechib olishda bir bosishda tanlanadi.
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Ic } from '../components/Icons';
import { addCard, BRANDS, cardProblem, detectBrand, formatNumber, maskNumber, removeCard, useCards, type Brand, type UserCard } from '../state/cards';
import { detectBank } from '../state/banks';
import './cards-sheet.css';

export function BrandMark({ brand }: { brand: Brand }) {
  if (brand === 'visa') return <span className="bm bm-visa">VISA</span>;
  if (brand === 'mastercard') return <span className="bm bm-mc" aria-label="Mastercard"><i /><i /></span>;
  if (brand === 'humo') return <span className="bm bm-humo">HUMO</span>;
  if (brand === 'uzcard') return <span className="bm bm-uz">UZCARD</span>;
  if (brand === 'unionpay') return <span className="bm bm-up">UnionPay</span>;
  if (brand === 'mir') return <span className="bm bm-mir">МИР</span>;
  if (brand === 'amex') return <span className="bm bm-amex">AMEX</span>;
  return <span className="bm"><Ic name="card" size={18} /></span>;
}

export function MiniCard({ c, onRemove }: { c: UserCard; onRemove?: () => void }) {
  return (
    <UcFrame c={c}>
      <div className="uc-num">{formatNumber(c.number).replace(/^(\d{4} )(\d{4} )(\d{4} )/, '•••• •••• •••• ')}</div>
      <div className="uc-bot"><span>{c.holder || 'KARTA EGASI'}</span><span>{c.exp}</span></div>
      {onRemove && <button type="button" className="uc-del" onClick={onRemove} aria-label="Kartani o'chirish"><Ic name="trash" size={15} /></button>}
    </UcFrame>
  );
}

/** Karta foni: bank BIN bo'yicha topilsa — bank ranglari va nomi, aks holda to'lov tizimi rangi. */
function UcFrame({ c, children }: { c: UserCard; children: ReactNode }) {
  const bank = detectBank(c.number.replace(/\D/g, ''));
  return (
    <div className={`uc uc-${c.brand}${bank ? ' uc-bank' : ''}`} key={bank?.id ?? c.brand} style={bank ? ({ '--b1': bank.c1, '--b2': bank.c2 } as CSSProperties) : undefined}>
      <div className="uc-top">
        <span className="uc-left"><span className="uc-chip" />{bank && <span className="uc-bname">{bank.name}</span>}</span>
        <BrandMark brand={c.brand} />
      </div>
      {children}
    </div>
  );
}

function AddForm({ onDone }: { onDone: () => void }) {
  const [digits, setDigits] = useState('');
  const [brand, setBrand] = useState<Brand | null>(null);
  const [holder, setHolder] = useState('');
  const [exp, setExp] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const auto = useMemo(() => detectBrand(digits), [digits]);
  const bank = useMemo(() => detectBank(digits), [digits]);
  const b = brand ?? auto ?? 'other';
  const save = () => {
    const p = cardProblem(b, digits, exp);
    if (p) return setErr(p);
    addCard({ brand: b, number: digits, holder: holder.trim().toUpperCase(), exp });
    onDone();
  };
  return (
    <div className="cs-form">
      <MiniCard c={{ id: 'p', brand: b, number: digits.padEnd(16, '•').slice(0, 16), holder: holder.toUpperCase(), exp: exp || 'OO/YY', added: 0 }} />
      <div className="cs-brands" role="radiogroup" aria-label="To'lov tizimi">
        {BRANDS.map((x) => (
          <button key={x.id} type="button" role="radio" aria-checked={b === x.id} className={b === x.id ? 'on' : ''} onClick={() => setBrand(x.id)}>{x.label}</button>
        ))}
      </div>
      <label className="bn-field"><span>Karta raqami</span>
        <span className="bn-row"><input inputMode="numeric" autoComplete="cc-number" placeholder="0000 0000 0000 0000" value={formatNumber(digits)}
          onChange={(e) => { setErr(null); setBrand(null); setDigits(e.target.value.replace(/\D/g, '').slice(0, 19)); }} /></span>
        {digits.length >= 6 && (
          <small className={`cs-detect ${bank ? 'ok' : ''}`} key={bank?.id ?? auto ?? 'x'}>
            {bank ? `✓ ${bank.name} · ${BRANDS.find((x) => x.id === b)?.label ?? ''}` : auto ? `${BRANDS.find((x) => x.id === auto)?.label} · bank aniqlanmadi` : "To'lov tizimi aniqlanmadi — pastdan tanlang"}
          </small>
        )}
      </label>
      <div className="cs-two">
        <label className="bn-field"><span>Egasining ismi</span>
          <span className="bn-row"><input autoComplete="cc-name" placeholder="ISM FAMILIYA" value={holder} onChange={(e) => setHolder(e.target.value.slice(0, 32))} /></span>
        </label>
        <label className="bn-field cs-exp"><span>Muddati</span>
          <span className="bn-row"><input inputMode="numeric" autoComplete="cc-exp" placeholder="OO/YY" value={exp}
            onChange={(e) => { setErr(null); const d = e.target.value.replace(/\D/g, '').slice(0, 4); setExp(d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d); }} /></span>
        </label>
      </div>
      {err && <p className="auth-error">{err}</p>}
      <p className="cs-note"><Ic name="shield" size={14} /> Karta faqat shu telefonda saqlanadi. CVV kod hech qachon so'ralmaydi.</p>
      <button type="button" className="btn btn-primary btn-lg" onClick={save}>Kartani qo'shish</button>
    </div>
  );
}

export function CardsSheet({ onClose }: { onClose: () => void }) {
  const cards = useCards();
  const [adding, setAdding] = useState(cards.length === 0);
  return createPortal(
    <div className="modal-back" onClick={onClose}>
      <div className="sheet wl-sheet cs-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="cs-head">
          <h3>{adding ? "Karta qo'shish" : 'Kartalarim'}</h3>
          {!adding && <button type="button" className="cs-add" onClick={() => setAdding(true)}><Ic name="plus" size={16} /> Qo'shish</button>}
          {adding && cards.length > 0 && <button type="button" className="cs-add ghost" onClick={() => setAdding(false)}>Orqaga</button>}
        </div>
        {adding ? (
          <AddForm onDone={() => setAdding(false)} />
        ) : (
          <div className="cs-list">
            {cards.map((c, i) => <div key={c.id} className="cs-item" style={{ ['--k' as string]: i }}><MiniCard c={c} onRemove={() => removeCard(c.id)} /></div>)}
            <p className="cs-note">Yechib olishda shu kartalardan birini bir bosishda tanlaysiz ({cards.map((c) => maskNumber(c.number)).join(', ')}).</p>
          </div>
        )}
        <button type="button" className="btn btn-text" onClick={onClose}>Yopish</button>
      </div>
    </div>,
    document.body,
  );
}
