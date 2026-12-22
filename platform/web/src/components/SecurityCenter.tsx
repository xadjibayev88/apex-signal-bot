// Profil → Xavfsizlik: server PIN, barmoq izi / Face ID, faol kirishlar, hisobdan chiqish.
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { clearPin as clearOldPin, hasPin as hasOldPin } from '../engine/applock';
import { bioAvailable, bioEnabled, bioLabel, disableBio, enableBio, forgetBio } from '../engine/biometric';
import { removePin, savePin, verifyPin } from '../engine/pin';
import { alertUser, confirmAction } from '../engine/tgui';
import { accountApi, useAccount } from '../state/account';
import { Ic } from './Icons';
import { FingerIcon, PinPad, PinSetupSheet } from './PinLock';
import '../nx/security.css';

export function SecurityCenter() {
  const { me, refresh, signOut } = useAccount();
  const [sheet, setSheet] = useState<null | 'set' | 'change' | 'off'>(null);
  const [list, setList] = useState(false);
  const [oldPin, setOldPin] = useState(hasOldPin);
  const current = useRef('');

  if (!me.user) {
    return (
      <div className="setting pin-setting sx-row">
        <span><Ic name="lock" size={18} /> PIN kod<br /><small className="muted">{oldPin ? 'Eski 4 raqamli PIN shu qurilmada yoqilgan.' : "PIN qo'yish uchun hisobingizga kiring."}</small></span>
        {oldPin && (
          <button type="button" className="sx-chip danger" onClick={async () => {
            if (!(await confirmAction("Shu qurilmadagi PIN o'chirilsinmi?"))) return;
            clearOldPin();
            setOldPin(false);
          }}>O'chirish</button>
        )}
      </div>
    );
  }

  const on = !!me.pin?.set;
  const logout = async () => {
    if (await confirmAction('Shu qurilmada hisobdan chiqasizmi?')) await signOut();
  };
  return (
    <>
      <div className="setting pin-setting sx-row">
        <span>
          <Ic name="lock" size={18} /> PIN kod
          <br /><small className="muted">{on ? '6 raqam · 5 daqiqa ishlatilmasa ilova qulflanadi' : "Balans va sozlamalarni 6 raqamli PIN bilan himoyalang"}</small>
        </span>
        {on ? (
          <span className="pin-actions">
            <button type="button" className="sx-chip" onClick={() => setSheet('change')}>O'zgartirish</button>
            <button type="button" className="sx-chip danger" onClick={() => setSheet('off')}>O'chirish</button>
          </span>
        ) : (
          <button type="button" className="sx-chip" onClick={() => setSheet('set')}>PIN qo'yish</button>
        )}
      </div>
      {on && <BioSetting key={sheet ?? 'none'} />}
      <button type="button" className="nx-group-row" onClick={() => setList(true)}>
        <span className="nx-row-ic"><Ic name="shield" size={18} /></span>
        <span className="nx-row-t"><b>Faol kirishlar</b><small>Hisobingiz ochiq turgan qurilmalar</small></span>
        <Ic name="arrow" size={16} />
      </button>
      <button type="button" className="nx-group-row sc-out" onClick={() => void logout()}>
        <span className="nx-row-ic"><Ic name="user" size={18} /></span>
        <span className="nx-row-t"><b>Hisobdan chiqish</b><small>Faqat shu qurilmada</small></span>
      </button>

      {sheet && (
        <PinSetupSheet
          mode={sheet}
          verifyCurrent={async (pin) => {
            current.current = pin;
            return sheet === 'off' ? removePin(pin) : verifyPin(pin);
          }}
          save={async (pin) => {
            const r = await savePin(pin, current.current);
            if (r.ok === true) forgetBio(); // serverdagi kalitlar PIN bilan birga almashadi
            if (r.warn) window.setTimeout(() => void alertUser(r.warn!), 2600);
            return r.ok;
          }}
          onClose={(changed) => {
            current.current = '';
            if (changed && sheet === 'off') disableBio();
            setSheet(null);
            void refresh();
          }}
        />
      )}
      {list && <SessionsSheet onClose={() => setList(false)} />}
    </>
  );
}

/** Barmoq izi / Face ID: qulfni bir tegishda ochish (PIN zaxira bo'lib qoladi). */
function BioSetting() {
  const [can, setCan] = useState(false);
  const [bio, setBio] = useState(bioEnabled);
  const [ask, setAsk] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => { void bioAvailable().then(setCan); }, []);
  if (!can) return null;
  const toggle = () => {
    setMsg('');
    if (!bio) return setAsk(true);
    disableBio();
    setBio(false);
  };
  return (
    <div className="setting pin-setting sx-row">
      <span>
        <FingerIcon size={18} /> {bioLabel()} bilan ochish
        <br /><small className="muted">{msg || (bio ? 'Yoqilgan. PIN zaxira usul bo‘lib qoladi.' : 'PIN o‘rniga barmoq izi yoki yuz bilan oching.')}</small>
      </span>
      <button type="button" className={`sx-chip ${bio ? 'danger' : ''}`} onClick={toggle}>{bio ? "O'chirish" : 'Yoqish'}</button>
      {ask && createPortal(
        <div className="lock-screen sheet-mode" role="dialog" aria-modal="true" aria-label="PIN bilan tasdiqlash">
          <PinPad title="PIN kodni kiriting" subtitle={`${bioLabel()} ni yoqish uchun tasdiqlang.`} successTitle="Yoqildi"
            onSubmit={(pin) => enableBio('ApexTrader', pin)} onSuccess={() => { setAsk(false); setBio(true); }} />
          <button type="button" className="pin-close" onClick={() => setAsk(false)}>Bekor qilish</button>
        </div>,
        document.body,
      )}
    </div>
  );
}

type Sess = { id: number; device: string; created: number; seen: number; current: boolean };

function seenText(ms: number): string {
  const min = Math.floor((Date.now() - ms) / 60_000);
  if (min < 2) return 'hozir faol';
  if (min < 60) return `${min} daqiqa oldin`;
  if (min < 1440) return `${Math.floor(min / 60)} soat oldin`;
  return `${Math.floor(min / 1440)} kun oldin`;
}

function SessionsSheet({ onClose }: { onClose: () => void }) {
  const [rows, setRows] = useState<Sess[] | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const load = useCallback(async () => {
    const r = await accountApi<{ sessions?: Sess[] }>('sessions');
    setRows(r.ok ? r.body.sessions ?? [] : null);
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const revoke = async (body: { id: number } | { others: true }, ask: string) => {
    if (!(await confirmAction(ask))) return;
    setBusy(true);
    setErr('');
    const r = await accountApi<{ message?: string }>('sessions/revoke', { method: 'POST', body: JSON.stringify(body) });
    setBusy(false);
    if (!r.ok) setErr(r.body.message ?? "Internetga ulanib bo'lmadi");
    await load();
  };
  return createPortal(
    <div className="modal-back nx-back" onClick={onClose}>
      <div className="sheet nx-sheet sc-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Faol kirishlar">
        <span className="nx-grab" aria-hidden="true" />
        <h3>Faol kirishlar</h3>
        <p className="nx-note">Tanimagan qurilmani ko'rsangiz, uni chiqaring va PIN kodni almashtiring.</p>
        {rows === undefined && <div className="nx-skel-card sc-skel" aria-busy="true" />}
        {rows === null && <p className="nx-err"><Ic name="warning" size={14} /> Yuklab bo'lmadi. <button type="button" className="nx-text-btn" onClick={() => void load()}>Qayta urinish</button></p>}
        {rows && (
          <ul className="sc-list">
            {rows.map((r) => (
              <li key={r.id}>
                <span className="nx-row-t"><b>{r.device}</b><small>{r.current ? 'Shu qurilma' : seenText(r.seen)} · kirilgan: {new Date(r.created).toLocaleDateString('ru-RU')}</small></span>
                {r.current ? <span className="nx-state on"><i />Shu yer</span> : (
                  <button type="button" className="sc-kick" disabled={busy} onClick={() => void revoke({ id: r.id }, `«${r.device}» hisobdan chiqarilsinmi?`)}>Chiqarish</button>
                )}
              </li>
            ))}
          </ul>
        )}
        {err && <p className="nx-err"><Ic name="warning" size={14} /> {err}</p>}
        {rows && rows.length > 1 && (
          <button type="button" className="nx-btn danger" disabled={busy} onClick={() => void revoke({ others: true }, 'Shu qurilmadan boshqa hamma kirishlar yopilsinmi?')}>
            <span>Qolgan hammasini chiqarish</span>
          </button>
        )}
        <button type="button" className="nx-text-btn" onClick={onClose}>Yopish</button>
      </div>
    </div>,
    document.body,
  );
}
