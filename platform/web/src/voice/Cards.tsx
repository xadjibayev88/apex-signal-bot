// Jonli kartalar: AI aytayotgan narsani shu zahoti ko'rsatadi. Karta «ishlayapti» holatida ochiladi, raqam kelgach to'ladi,
// keyingi savolda bitta qatorga yig'iladi. Raqamlar ilovaning o'zidan (voice/tools.ts), AI matnidan emas.
import { memo, useLayoutEffect, useRef, type ReactNode } from 'react';
import { Ic, type IconName } from '../components/Icons';
import { CoinLogo } from '../components/CoinLogo';
import { RollNum } from '../components/fx60/RollNumber';
import { reducedMotion } from '../engine/reduce-motion';
import { T } from '../i18n/T';
import { place, sample, smooth } from '../nx/chart';
import { fmtPx, sign, type Sig } from '../state/data';
import type { Card } from './talk';
import type { CardData, Kind, Page, Span } from './tools';

const ICON: Record<Kind, IconName> = { price: 'candles', signals: 'signal', account: 'wallet', results: 'bars', market: 'market', risk: 'target', page: 'arrow' };
const TITLE: Record<Kind, string> = { price: 'Narx', signals: 'Ochiq signallar', account: 'Hisobim', results: 'Signallar natijasi', market: 'Bozor', risk: 'Pozitsiya hajmi', page: "Bo'lim" };
const WORK: Record<Kind, string> = { price: 'Narx olinmoqda', signals: 'Tekshirilmoqda', account: 'Ochilmoqda', results: 'Hisoblanmoqda', market: "Ko'rilmoqda", risk: 'Hisoblanmoqda', page: 'Ochilmoqda' };
const SPAN: Record<Span, string> = { day: 'Bugun', week: 'Bu hafta', month: 'Bu oy', all: 'Hammasi' };
const PAGE: Record<Page, string> = { signals: 'Asosiy sahifa', market: 'Market', wallet: 'Balans', stats: 'Natijalar', profile: 'Profil', calc: 'Risk kalkulyatori', chat: 'Umumiy chat' };

const usd = (v: number) => `$${Math.abs(v) >= 1000 ? Math.round(v).toLocaleString('en-US').replace(/,/g, ' ') : v.toFixed(2)}`;
const money = (v: number) => `${v < 0 ? '−' : '+'}${usd(Math.abs(v))}`;
const pct = (v: number, d = 2) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(d)}%`;
const tone = (v: number) => (v > 0 ? 'pos' : v < 0 ? 'neg' : '');

/** Yig'ilgan qatordagi qisqa natija. */
function brief(d: CardData | undefined): ReactNode {
  if (!d) return null;
  switch (d.kind) {
    case 'price': return <span data-no-i18n="">${fmtPx(d.price)}{d.ch24 === null ? '' : ` · ${pct(d.ch24)}`}</span>;
    case 'signals': return <T s="{0} ta" v={[d.total]} />;
    case 'account': return <span data-no-i18n="">{d.bal?.ok && d.bal.equity !== undefined ? usd(d.bal.equity) : d.virt ? usd(d.virt.equity) : '—'}</span>;
    case 'results': return <span data-no-i18n="">{sign(d.p.sum)}%</span>;
    case 'market': return <T s="{0} o'sdi · {1} tushdi" v={[d.up, d.down]} />;
    case 'risk': return <span data-no-i18n="">{usd(d.out.notional)} · {d.out.leverage}x</span>;
    default: return null;
  }
}

function Line({ pts, up }: { pts: number[]; up: boolean }) {
  if (pts.length < 2) return null;
  const xy = place(sample(pts, 44), 320, 88, 7), d = smooth(xy), end = xy[xy.length - 1];
  return (
    <div className={`vc-line ${up ? 'pos' : 'neg'}`} aria-hidden="true">
      <svg viewBox="0 0 320 88" preserveAspectRatio="none">
        <defs><linearGradient id="vc-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="currentColor" stopOpacity=".34" /><stop offset="1" stopColor="currentColor" stopOpacity="0" /></linearGradient></defs>
        <path className="a" d={`${d} L320 88 L0 88 Z`} fill="url(#vc-g)" />
        <path className="l" d={d} pathLength={1} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <i style={{ top: `${(end[1] / 88) * 100}%` }} />
    </div>
  );
}

/** Stopdan oxirgi maqsadgacha yo'l: kirish, maqsadlar va hozirgi narx. */
function Path({ g }: { g: Sig }) {
  const last = g.targets?.[g.targets.length - 1];
  if (g.entry === undefined || g.stop === undefined || last === undefined || last === g.stop) return null;
  const x = (p: number) => Math.min(1, Math.max(0, (p - g.stop!) / (last - g.stop!))), e = x(g.entry), n = x(g.price ?? g.entry);
  return (
    <span className="vc-path" aria-hidden="true">
      <i className={`f ${n >= e ? 'up' : 'dn'}`} style={{ left: `${Math.min(e, n) * 100}%`, width: `${Math.abs(n - e) * 100}%` }} />
      <i className="e" style={{ left: `${e * 100}%` }} />
      {g.targets!.map((t, i) => <i key={i} className={`t ${i < g.tp ? 'hit' : ''}`} style={{ left: `${x(t) * 100}%` }} />)}
      <i className="n" style={{ left: `${n * 100}%` }} />
    </span>
  );
}

const Fact = ({ label, children }: { label: string; children: ReactNode }) => <span><small>{label}</small><b>{children}</b></span>;

function Body({ d }: { d: CardData }) {
  switch (d.kind) {
    case 'price': return (
      <>
        <p className="vc-big"><RollNum text={`$${fmtPx(d.price)}`} from0 />{d.ch24 !== null && <span className={`vc-tag ${tone(d.ch24)}`} data-no-i18n="">{pct(d.ch24)}</span>}</p>
        <Line pts={d.line} up={(d.line[d.line.length - 1] ?? 0) >= (d.line[0] ?? 0)} />
        {!!d.high && !!d.low && <p className="vc-facts"><Fact label="24 soatda eng past">${fmtPx(d.low)}</Fact><Fact label="Eng yuqori">${fmtPx(d.high)}</Fact></p>}
      </>
    );
    case 'signals': return d.list.length ? (
      <ul className="vc-sigs">
        {d.list.map((g) => (
          <li key={g.id}>
            <CoinLogo sym={g.base} src={g.icon ?? undefined} size={34} />
            <span className="n"><b data-no-i18n="">{g.base}</b><small><span className={g.side === 'LONG' ? 'pos' : 'neg'}>{g.side === 'LONG' ? 'Long' : 'Short'}</span> <span data-no-i18n="">{g.leverage}x</span></small></span>
            {g.pnl != null && <b className={`v ${tone(g.pnl)}`} data-no-i18n="">{pct(g.pnl, 1)}</b>}
            <Path g={g} />
          </li>
        ))}
        {d.total > d.list.length && <li className="more"><T s="Yana {0} ta" v={[d.total - d.list.length]} /></li>}
      </ul>
    ) : <p className="vc-none">{d.coin ? "Bu tanga bo'yicha ochiq signal yo'q" : "Hozir ochiq signal yo'q"}</p>;
    case 'account': return (
      <>
        <p className="vc-facts two">
          <Fact label="Binance Futures">{d.bal?.connected ? (d.bal.ok && d.bal.equity !== undefined ? <RollNum text={usd(d.bal.equity)} from0 /> : 'Javob bermadi') : 'Ulanmagan'}</Fact>
          {d.virt && <Fact label="Virtual hisob"><RollNum text={usd(d.virt.equity)} from0 /></Fact>}
        </p>
        {!!d.bal?.positions?.length && (
          <ul className="vc-sigs">
            {d.bal.positions.slice(0, 3).map((p) => (
              <li key={p.symbol + p.side}>
                <CoinLogo sym={p.symbol.replace(/USDT$/, '')} size={34} />
                <span className="n"><b data-no-i18n="">{p.symbol.replace(/USDT$/, '')}</b><small><span className={p.side === 'LONG' ? 'pos' : 'neg'}>{p.side === 'LONG' ? 'Long' : 'Short'}</span> <span data-no-i18n="">{p.lev}x</span></small></span>
                <b className={`v ${tone(p.pnl)}`} data-no-i18n="">{money(p.pnl)}</b>
              </li>
            ))}
          </ul>
        )}
      </>
    );
    case 'results': {
      const all = Math.max(1, d.p.w + d.p.l);
      return (
        <>
          <p className="vc-big"><span className={tone(d.p.sum)}><RollNum text={`${d.p.sum > 0 ? '+' : d.p.sum < 0 ? '−' : ''}${Math.abs(d.p.sum).toFixed(1)}%`} from0 /></span><small><T s="{0} ta signal" v={[d.p.n]} /></small></p>
          <span className="vc-tube" aria-hidden="true"><i style={{ '--w': d.p.w / all } as React.CSSProperties} /></span>
          <p className="vc-facts"><Fact label="Foydali">{d.p.w}</Fact><Fact label="Zararli">{d.p.l}</Fact><Fact label="Win rate">{d.p.wr}%</Fact></p>
        </>
      );
    }
    case 'market': return (
      <>
        <span className="vc-tube" aria-hidden="true"><i style={{ '--w': d.up / Math.max(1, d.up + d.down) } as React.CSSProperties} /></span>
        <p className="vc-facts"><Fact label="O'sdi"><span className="pos">{d.up}</span></Fact><Fact label="Tushdi"><span className="neg">{d.down}</span></Fact></p>
        <ul className="vc-top">{d.top.map((c) => <li key={c.id}><CoinLogo sym={c.sym} src={c.img} size={30} /><b data-no-i18n="">{c.sym.toUpperCase()}</b><span className={tone(c.ch24 ?? 0)} data-no-i18n="">{pct(c.ch24 ?? 0, 1)}</span></li>)}</ul>
      </>
    );
    case 'risk': return (
      <>
        <p className="vc-big"><RollNum text={usd(d.out.notional)} from0 /><span className={`vc-tag ${d.out.side === 'LONG' ? 'pos' : 'neg'}`}>{d.out.side === 'LONG' ? 'Long' : 'Short'} <span data-no-i18n="">{d.out.leverage}x</span></span></p>
        <p className="vc-facts"><Fact label="Marja">{usd(d.out.margin)}</Fact><Fact label="Stopda yo'qotish">{usd(d.out.riskUsd)}</Fact><Fact label="Stopgacha">{d.out.stopPct.toFixed(2)}%</Fact></p>
      </>
    );
    default: return null;
  }
}

const title = (c: Card): ReactNode => {
  if (c.kind === 'price') return <span data-no-i18n="">{c.data?.kind === 'price' ? c.data.name : c.about || '—'}</span>;
  if (c.data?.kind === 'page') return PAGE[c.data.page];
  return TITLE[c.kind];
};

const VoiceCard = memo(function VoiceCard({ card: c }: { card: Card }) {
  const small = c.folded || c.kind === 'page' || c.state === 'fail', d = c.data;
  return (
    <section className={`vc ${small ? 'small' : ''} ${c.state}`} data-id={c.id} aria-label={TITLE[c.kind]}>
      <i className="vc-bg" aria-hidden="true" />
      {small ? (
        <div className="vc-row" key="s">
          <span className="vc-ic">{d?.kind === 'price' ? <CoinLogo sym={d.sym} src={d.img} size={36} /> : <Ic name={ICON[c.kind]} size={20} />}</span>
          <span className="n"><b>{title(c)}</b><small>{c.state === 'fail' ? "Ma'lumot olinmadi" : c.state === 'work' ? WORK[c.kind] : c.kind === 'page' ? 'Tayyor' : brief(d)}</small></span>
          {c.state === 'work' ? <i className="vc-spin" /> : <Ic name={c.state === 'fail' ? 'warning' : 'check'} size={20} className={c.state === 'fail' ? 'neg' : 'pos'} />}
        </div>
      ) : (
        <div className="vc-full" key="f">
          <header>
            {d?.kind === 'price' && <CoinLogo sym={d.sym} src={d.img} size={30} />}
            <b>{title(c)}</b>
            <span className="vc-st" key={c.state}>{c.state === 'work' ? <><i className="vc-spin" />{WORK[c.kind]}</> : d?.kind === 'results' ? SPAN[d.span] : d?.kind === 'market' ? '24 soat' : 'Hozir'}</span>
          </header>
          {d ? <div className="vc-body"><Body d={d} /></div> : <div className="vc-wait" aria-hidden="true"><i /><i /><i /></div>}
        </div>
      )}
    </section>
  );
});

/** Kartalar o'rni va bo'yi o'zgarganda sakramaydi: eski joyidan yangisiga oqib o'tadi. */
export function Cards({ cards }: { cards: Card[] }) {
  const box = useRef<HTMLDivElement>(null), was = useRef(new Map<string, { top: number; h: number }>());
  useLayoutEffect(() => {
    const now = new Map<string, { top: number; h: number }>();
    box.current?.querySelectorAll<HTMLElement>('.vc').forEach((el) => {
      const id = el.dataset.id!, a = was.current.get(id), b = { top: el.offsetTop, h: el.offsetHeight };
      now.set(id, b);
      if (!a || reducedMotion()) return;
      const how = { duration: 460, easing: 'cubic-bezier(.32, .72, 0, 1)' };
      if (Math.abs(a.top - b.top) > 1) el.animate([{ translate: `0 ${a.top - b.top}px` }, { translate: '0 0' }], how);
      if (Math.abs(a.h - b.h) > 1) el.querySelector('.vc-bg')?.animate([{ transform: `scaleY(${a.h / b.h})` }, { transform: 'none' }], how);
    });
    was.current = now;
  }, [cards]);
  return <div className="vs-cards" ref={box}>{cards.map((c) => <VoiceCard key={c.id} card={c} />)}</div>;
}
