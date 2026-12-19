// ApexTrader'dagi «Apex» yordamchi (umumiy Ziyo maskoti, ilovada nomi «Apex» — egasi 2026-12-18): ekran burchagidagi maskot → signallar, natijalar, risk kalkulyatori, balans.
// Maskot va karta umumiy modul — src/shared/ziyo (Xojibayev Islomjon ilovalarining yagona maskoti, Safar AI bilan bir xil).
// Aql va xotira (egasi 2026-12-18): yozilgan har qanday savolga karta ichida javob beradi (server: /api/assistant/ask, Gemini).
// Suhbat qurilmada saqlanadi va har savolda tarix bo'lib boradi. Serverda AI kaliti bo'lmasa — so'rov kalit so'zlar
// bo'yicha kerakli bo'limga yo'naltiriladi (eski yo'l).
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import './apex-mascot.css';
import { Celebrate } from './Celebrate';
import { ZiyoCard, type ZiyoApi, type ZiyoAsk, type ZiyoSfx } from '../shared/ziyo/ZiyoCard';
import { useStats } from '../state/data';
import { sfx as play } from '../engine/sfx';
import { Ic } from './Icons';

const CalcSheet = lazy(() => import('../screens/SignalTools').then((m) => ({ default: m.CalcSheet })));

type Go = 'signals' | 'stats' | 'wallet' | 'premium' | 'profile';

type SR = { lang: string; interimResults: boolean; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null; start: () => void; stop: () => void };

/** Yozilgan so'rovdan bo'limni topadi (o'zbek, rus va ingliz so'zlari). */
export function routeAsk(text: string): Go | 'calc' | null {
  const t = text.toLowerCase();
  if (/risk|lot|hisobla|kalkul|marja|margin|leverage|плеч|риск/.test(t)) return 'calc';
  if (/natija|statist|foyda|zarar|win|pnl|результат|стат/.test(t)) return 'stats';
  if (/balans|hamyon|karta|pul|binance|wallet|баланс|кошел/.test(t)) return 'wallet';
  if (/premium|obuna|pro\b|подпис/.test(t)) return 'premium';
  if (/profil|sozlama|akkaunt|профил|настрой/.test(t)) return 'profile';
  if (/signal|long|short|btc|eth|usdt|сигнал/.test(t)) return 'signals';
  return null;
}

const GO_IDS = ['signals', 'stats', 'calc', 'wallet', 'premium', 'profile'] as const;

/** Serverdagi aql javob bera olmasa (kalit yo'q) — kalit so'z bo'yicha bo'lim taklif qilinadi. */
export function offlineAnswer(text: string): string {
  const where = routeAsk(text);
  return where
    ? `Hozircha savollarga to‘liq javob bera olmayman, lekin kerakli bo‘limni ochib beraman. {{go:${where}}}`
    : 'Hozircha savollarga to‘liq javob bera olmayman. Signallar, natijalar, balans yoki risk hisobini ochib bera olaman.';
}

const askApex: ZiyoAsk = async (q, history, onDelta, signal) => {
  let res: Response;
  try {
    res = await fetch('./api/assistant/ask', {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ message: q, history: history.map((t) => ({ role: t.role === 'user' ? 'user' : 'model', text: t.text })) }),
      signal,
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new Error('Internetga ulanib bo‘lmadi. Aloqani tekshirib, qayta urinib ko‘ring.');
  }
  const b = (await res.json().catch(() => null)) as { text?: string; code?: string; message?: string } | null;
  if (res.ok && b?.text) {
    onDelta(b.text);
    return;
  }
  if (b?.code === 'no_key') {
    onDelta(offlineAnswer(q));
    return;
  }
  throw new Error(b?.message || 'Apex hozir javob bera olmadi. Qayta urinib ko‘ring.');
};


type Closed = { id: number; base: string; side?: string; leverage?: number; result: number; closed: number; tp?: number };
/** Savdo yopilganda to'liq ekranli maskot sahnasi (bir signal uchun bir marta, oxirgi 12 soat ichida). */
function useClosedTrade(recent: Closed[] | undefined) {
  const [shown, setShown] = useState<Closed | null>(null);
  useEffect(() => {
    if (!recent?.length) return;
    let seen = 0;
    try { seen = Number(localStorage.getItem('apex.mascotWin') || 0); } catch { /* yo'q */ }
    const fresh = Date.now() / 1000 - 12 * 3600;
    const last = recent.filter((r) => r.id > seen && r.closed > fresh).sort((a, b) => b.id - a.id)[0];
    const top = Math.max(seen, ...recent.map((r) => r.id));
    try { localStorage.setItem('apex.mascotWin', String(top)); } catch { /* yo'q */ }
    if (last) setShown(last);
  }, [recent]);
  return [shown, () => setShown(null)] as const;
}

export function ApexAssistant({ onGo }: { onGo: (t: Go) => void }) {
  const st = useStats();
  const [closed, closeScene] = useClosedTrade(st?.recent);
  const [calc, setCalc] = useState(false);
  const [listening, setListening] = useState(false);
  const recRef = useRef<SR | null>(null);

  const sfx = (k: ZiyoSfx) => {
    if (k === 'open') play.open();
    else if (k === 'tap') play.tick();
    else if (k === 'error') play.error();
  };

  const act = (where: Go | 'calc', api: ZiyoApi) => {
    api.close();
    if (where === 'calc') setCalc(true);
    else onGo(where);
  };

  const weekLine = () => {
    const w = st?.periods.week;
    if (!w || !w.n) return 'Bu hafta hali yopilgan signal yo‘q. Natijalar sahifasida oylik ko‘rinadi.';
    return `Bu hafta ${w.n} ta signal yopildi: ${w.w} tasi foydada (${Math.round(w.wr)}%), jami ${w.sum > 0 ? '+' : ''}${Math.round(w.sum)}%.`;
  };

  const listen = (api: ZiyoApi) => {
    if (recRef.current) {
      recRef.current.stop();
      return;
    }
    const W = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
    const Ctor = W.SpeechRecognition ?? W.webkitSpeechRecognition;
    if (!Ctor) {
      api.say('Bu brauzer ovozni tanimaydi. So‘rovingizni yozib yuboring.');
      return;
    }
    const r = new Ctor();
    r.lang = 'uz-UZ';
    r.interimResults = false;
    r.onresult = (e) => {
      const said = e.results[0]?.[0]?.transcript ?? '';
      // Aytilgan gap maydonga yoziladi — foydalanuvchi tekshirib, yuborish tugmasini bosadi.
      api.setText(said);
      api.focus();
    };
    r.onend = () => {
      recRef.current = null;
      setListening(false);
    };
    r.onerror = () => api.oops();
    recRef.current = r;
    setListening(true);
    try {
      r.start();
    } catch {
      recRef.current = null;
      setListening(false);
      api.oops();
    }
  };

  return (
    <>
      {closed && (closed.result > 0 ? (
        <Celebrate
          kind="win"
          variant="apex"
          badge={closed.tp ? `TP${closed.tp}!` : 'FOYDA!'}
          title={closed.tp ? `${closed.base} TP${closed.tp} ga yetdi!` : `${closed.base} foyda bilan yopildi`}
          sub="Reja bo‘yicha ishladi: kirish, maqsad va stop oldindan belgilangan edi."
          stats={[
            { label: 'JUFTLIK', value: closed.base, color: '#A3E635' },
            { label: 'NATIJA', value: closed.tp ? `TP${closed.tp}` : 'Foyda', color: '#34D399' },
            ...(closed.leverage ? [{ label: 'YELKA', value: `${closed.leverage}x`, color: '#FFC83D' }] : []),
          ]}
          onClose={closeScene}
        />
      ) : (
        <Celebrate
          kind="loss"
          variant="apex"
          badge="STOP"
          title="Stop sizni himoya qildi"
          sub={`${closed.base} savdosi stop bilan yopildi. Stop katta yo‘qotishning oldini oladi — keyingi signal yangi imkoniyat.`}
          stats={[{ label: 'JUFTLIK', value: closed.base, color: '#F59E0B' }, { label: 'NATIJA', value: 'Stop', color: '#FB7185' }]}
          cta="Tushunarli"
          onClose={closeScene}
        />
      ))}
      <ZiyoCard
        name="Apex"
        variant="apex"
        theme="zy-theme-apex"
        storageKey="apex.ziyo"
        hidden={calc}
        tagline="Savdo yordamchingiz"
        cta="Ko‘rib chiqamiz"
        question="Bugun bozorda nimani ko‘ramiz?"
        placeholder="Apex'dan istalgan narsani so‘rang…"
        sfx={sfx}
        listening={listening}
        ask={askApex}
        actions={Object.fromEntries(
          GO_IDS.map((id) => [
            id,
            {
              label: { signals: 'Signallarni ochish', stats: 'Natijalarni ochish', calc: 'Risk kalkulyatori', wallet: 'Balansni ochish', premium: 'Premium', profile: 'Profil' }[id],
              run: (api: ZiyoApi) => act(id, api),
            },
          ]),
        )}
        renderText={(t) =>
          t.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
            /^\*\*[^*]+\*\*$/.test(part) ? <b key={i}>{part.slice(2, -2)}</b> : <span key={i}>{part}</span>,
          )
        }
        chips={[
          { id: 'signals', label: 'Bugungi signallar', icon: <Ic name="bolt" size={16} /> },
          { id: 'stats', label: 'Natijalarim', icon: <Ic name="trophy" size={16} /> },
          { id: 'calc', label: 'Risk kalkulyatori', icon: <Ic name="target" size={16} /> },
          { id: 'wallet', label: 'Balansim', icon: <Ic name="card" size={16} /> },
        ]}
        onChip={(id, api) => {
          if (id === 'stats') {
            api.say(weekLine());
            window.setTimeout(() => act('stats', api), 1600);
          } else act(id as Go | 'calc', api);
        }}
        onSubmit={(text, api) => {
          const where = routeAsk(text);
          if (!where) {
            api.say('Hozircha signallar, natijalar, balans va risk hisobini ochib bera olaman. Shulardan birini yozing.');
            return false;
          }
          act(where, api);
        }}
        onMic={listen}
      />
      {calc && (
        <Suspense fallback={null}>
          <CalcSheet onClose={() => setCalc(false)} />
        </Suspense>
      )}
    </>
  );
}
