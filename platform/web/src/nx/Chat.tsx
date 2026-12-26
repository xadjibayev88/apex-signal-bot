// Umumiy chat (egasi 2026-12-22): ilovaga kirganlar shu yerda yozishadi. Alohida to'liq ekranli bo'lim, chetdan mo'ralab
// turgan maskot tomchisidan yoki bosh sahifa tepasidagi tugmadan ochiladi. Yangi xabarlar chat ochiqligida 3 soniyada, yopiqligida 45 soniyada bir so'raladi.
import { memo, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ComponentProps, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Ic } from '../components/Icons';
import { Art3D } from './Art3D';
import { confirmAction, failed, haptic } from '../engine/tgui';
import { uiSound } from '../engine/uisound';
import { useLens } from '../ui/lens';
import { tr } from '../i18n';
import { accountApi, useAccount } from '../state/account';
import { hueOf, lastId, merge, readHidden, readSeen, sameDay, startsGroup, writeHidden, writeSeen, type ChatMsg, type Feed } from './chat';

const POLL_MS = 3000;
const UNREAD_MS = 45_000;
const MAX = 500;
export const CHAT_EVENT = 'apex:chat-open';

/** Suhbat hali kichik bo'lsa — tepada tanishtiruv, pastda tayyor gaplar (bosilsa maydonga yoziladi, o'zi yuborilmaydi). */
const QUIET = 12;
const STARTERS = ['Salom hammaga!', 'BTC haqida nima deysiz?', "Bugun qaysi signalni ko'rdingiz?"];
const RULES: [ComponentProps<typeof Ic>['name'], string][] = [['heart', 'Hurmat bilan'], ['mute', 'Reklamasiz'], ['shield', 'Maslahat emas, fikr']];

const hhmm = (t: number) => new Date(t).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
function dayLabel(t: number): string {
  const now = Date.now();
  if (sameDay(t, now)) return 'Bugun';
  if (sameDay(t, now - 86_400_000)) return 'Kecha';
  const d = new Date(t);
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
}

/** Suhbat pufagi ko'rinishidagi maskot. */
function ChatPal() {
  const id = useId(); // bir nechta nusxa: birinchisi yashirin sahifada bo'lsa, umumiy id bilan rang yo'qolardi
  return (
    <svg viewBox="0 0 56 56" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#7557F6" /><stop offset=".55" stopColor="#4F6BFF" /><stop offset="1" stopColor="#23B9F0" /></linearGradient>
      </defs>
      <path d="M28 5C14.7 5 4 14 4 25.4c0 6.3 3.3 12 8.6 15.700L11 50.500l10.400-5.500c2.100.5 4.300.7 6.600.7 13.300 0 24-9 24-20.300S41.300 5 28 5Z" fill={`url(#${id})`} />
      <path d="M13 17c3.500-5 9-7.300 15-7.300" stroke="#fff" strokeOpacity=".55" strokeWidth="2.600" strokeLinecap="round" fill="none" />
      <g className="ch-eyes" fill="#fff"><ellipse cx="20.500" cy="24" rx="3.400" ry="4.400" /><ellipse cx="35.500" cy="24" rx="3.400" ry="4.400" /></g>
      <path d="M22.500 32.500c3 3.200 8 3.200 11 0" stroke="#fff" strokeWidth="2.600" strokeLinecap="round" fill="none" />
    </svg>
  );
}

/** O'qilmagan xabarlar soni: bitta so'rov, uni burchakdagi maskot ham, bosh sahifadagi tugma ham ko'radi. */
let unread = 0;
const unreadSubs = new Set<() => void>();
const setUnread = (n: number) => { if (n !== unread) { unread = n; unreadSubs.forEach((f) => f()); } };
const useUnread = () => useSyncExternalStore((f) => { unreadSubs.add(f); return () => { unreadSubs.delete(f); }; }, () => unread);
const Badge = ({ n }: { n: number }) => (n > 0 ? <b className="ch-badge">{n > 98 ? '99+' : n}</b> : null);
const chatLabel = (n: number) => (n ? `Umumiy chat, ${n} ta yangi xabar` : 'Umumiy chat');

/** Bosh sahifa tepasidagi chat tugmasi. */
export const ChatEntry = memo(function ChatEntry() {
  const n = useUnread();
  return <button type="button" className="hd-ib ch-entry" onClick={() => window.dispatchEvent(new Event(CHAT_EVENT))} aria-label={chatLabel(n)}><ChatPal /><Badge n={n} /></button>;
});

const PEEK_MS = 3200;
/** Chetdan mo'ralab turgan maskot: sahifa matnini yopmaydi, yangi xabar kelsa to'liq chiqib, keyin yana chetga qaytadi. */
export const ChatButton = memo(function ChatButton({ onOpen, open, home }: { onOpen: () => void; open: boolean; /** Bosh sahifada tepada chat tugmasi bor: ikkinchisi chiqmaydi. */ home?: boolean }) {
  const { me } = useAccount();
  const uid = me.user?.id;
  const n = useUnread();
  const [out, setOut] = useState(false);
  useEffect(() => {
    if (!uid || open) { setUnread(0); return; }
    let alive = true;
    const ask = async () => {
      if (document.hidden) return;
      const r = await accountApi<{ n?: number }>(`chat/unread?after=${readSeen()}`);
      if (alive && r.ok) setUnread(r.body.n ?? 0);
    };
    void ask();
    const t = window.setInterval(() => void ask(), UNREAD_MS);
    document.addEventListener('visibilitychange', ask);
    return () => { alive = false; clearInterval(t); document.removeEventListener('visibilitychange', ask); };
  }, [uid, open]);
  useEffect(() => {
    if (!n) { setOut(false); return; }
    setOut(true);
    const t = window.setTimeout(() => setOut(false), PEEK_MS);
    return () => clearTimeout(t);
  }, [n]);
  if (!uid || home) return null;
  return (
    <button type="button" className={`ch-fab ${out ? 'out' : ''}`} data-no-ink onClick={() => { haptic('light'); onOpen(); }} aria-label={chatLabel(n)}>
      <ChatPal />
      <Badge n={n} />
    </button>
  );
});

const Face = ({ m }: { m: ChatMsg }) => (
  <span className="ch-face" style={{ background: `hsl(${hueOf(m.uid)} 60% 31%)` }} aria-hidden="true" data-no-i18n>{Array.from(m.nick)[0]?.toUpperCase()}</span>
);

const Bubble = memo(function Bubble({ m, first, day, onPick }: { m: ChatMsg; first: boolean; day: string; onPick: (m: ChatMsg) => void }) {
  return (
    <>
      {day && <div className="ch-day"><span>{day}</span></div>}
      <div className={`ch-m ${m.mine ? 'mine' : ''} ${first ? 'first' : ''}`}>
        {!m.mine && (first ? <Face m={m} /> : <span className="ch-face none" />)}
        <button type="button" className="ch-b" data-no-ink onClick={() => onPick(m)}>
          {first && !m.mine && (
            <span className="ch-n"><b style={{ '--h': hueOf(m.uid) } as CSSProperties} data-no-i18n>{m.nick}</b>{m.admin && <em>Admin</em>}</span>
          )}
          {m.reply && <span className="ch-q" data-no-i18n><b>{m.reply.nick}</b><span>{m.reply.text}</span></span>}
          <span className="ch-t" data-no-i18n>{m.text}</span>
          <time>{m.reports ? <i>{`${m.reports} shikoyat`}</i> : null}{hhmm(m.at)}</time>
        </button>
      </div>
    </>
  );
});

function Join({ nick, first, onDone, onCancel }: { nick: string; first: boolean; onDone: (n: string) => void; onCancel?: () => void }) {
  const [v, setV] = useState(nick);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (busy) return;
    setBusy(true); setErr('');
    const r = await accountApi<{ nick?: string; message?: string }>('chat/join', { method: 'POST', body: JSON.stringify({ nick: v }) });
    setBusy(false);
    if (r.ok && r.body.nick) onDone(r.body.nick); else setErr(r.body.message ?? "Internet yo'q. Qayta urinib ko'ring.");
  };
  return (
    <form className="ch-join" onSubmit={(e) => { e.preventDefault(); void go(); }}>
      <h3>{first ? 'Chatga qo‘shiling' : 'Taxallusni o‘zgartirish'}</h3>
      {first && (
        <ul>
          <li><Ic name="shield" size={21} /><span>Hech kimga pul, parol yoki API kalit yubormang. Admin ularni hech qachon so‘ramaydi.</span></li>
          <li><Ic name="info" size={21} /><span>Bu yerdagi fikrlar moliyaviy maslahat emas.</span></li>
          <li><Ic name="heart" size={21} /><span>Haqorat va reklama yozmang. Taxallusingiz va xabarlaringizni hamma ko‘radi.</span></li>
        </ul>
      )}
      <label htmlFor="ch-nick">Taxallus</label>
      <input id="ch-nick" value={v} maxLength={20} autoComplete="off" placeholder="Masalan: Treyder" onChange={(e) => setV(e.target.value)} />
      {err && <p className="nx-err" role="alert">{err}</p>}
      <div className="ch-join-b">
        {onCancel && <button type="button" className="ch-flat" onClick={onCancel}>Bekor qilish</button>}
        <button type="submit" className="ch-main" disabled={busy || v.trim().length < 2}>{first ? 'Roziman, qo‘shilish' : 'Saqlash'}</button>
      </div>
    </form>
  );
}

export function Chat({ onClose }: { onClose: () => void }) {
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [info, setInfo] = useState<Feed | null>(null);
  const [more, setMore] = useState(false);
  const [offline, setOffline] = useState(false);
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState<ChatMsg | null>(null);
  const [picked, setPicked] = useState<ChatMsg | null>(null);
  const [rename, setRename] = useState(false);
  const [hidden, setHidden] = useState<number[]>(readHidden);
  const [fresh, setFresh] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const lens = useLens();
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const cur = useRef<ChatMsg[]>([]);
  const cursor = useRef(0); // server lentasidan olingan oxirgi raqam (o'zimiz yuborgani hisobga kirmaydi — oradagilar tushib qolmasin)
  const atEnd = useRef(true);
  const keep = useRef<number | null>(null); // eski xabarlar qo'shilganda ekran joyidan siljimasin
  const older = useRef(false);

  const apply = useCallback((add: ChatMsg[], gone: number[] = []) => {
    const was = cur.current, next = merge(was, add, gone);
    if (next === was) return;
    const top = lastId(was);
    if (was.length && !atEnd.current) setFresh((n) => n + next.filter((m) => m.id > top && !m.mine).length);
    cur.current = next;
    setMsgs(next);
  }, []);

  useEffect(() => {
    let alive = true, timer = 0, running = false;
    const pull = async () => {
      if (running) return;
      running = true;
      clearTimeout(timer);
      if (!document.hidden) {
        const start = !cursor.current;
        const r = await accountApi<Feed>(`chat/feed${start ? '' : `?after=${cursor.current}`}`);
        if (!alive) return;
        setOffline(!r.ok && r.status !== 423);
        if (r.ok) {
          cursor.current = Math.max(cursor.current, lastId(r.body.messages));
          if (start) setMore(!!r.body.more);
          apply(r.body.messages, r.body.gone);
          setInfo(r.body);
        }
      }
      running = false;
      timer = window.setTimeout(() => void pull(), POLL_MS);
    };
    void pull();
    const vis = () => { if (!document.hidden) void pull(); };
    document.addEventListener('visibilitychange', vis);
    return () => { alive = false; clearTimeout(timer); document.removeEventListener('visibilitychange', vis); };
  }, [apply]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // Klaviatura ochilganda yozish maydoni uning ustida tursin
    const vv = window.visualViewport;
    const fit = () => {
      if (!vv || !root.current) return;
      root.current.style.height = `${vv.height}px`;
      root.current.style.top = `${vv.offsetTop}px`;
      if (atEnd.current && list.current) list.current.scrollTop = list.current.scrollHeight;
    };
    vv?.addEventListener('resize', fit);
    vv?.addEventListener('scroll', fit);
    return () => { document.body.style.overflow = prev; vv?.removeEventListener('resize', fit); vv?.removeEventListener('scroll', fit); };
  }, []);

  // «Orqaga» va Escape avval ustki oynani yopadi
  const back = useRef<() => boolean>(() => false);
  back.current = () => { if (picked) { setPicked(null); return true; } if (rename) { setRename(false); return true; } return false; };
  useEffect(() => {
    const onBack = (e: Event) => { if (back.current()) e.preventDefault(); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !back.current()) onClose(); };
    window.addEventListener('apex:back', onBack);
    window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('apex:back', onBack); window.removeEventListener('keydown', esc); };
  }, [onClose]);

  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    if (keep.current !== null) { el.scrollTop = el.scrollHeight - keep.current; keep.current = null; return; }
    if (atEnd.current) { el.scrollTop = el.scrollHeight; writeSeen(lastId(msgs)); }
  }, [msgs]);

  const toEnd = () => { const el = list.current; if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' }); };
  const loadOlder = async () => {
    if (older.current || !more || !cur.current.length) return;
    older.current = true;
    const r = await accountApi<Feed>(`chat/feed?before=${cur.current[0].id}`);
    if (r.ok) {
      const el = list.current;
      if (el && r.body.messages.length) keep.current = el.scrollHeight - el.scrollTop;
      setMore(!!r.body.more);
      apply(r.body.messages);
    }
    older.current = false;
  };
  const onScroll = () => {
    const el = list.current;
    if (!el) return;
    atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
    if (atEnd.current) { if (fresh) setFresh(0); writeSeen(lastId(cur.current)); }
    if (el.scrollTop < 120) void loadOlder();
  };

  const send = async () => {
    const t = text.trim();
    if (!t || busy) return;
    haptic('light');
    setBusy(true); setErr('');
    const r = await accountApi<ChatMsg & { message?: string }>('chat', { method: 'POST', body: JSON.stringify({ text: t, reply: reply?.id }) });
    setBusy(false);
    if (!r.ok) { failed(); setErr(r.body.message ?? "Internet yo'q. Xabar yuborilmadi."); return; }
    uiSound('tab');
    setText(''); setReply(null);
    atEnd.current = true;
    apply([r.body]);
    input.current?.focus();
  };
  useLayoutEffect(() => {
    const el = input.current;
    if (el) { el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight, 120)}px`; }
  }, [text]);

  const pick = useCallback((m: ChatMsg) => { haptic(); setPicked(m); }, []);
  const act = async (path: string, init: RequestInit, done?: () => void) => {
    setPicked(null);
    const r = await accountApi<{ message?: string }>(path, init);
    if (r.ok) done?.(); else setErr(r.body.message ?? "Internet yo'q. Qayta urinib ko'ring.");
  };
  const remove = async (m: ChatMsg) => { if (await confirmAction('Xabar hammadan yashirilsinmi?')) void act(`chat/${m.id}`, { method: 'DELETE' }, () => apply([], [m.id])); };
  const report = async (m: ChatMsg) => { if (await confirmAction('Bu xabar ustidan shikoyat yuborilsinmi?')) void act(`chat/${m.id}/report`, { method: 'POST' }, () => setErr('Shikoyat yuborildi. Rahmat.')); };
  const mute = async (m: ChatMsg) => { if (await confirmAction('Bu odam 24 soat yoza olmasinmi?')) void act(`chat/${m.id}/mute`, { method: 'POST', body: '{"hours":24}' }, () => setErr('24 soatga yozish yopildi.')); };
  const hide = (m: ChatMsg) => { const v = [...hidden, m.uid]; setHidden(v); writeHidden(v); setPicked(null); };

  const shown = msgs.filter((m) => m.mine || !hidden.includes(m.uid));
  const muted = !!info?.mutedUntil && info.mutedUntil > Date.now();
  const here = (info?.here ?? []).filter((n) => n !== info?.nick);
  return createPortal(
    <div className="nx-ai ch" role="dialog" aria-modal="true" aria-label="Umumiy chat" ref={root}>
      <div className="nx-ai-bg" aria-hidden="true" />
      <header className="nx-ai-h ch-h">
        <button type="button" className="nx-icon-btn" onClick={onClose} aria-label="Yopish"><Ic name="close" size={22} /></button>
        <span className="ch-title">
          <Art3D kind="talk" size={50} />
          <b>Umumiy chat</b>
          <small className={offline ? 'off' : ''}>{offline ? "Aloqa yo'q, qayta ulanmoqda…" : info ? `${info.online ?? 0} kishi onlayn` : 'Ulanmoqda…'}</small>
        </span>
        {info?.nick ? <button type="button" className="nx-icon-btn" onClick={() => setRename(true)} aria-label="Taxallusni o‘zgartirish"><Ic name="pencil" size={22} /></button> : <span className="ch-gap" />}
      </header>
      {here.length > 0 && (
        <p className="ch-here"><i aria-hidden="true" /><span>Hozir chatda:</span> <b data-no-i18n>{here.slice(0, 6).join(', ')}{here.length > 6 ? ` +${here.length - 6}` : ''}</b></p>
      )}

      <div className="ch-list" ref={list} onScroll={onScroll} role="log" aria-live="polite">
        {info && !more && (
          <div className="ch-hello">
            <ChatPal />
            <h2>{shown.length ? 'Treyderlar suhbati' : 'Birinchi bo‘lib yozing'}</h2>
            <p>Signallar, bozor va tajribangiz haqida boshqa treyderlar bilan gaplashing.</p>
            <ul>{RULES.map(([ic, l]) => <li key={l}><Ic name={ic} size={18} />{l}</li>)}</ul>
          </div>
        )}
        {!info && <div className="page-loading" aria-busy="true" />}
        {shown.map((m, i) => (
          <Bubble key={m.id} m={m} first={startsGroup(shown[i - 1], m)} day={i === 0 || !sameDay(shown[i - 1].at, m.at) ? dayLabel(m.at) : ''} onPick={pick} />
        ))}
      </div>
      {fresh > 0 && <button type="button" className="ch-new" onClick={toEnd}>{`${fresh} ta yangi xabar`}</button>}

      {info && !info.nick ? (
        <Join first nick="" onDone={(nick) => setInfo((v) => ({ ...v!, nick }))} />
      ) : (
        <div className="ch-foot">
          {err && <p className="ch-err" role="alert"><span>{err}</span><button type="button" onClick={() => setErr('')} aria-label="Yopish"><Ic name="close" size={18} /></button></p>}
          {reply && <p className="ch-re"><span data-no-i18n><b>{reply.nick}</b>{reply.text}</span><button type="button" onClick={() => setReply(null)} aria-label="Bekor qilish"><Ic name="close" size={18} /></button></p>}
          {!muted && !text && shown.length < QUIET && (
            <div className="nx-asks">{STARTERS.map((q) => <button key={q} type="button" onClick={() => { setText(tr(q)); input.current?.focus(); }}>{q}</button>)}</div>
          )}
          {muted ? <p className="ch-muted">Sizga vaqtincha yozish yopilgan</p> : (
            <form className="nx-ai-input ch-in" ref={lens} onSubmit={(e) => { e.preventDefault(); void send(); }}>
              <textarea ref={input} rows={1} value={text} maxLength={MAX} placeholder="Xabar yozing…" aria-label="Xabar" onChange={(e) => { setText(e.target.value); if (err) setErr(''); }}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && matchMedia('(pointer: fine)').matches) { e.preventDefault(); void send(); } }} />
              <button type="submit" className="nx-send" disabled={busy || !text.trim() || !info} onPointerDown={(e) => e.preventDefault()} aria-label="Yuborish"><Ic name="up" size={24} /></button>
            </form>
          )}
        </div>
      )}

      {(picked || rename) && (
        <div className="ch-back" onClick={() => { setPicked(null); setRename(false); }}>
          <div className="ch-sheet" role="dialog" aria-modal="true" aria-label={tr('Xabar')} onClick={(e) => e.stopPropagation()}>
            {rename && <Join first={false} nick={info?.nick ?? ''} onCancel={() => setRename(false)} onDone={(nick) => { setInfo((v) => ({ ...v!, nick })); setRename(false); }} />}
            {picked && (
              <>
                <p className="ch-prev" data-no-i18n><b>{picked.nick}</b>{picked.text}</p>
                {info?.nick && !muted && <button type="button" onClick={() => { setReply(picked); setPicked(null); input.current?.focus(); }}><Ic name="chat" size={22} /><span>Javob berish</span></button>}
                {!picked.mine && info?.nick && <button type="button" onClick={() => void report(picked)}><Ic name="warning" size={22} /><span>Shikoyat qilish</span></button>}
                {!picked.mine && <button type="button" onClick={() => hide(picked)}><Ic name="eye" size={22} /><span>Bu odamni menga ko‘rsatma</span></button>}
                {info?.admin && !picked.mine && !picked.admin && <button type="button" onClick={() => void mute(picked)}><Ic name="mute" size={22} /><span>24 soat yozdirmaslik</span></button>}
                {(picked.mine || info?.admin) && <button type="button" className="bad" onClick={() => void remove(picked)}><Ic name="trash" size={22} /><span>O‘chirish</span></button>}
              </>
            )}
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}
