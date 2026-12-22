// PIN'ni tiklash: Telegram'ga kelgan kod (yoki email hisobda parol) + yangi PIN. Tekshiruv serverda.
import { useRef, useState } from 'react';
import { pinProblem, resetPin, sendResetCode } from '../engine/pin';
import { PinPad } from './PinLock';

type Step = 'start' | 'code' | 'new' | 'confirm';

export function PinRecovery({ kind: initial, onDone, onCancel }: { kind: 'telegram' | 'password' | null; onDone: () => void; onCancel: () => void }) {
  const [kind, setKind] = useState(initial);
  const [step, setStep] = useState<Step>('start');
  const [round, setRound] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [password, setPassword] = useState('');
  const code = useRef('');
  const first = useRef('');
  const go = (s: Step) => { setStep(s); setRound((r) => r + 1); };

  const start = async () => {
    setErr('');
    if (kind === 'password') return password ? go('new') : setErr('Parolni kiriting');
    setBusy(true);
    const r = await sendResetCode();
    setBusy(false);
    if ('error' in r) setErr(r.error);
    else if (r.via === 'code') go('code');
    else {
      setKind('password');
      setErr("Bot sizga yoza olmadi. Hisob parolingiz bilan davom eting.");
    }
  };

  return (
    <div className="lock-screen sheet-mode" role="dialog" aria-modal="true" aria-label="PIN kodni tiklash">
      {step === 'start' && (
        <form className="sc-form" onSubmit={(e) => { e.preventDefault(); void start(); }}>
          <h2>PIN kodni tiklash</h2>
          {kind === 'telegram' && <p className="nx-note">ApexTrader boti Telegram'ingizga 6 raqamli kod yuboradi. Kod 10 daqiqa amal qiladi.</p>}
          {kind === 'password' && (
            <>
              <p className="nx-note">Hisobingiz parolini kiriting, keyin yangi PIN qo'yasiz.</p>
              <input type="password" autoComplete="current-password" aria-label="Hisob paroli" placeholder="Hisob paroli" value={password} onChange={(e) => setPassword(e.target.value)} />
            </>
          )}
          {!kind && <p className="nx-note">Bu hisobga Telegram ulanmagan, shuning uchun kod yuborib bo'lmaydi. Yordam uchun <a href="https://t.me/ApexTrade_Uz_bot?start=aloqa" target="_blank" rel="noreferrer">@ApexTrade_Uz_bot</a> ga yozing.</p>}
          {err && <p className="nx-err" role="alert">{err}</p>}
          {kind && <button type="submit" className="nx-btn" disabled={busy}><span>{busy ? 'Yuborilmoqda…' : kind === 'telegram' ? 'Kod yuborish' : 'Davom etish'}</span></button>}
          {kind === 'telegram' && err && <button type="button" className="nx-text-btn" onClick={() => go('code')}>Kodim bor</button>}
        </form>
      )}
      {step === 'code' && (
        <PinPad key={`c${round}`} title="Telegram kodi" subtitle="Botdan kelgan 6 raqamli kodni kiriting." instant
          onSubmit={async (v) => { code.current = v; return true; }} onSuccess={() => go('new')} />
      )}
      {step === 'new' && (
        <PinPad key={`n${round}`} title="Yangi PIN o'ylab toping" subtitle="6 ta raqam." instant
          onSubmit={async (v) => { first.current = v; return pinProblem(v) ?? true; }} onSuccess={() => go('confirm')} />
      )}
      {step === 'confirm' && (
        <PinPad key={`r${round}`} title="PINni takrorlang" subtitle="Tasdiqlash uchun yangi PINni yana kiriting." successTitle="PIN almashtirildi"
          onSubmit={async (v) => {
            if (v !== first.current) {
              window.setTimeout(() => go('new'), 900);
              return 'PINlar mos kelmadi — qaytadan boshlaymiz.';
            }
            const r = await resetPin(v, kind === 'telegram' ? { code: code.current } : { password });
            if (r !== true) window.setTimeout(() => go(kind === 'telegram' ? 'code' : 'start'), 1800);
            return r;
          }}
          onSuccess={onDone} />
      )}
      <button type="button" className="pin-close" onClick={onCancel}>Orqaga</button>
    </div>
  );
}
