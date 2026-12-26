// «Fikringiz»: baho (1–5 yulduz) va izoh. Yuborilganda bazaga yoziladi va adminlarga Telegram'da keladi.
import { useEffect, useState } from 'react';
import { Ic } from './Icons';

type Mine = { rating: number; text: string; status: string };

async function call<T>(path: string, init?: RequestInit): Promise<{ ok: boolean; body: T & { message?: string } }> {
  try {
    const r = await fetch(`./api/${path}`, { credentials: 'include', headers: { 'content-type': 'application/json' }, ...init });
    return { ok: r.ok, body: await r.json().catch(() => ({})) };
  } catch {
    return { ok: false, body: { message: "Internet bilan aloqa yo'q" } as T & { message?: string } };
  }
}

export function ReviewForm({ loggedIn, placeholder }: { loggedIn: boolean; placeholder: string }) {
  const [rating, setRating] = useState(5);
  const [text, setText] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle');
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!loggedIn) return;
    void call<{ review: Mine | null }>('reviews/mine').then((r) => {
      if (r.ok && r.body.review) { setRating(r.body.review.rating); setText(r.body.review.text); setState('sent'); }
    });
  }, [loggedIn]);
  if (!loggedIn) return <p className="muted rv-login">Fikr qoldirish uchun hisobingizga kiring.</p>;
  if (state === 'sent')
    return (
      <div className="rv-thanks">
        <b>Rahmat! Fikringiz qabul qilindi.</b>
        <button type="button" className="btn btn-text" onClick={() => setState('idle')}>Tahrirlash</button>
      </div>
    );
  const submit = async () => {
    setErr(null);
    setState('busy');
    const r = await call<{ ok?: boolean }>('reviews', { method: 'POST', body: JSON.stringify({ rating, text }) });
    if (!r.ok) { setState('idle'); setErr(r.body.message ?? "Yuborib bo'lmadi"); return; }
    setState('sent');
  };
  const short = text.trim().length < 10;
  return (
    <div className="rv-form">
      <b>Fikringizni qoldiring</b>
      <div className="rv-pick" role="radiogroup" aria-label="Baho">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={rating === n} className={n <= rating ? 'on' : ''} aria-label={String(n)} onClick={() => setRating(n)}><Ic name="star" size={34} /></button>
        ))}
      </div>
      <textarea className="text-input" rows={3} maxLength={400} placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} />
      {err && <p className="auth-error">{err}</p>}
      <button type="button" className="btn btn-primary rv-send" disabled={state === 'busy' || short} onClick={() => void submit()}>
        {state === 'busy' ? 'Yuborilmoqda…' : 'Yuborish'}
      </button>
      {short && text.trim().length > 0 && <small className="muted">Kamida 10 ta harf yozing</small>}
    </div>
  );
}
