// «Kartalarim»: foydalanuvchi o'z kartalarini qo'shadi (Visa, Mastercard, Humo, Uzcard, UnionPay, Mir, Amex, boshqa).
// Kartalar faqat shu qurilmada saqlanadi va yechib olishda bir bosishda tanlanadi.
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Ic } from '../components/Icons';
import { addCard, BRANDS, cardProblem, detectBrand, formatNumber, maskNumber, removeCard, useCards, type Brand, type UserCard } from '../state/cards';
import { LIGHT_ART, artOptions, bankInitials, bankPattern, cardArt, detectBank, type Bank } from '../state/banks';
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

/** Karta foni: bank BIN bo'yicha topilsa — bank rangi, naqshi, logotipi va nomi; aks holda to'lov tizimi rangi. */
function UcFrame({ c, children }: { c: UserCard; children: ReactNode }) {
  const digits = c.number.replace(/\D/g, '');
  const bank = detectBank(digits);
  const art = cardArt(digits, c.brand, c.art);
  if (art) {
    return (
      <div className={`uc uc-photo${LIGHT_ART.has(art) ? ' uc-light' : ''}`} key={art} style={{ backgroundImage: `url(./${art})` }} aria-label={`${bank?.name ?? ''} ${c.brand}`}>
        {children}
      </div>
    );
  }
  return (
    <div className={`uc uc-${c.brand}${bank ? ' uc-bank' : ''}`} key={bank?.id ?? c.brand} style={bank ? ({ '--b1': bank.c1, '--b2': bank.c2 } as CSSProperties) : undefined}>
      {bank && <CardArt pat={bankPattern(bank.id)} />}
      <div className="uc-top">
        {bank ? <BankBadge bank={bank} /> : <span className="uc-chip" />}
        <BrandMark brand={c.brand} />
      </div>
      {bank && (
        <div className="uc-mid">
          <span className="uc-chip" />
          <svg className="uc-nfc" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="M8.5 8.5a5 5 0 0 1 0 7" /><path d="M12 6a8.5 8.5 0 0 1 0 12" /><path d="M15.5 3.5a12 12 0 0 1 0 17" />
          </svg>
        </div>
      )}
      {children}
    </div>
  );
}

function BankBadge({ bank }: { bank: Bank }) {
  if (bank.logo && bank.wide) return <span className="uc-emb wide"><img src={`./bank-${bank.logo}`} alt={bank.name} /></span>;
  return (
    <span className="uc-left">
      <span className="uc-emb">{bank.logo ? <img src={`./bank-${bank.logo}`} alt="" /> : <b>{bankInitials(bank.name)}</b>}</span>
      <span className="uc-bname">{bank.name}</span>
    </span>
  );
}

/** Kartadagi naqsh (har bankda o'zi): to'lqinlar, doiralar, chiziqlar, relyef yoki nuqtalar. */
function CardArt({ pat }: { pat: number }) {
  return (
    <svg className="uc-art" viewBox="0 0 340 214" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {pat === 0 && [0, 1, 2, 3, 4, 5].map((i) => <path key={i} d={`M-20 ${150 + i * 14} C 80 ${90 + i * 14}, 200 ${210 + i * 10}, 360 ${110 + i * 14}`} />)}
      {pat === 1 && [0, 1, 2, 3, 4].map((i) => <circle key={i} cx="300" cy="20" r={40 + i * 34} />)}
      {pat === 2 && Array.from({ length: 14 }, (_, i) => <path key={i} d={`M${120 + i * 22} 214 L${220 + i * 22} 0`} />)}
      {pat === 3 && [0, 1, 2, 3, 4, 5, 6].map((i) => <ellipse key={i} cx="260" cy="190" rx={50 + i * 26} ry={30 + i * 18} transform="rotate(-18 260 190)" />)}
      {pat === 4 && Array.from({ length: 60 }, (_, i) => <circle key={i} className="dot" cx={170 + (i % 10) * 18} cy={20 + Math.floor(i / 10) * 18} r={1.6 + ((i * 7) % 5) * 0.25} />)}
      <rect className="uc-gloss" x="-120" y="-40" width="140" height="300" transform="rotate(24)" />
    </svg>
  );
}

function AddForm({ onDone }: { onDone: () => void }) {
  const [digits, setDigits] = useState('');
  const [brand, setBrand] = useState<Brand | null>(null);
  const [holder, setHolder] = useState('');
  const [exp, setExp] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [art, setArt] = useState<string | undefined>();
  const auto = useMemo(() => detectBrand(digits), [digits]);
  const bank = useMemo(() => detectBank(digits), [digits]);
  const b = brand ?? auto ?? 'other';
  const arts = artOptions(bank?.id, b);
  const pick = art && arts.includes(art) ? art : arts[0];
  const save = () => {
    const p = cardProblem(b, digits, exp);
    if (p) return setErr(p);
    addCard({ brand: b, number: digits, holder: holder.trim().toUpperCase(), exp, art: pick });
    onDone();
  };
  return (
    <div className="cs-form">
      <MiniCard c={{ id: 'p', brand: b, number: digits.padEnd(16, '•').slice(0, 16), holder: holder.toUpperCase(), exp: exp || 'OO/YY', added: 0, art: pick }} />
      {arts.length > 1 && (
        <div className="cs-arts" role="radiogroup" aria-label="Karta dizayni">
          {arts.map((a) => (
            <button key={a} type="button" role="radio" aria-checked={a === pick} className={a === pick ? 'on' : ''} style={{ backgroundImage: `url(./${a})` }} onClick={() => setArt(a)} aria-label="Dizayn" />
          ))}
        </div>
      )}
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
