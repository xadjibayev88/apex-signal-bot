// ApexTrader'dagi «Apex» yordamchi (umumiy Ziyo maskoti, ilovada nomi «Apex» — egasi 2026-12-18): ekran burchagidagi maskot → signallar, natijalar, risk kalkulyatori, balans.
// Maskot va karta umumiy modul — src/shared/ziyo (Xojibayev Islomjon ilovalarining yagona maskoti, Safar AI bilan bir xil).
// Bu yerda AI chat yo'q: yozilgan yoki aytilgan so'rov kalit so'zlar bo'yicha kerakli bo'limni ochadi.
import { lazy, Suspense, useRef, useState } from 'react';
import { ZiyoCard, type ZiyoApi, type ZiyoSfx } from '../shared/ziyo/ZiyoCard';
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

export function ApexAssistant({ onGo }: { onGo: (t: Go) => void }) {
  const st = useStats();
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
      api.setText(said);
      const where = routeAsk(said);
      if (where) act(where, api);
      else api.say(`«${said}» — tushundim, lekin bunday bo‘lim yo‘q. Signallar, natijalar, balans yoki risk hisobini so‘rang.`);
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
      <ZiyoCard
        name="Apex"
        variant="apex"
        theme="zy-theme-apex"
        storageKey="apex.ziyo"
        hidden={calc}
        tagline="Savdo yordamchingiz"
        cta="Ko‘rib chiqamiz"
        question="Bugun bozorda nimani ko‘ramiz?"
        placeholder="Masalan: BTC signal, risk hisobla…"
        sfx={sfx}
        listening={listening}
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
