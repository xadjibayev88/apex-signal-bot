// Yopilgan signal tafsiloti: «So'nggi natijalar» qatori bosilsa ochiladi (egasi 2026-12-26). Natija va u nimadan yig'ilgani,
// grafikda kirishdan chiqishgacha bo'lgan yo'l, darajalar va vaqtlar. Ma'lumot: /api/signals/{id}.
import { useCallback, useEffect, useState } from 'react';
import { CoinLogo } from '../components/CoinLogo';
import { Ic } from '../components/Icons';
import { dateText } from '../i18n';
import type { Sig, Stats } from '../state/data';
import { GlassNum } from '../ui/GlassNum';
import { Art3D } from './Art3D';
import { lasted, signed } from './ladder';
import { Ladder, type Ending } from './Ladder';
import { SignalCandles } from './SignalCandles';
import { Sheet } from './Virtual';

type Full = Sig & Partial<Ending>;
/** Yopilgan signal boshqa o'zgarmaydi: qayta so'ralmaydi. */
const kept = new Map<number, Full>(), asked = new Map<number, Promise<Full>>();
function ask(id: number): Promise<Full> {
  const was = asked.get(id);
  if (was) return was;
  const p = fetch(`./api/signals/${id}`, { credentials: 'include' })
    .then((x) => (x.ok ? (x.json() as Promise<Full>) : Promise.reject(new Error(String(x.status)))))
    .then((g) => { if (g.closed) kept.set(id, g); return g; })
    .finally(() => asked.delete(id));
  asked.set(id, p);
  return p;
}
/** Qatorga barmoq tekkanda: tafsilot va grafik kutubxonasi oldindan so'raladi, oyna tayyor holda ochiladi. */
export function warmClosed(id: number) {
  if (!kept.has(id)) ask(id).catch(() => undefined);
  void import('lightweight-charts').catch(() => undefined);
}

/** Nima bo'lgani bitta jumlada. */
function story(g: Full): string {
  if (g.how === 'tp') return (g.targets?.length ?? 0) > 1 ? 'Hamma maqsad olindi' : 'Maqsad olindi';
  if (g.how === 'be') return `TP${g.tp} olindi, qolgani kirish narxida yopildi`;
  if (g.how === 'stop') return g.tp ? `TP${g.tp} olindi, qolgani stopda yopildi` : 'Narx stopga yetdi';
  if (g.how === 'liq') return 'Likvidatsiya bilan yopildi';
  if (g.how === 'manual') return "Bozor narxida qo'lda yopildi";
  return g.tp ? `TP${g.tp} olindi` : g.result < -0.0001 ? 'Stop' : 'Zararsiz';
}
const when = (ms: number) => { const d = new Date(ms); return `${dateText(d)}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

export function ClosedSignal({ r, onClose }: { r: Stats['recent'][number]; onClose: () => void }) {
  const [g, setG] = useState<Full | null>(() => kept.get(r.id) ?? null);
  const [bad, setBad] = useState(false);
  const load = useCallback(() => {
    setBad(false);
    ask(r.id).then(setG, () => setBad(true));
  }, [r.id]);
  useEffect(() => { if (!kept.has(r.id)) load(); }, [load, r.id]);

  const win = r.result > 0.0001, loss = r.result < -0.0001, long = r.side === 'LONG';
  const levels = !!g && g.entry != null && g.stop != null && !!g.targets?.length;
  const end = g?.how && g.exit != null && g.split ? { how: g.how, exit: g.exit, split: g.split } : undefined;
  return (
    <Sheet title={`${r.base}/USDT`} art={<Art3D kind={loss ? 'bear' : 'bull'} size={92} />} onClose={onClose}>
      <p className="cs-sub">
        <CoinLogo sym={r.base} src={`./api/coin-icon/${encodeURIComponent(r.base.toLowerCase())}`} className="cs-coin" />
        <em className={long ? 'pos' : 'neg'}>{long ? 'Long' : 'Short'} {r.leverage}x</em>
        {g && <span>{g.auto ? '15M avto' : 'Muallif'}</span>}
      </p>
      <div className="cs-res">
        <GlassNum text={signed(r.result).replace(/\.\d$/, '')} small={`.${Math.abs(r.result).toFixed(1).split('.')[1]}%`} tone={loss ? 'neg' : win ? 'pos' : ''} />
        <span key={g ? 'to' : 'qisqa'}>{g ? story(g) : r.tp ? `TP${r.tp} olindi` : loss ? 'Stop' : 'Zararsiz'}</span>
      </div>
      {!g && !bad && <div className="cs-wait" aria-busy="true">{Array.from({ length: 10 }, (_, i) => <i key={i} />)}</div>}
      {bad && (
        <p className="nx-err cs-bad"><Ic name="warning" size={16} /><span>Tafsilotni yuklab bo'lmadi.</span><button type="button" className="nx-link" onClick={load}><Ic name="refresh" size={14} /> Qayta urinish</button></p>
      )}
      {levels && <div className="cs-chart" data-no-drag=""><SignalCandles g={g} exit={g.exit} /></div>}
      {levels && <Ladder g={g} end={end} />}
      {g?.closed && (
        <dl className="px-dl cs-dl">
          <div><dt>Ochildi</dt><dd>{when(g.created)}</dd></div>
          <div><dt>Yopildi</dt><dd>{when(g.closed)}</dd></div>
          <div><dt>Davom etdi</dt><dd>{lasted(g.closed - g.created)}</dd></div>
        </dl>
      )}
      <p className="nx-note">{`Foiz ${r.leverage}x yelka bilan hisoblangan, birja komissiyasi kirmagan. O'tgan natija kelajakni kafolatlamaydi.`}</p>
    </Sheet>
  );
}
