// «Apex AI» — savdo hamrohi (Aurora Obsidian, 2026-12-22). To'liq ekranli suhbat: aurora shar (yordamchi ramzi),
// shisha va gradient pufaklar, tezkor savollar, kutish/xato holatlari. Faqat mavjud /api/assistant/ask ishlatiladi;
// javob bo'lmasa soxta matn yozilmaydi — xato va «Qayta urinish» ko'rsatiladi. Suhbat qurilmada saqlanadi.
import { tr } from '../i18n';
import { uiSound } from '../engine/uisound';
import { Scene3D } from './Scene3D';
import { lazy, memo, Suspense, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Ic } from '../components/Icons';
import { askApex, routeAsk, splitAnswer, type Go } from './aiApi';
import { haptic } from '../engine/tgui';
import type { ZiyoTurn } from '../shared/ziyo/ZiyoCard';

const CalcSheet = lazy(() => import('../screens/SignalTools').then((m) => ({ default: m.CalcSheet })));
const KEY = 'apex.ai.v1';
const MAX_TURNS = 30;
const GO_LABEL: Record<string, string> = {
  signals: 'Signallarni ochish', stats: 'Natijalarni ochish', wallet: 'Balansni ochish', premium: 'Premium', profile: 'Profil', calc: 'Risk kalkulyatori',
};
const SUGGEST: { q: string; ic: 'bolt' | 'trophy' | 'target' | 'card' }[] = [
  { q: 'Bugungi signallar qanday?', ic: 'bolt' },
  { q: 'Bu haftalik natijalar qanday?', ic: 'trophy' },
  { q: '$100 balans uchun riskni qanday hisoblayman?', ic: 'target' },
  { q: 'Avto-savdo qanday ishlaydi?', ic: 'card' },
];

function loadTurns(): ZiyoTurn[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]') as ZiyoTurn[];
    return Array.isArray(raw) ? raw.filter((t) => t && (t.role === 'user' || t.role === 'bot') && typeof t.text === 'string' && !t.error).slice(-MAX_TURNS) : [];
  } catch {
    return [];
  }
}
function saveTurns(t: ZiyoTurn[]) {
  try { localStorage.setItem(KEY, JSON.stringify(t.filter((x) => !x.error).slice(-MAX_TURNS))); } catch { /* saqlanmasa ham bo'ladi */ }
}

/** Matndagi **qalin** qismlar. */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (/^\*\*[^*]+\*\*$/.test(p) ? <b key={i}>{p.slice(2, -2)}</b> : <span key={i}>{p}</span>))}
    </>
  );
}

/** Yordamchi ramzi: aurora shar. `think` — javob kutilmoqda. */
export const AiOrb = memo(function AiOrb({ size = 44, think = false }: { size?: number; think?: boolean }) {
  return (
    <span className={`nx-ai-orb ${think ? 'think' : ''}`} style={{ width: size, height: size }} aria-hidden="true">
      <i /><i /><i />
    </span>
  );
});

export function ApexAI({ onClose, onGo }: { onClose: () => void; onGo: (t: Go) => void }) {
  const [turns, setTurns] = useState<ZiyoTurn[]>(loadTurns);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [calc, setCalc] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', esc);
      abort.current?.abort();
    };
  }, [onClose]);
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' });
  }, [turns, busy]);

  const send = async (q: string, base = turns) => {
    const msg = q.trim();
    if (!msg || busy) return;
    haptic('light');
    const history = base.filter((t) => !t.error);
    const next: ZiyoTurn[] = [...history, { role: 'user', text: msg, ts: Date.now() }];
    setTurns(next);
    setText('');
    setBusy(true);
    const ctl = new AbortController();
    abort.current = ctl;
    let answer = '';
    try {
      await askApex(msg, history, (d) => { answer += d; }, ctl.signal);
      const done: ZiyoTurn[] = [...next, { role: 'bot', text: answer || 'Javob bo‘sh keldi. Savolni boshqacha yozib ko‘ring.', ts: Date.now() }];
      setTurns(done);
      saveTurns(done);
      uiSound('tab');
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      setTurns([...next, { role: 'bot', text: (e as Error).message, ts: Date.now(), error: true }]);
    } finally {
      setBusy(false);
      abort.current = null;
    }
  };
  const retry = () => {
    const lastUser = [...turns].reverse().find((t) => t.role === 'user');
    if (!lastUser) return;
    const idx = turns.lastIndexOf(lastUser);
    void send(lastUser.text, turns.slice(0, idx));
  };
  const clear = () => {
    abort.current?.abort();
    setTurns([]);
    saveTurns([]);
  };
  const go = (id: string) => {
    if (id === 'calc') return setCalc(true);
    onClose();
    onGo(id as Go);
  };

  return createPortal(
    <div className="nx-ai" role="dialog" aria-modal="true" aria-label="Apex AI yordamchisi">
      <div className="nx-ai-bg" aria-hidden="true" />
      {turns.length === 0 && <Scene3D tab="ai" />}
      <header className="nx-ai-h">
        <button type="button" className="nx-icon-btn" onClick={onClose} aria-label="Yopish"><Ic name="close" size={18} /></button>
        <span className="nx-ai-id">
          <AiOrb size={34} think={busy} />
          <span><b>Apex AI</b><small className="nx-mono">{busy ? 'o‘ylayapti…' : 'savdo hamrohi'}</small></span>
        </span>
        <button type="button" className="nx-icon-btn" onClick={clear} disabled={!turns.length} aria-label="Suhbatni tozalash"><Ic name="refresh" size={17} /></button>
      </header>

      <div className="nx-ai-list" ref={list}>
        {turns.length === 0 && (
          <div className="nx-ai-hello">
            <AiOrb size={112} think={busy} />
            <span className="nx-mono">Apex AI</span>
            <h2>Bozor haqida so‘rang</h2>
            <p>Signallar, natijalar, risk va ilovadan foydalanish bo‘yicha yordam beraman. Javoblar ma'lumot uchun — moliyaviy maslahat emas.</p>
            <div className="nx-ai-sug">
              {SUGGEST.map((s) => (
                <button key={s.q} type="button" onClick={() => void send(tr(s.q))}>
                  <Ic name={s.ic} size={16} /><span>{s.q}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        {turns.map((t, i) => {
          const { text: body, go: tags } = t.role === 'bot' && !t.error ? splitAnswer(t.text) : { text: t.text, go: [] as string[] };
          return (
            <div key={t.ts + '-' + i} className={`nx-msg ${t.role} ${t.error ? 'err' : ''}`}>
              {t.role === 'bot' && <AiOrb size={26} />}
              <div className="nx-bubble">
                {t.error && <Ic name="warning" size={15} />}
                <p><Rich text={body} /></p>
                {tags.length > 0 && (
                  <span className="nx-msg-acts">
                    {tags.filter((g) => GO_LABEL[g]).map((g) => (
                      <button key={g} type="button" onClick={() => go(g)}>{GO_LABEL[g]} <Ic name="arrow" size={13} /></button>
                    ))}
                  </span>
                )}
                {t.error && i === turns.length - 1 && (() => {
                  const where = routeAsk(turns[i - 1]?.text ?? '');
                  return (
                    <span className="nx-msg-acts">
                      <button type="button" onClick={retry}><Ic name="refresh" size={13} /> Qayta urinish</button>
                      {where && <button type="button" onClick={() => go(where)}>{GO_LABEL[where]} <Ic name="arrow" size={13} /></button>}
                    </span>
                  );
                })()}
              </div>
            </div>
          );
        })}
        {busy && (
          <div className="nx-msg bot">
            <AiOrb size={26} think />
            <div className="nx-bubble nx-typing" aria-label="Javob yozilmoqda"><i /><i /><i /></div>
          </div>
        )}
      </div>

      {turns.length > 0 && !busy && !text && (
        <div className="nx-asks">{SUGGEST.filter((s) => !turns.some((t) => t.text === tr(s.q))).map((s) => <button key={s.q} type="button" onClick={() => void send(tr(s.q))}>{s.q}</button>)}</div>
      )}
      <form
        className="nx-ai-input"
        onSubmit={(e) => {
          e.preventDefault();
          void send(text);
        }}
      >
        <textarea
          ref={input}
          rows={1}
          value={text}
          maxLength={800}
          placeholder="Apex'dan so‘rang…"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void send(text);
            }
          }}
        />
        <button type="submit" className="nx-send" disabled={busy || !text.trim()} aria-label="Yuborish"><Ic name="arrow" size={18} /></button>
      </form>
      {calc && (
        <Suspense fallback={null}>
          <CalcSheet onClose={() => setCalc(false)} />
        </Suspense>
      )}
    </div>,
    document.body,
  );
}
