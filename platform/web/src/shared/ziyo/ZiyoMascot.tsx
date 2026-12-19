// Ziyo — Xojibayev Islomjon ilovalarining yagona maskoti (2026-12-17).
// O'z chizilgan, hech qaysi mavjud personajga o'xshamaydi: yuqori uchi buralib turgan «nur tomchisi»,
// yumaloq ko'zlar, yonoqlar va atrofida aylanib chiqadigan kichik uchqun.
// Ranglar CSS o'zgaruvchilaridan olinadi (--zy-1 … --zy-3), shuning uchun har ilova o'z ranglarini beradi.
// «Aqua splash» ko'rinishi (egasi 2026-12-18): yorqin suv rangli tana, ichida to'lqin, pastda suv sachrashi va uchib yurgan tomchilar.
// Bu fayl hech qaysi ilovaga bog'liq emas: boshqa React ilovaga shu papkani ko'chirib qo'yish kifoya.
import { Pal } from '../../components/pal/Pal';
import { type CSSProperties, useEffect, useId, useRef } from 'react';
import './ziyo.css';

export type ZiyoMood = 'idle' | 'happy' | 'listen' | 'think' | 'oops';
/** Maskot oilasi bitta (yuz, kayfiyat, harakat bir xil), ko'rinish ilova belgisiga moslanadi (egasi 2026-12-18):
 *  ziyo — umumiy (jingalak nur novdasi), safar — Safar AI logosidagi samolyot va aurora halqa,
 *  apex — ApexTrader logosidagi sham grafigi, to'q tana va pastdagi nur qanotlari. */
export type ZiyoVariant = 'ziyo' | 'safar' | 'apex';

type Props = {
  size?: number;
  mood?: ZiyoMood;
  variant?: ZiyoVariant;
  /** Har o'zgarganda maskot bir marta sakraydi (squash & stretch) va uchqun sochadi. */
  hop?: number;
  /** Har o'zgarganda «yo'q» deb bosh chayqaydi (xato yoki bo'sh so'rov). */
  shake?: number;
  className?: string;
  label?: string;
  style?: CSSProperties;
};

const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function ZiyoMascot({ size = 64, mood = 'idle', variant = 'ziyo', hop = 0, shake = 0, className = '', label, style }: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const ref = useRef<HTMLSpanElement>(null);

  // Ko'z pirpiratish: tasodifiy oraliqda, sahifa yashirin bo'lsa to'xtaydi. Qayta chizish yo'q (faqat class).
  useEffect(() => {
    if (reduced()) return;
    let t = 0;
    const loop = () => {
      t = window.setTimeout(() => {
        const el = ref.current;
        if (el && !document.hidden) {
          el.classList.add('zy-blink');
          window.setTimeout(() => el.classList.remove('zy-blink'), 150);
        }
        loop();
      }, 2400 + Math.random() * 3600);
    };
    loop();
    return () => clearTimeout(t);
  }, []);

  useEffect(() => replay(ref.current, 'zy-hop', hop), [hop]);
  useEffect(() => replay(ref.current, 'zy-no', shake), [shake]);

  const g = (n: string) => `zy${uid}${n}`;
  if ((variant as string) === 'apex') {
    const pm = ({ idle: 'auto', happy: 'happy', listen: 'listen', think: 'think', oops: 'shock' } as const)[mood];
    return (
      <span ref={ref} className={`zy zy-pal zy-${mood} zy-v-${variant} ${className}`} style={{ display: 'inline-block', lineHeight: 0, ...style }} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
        <Pal kind={'blob'} size={size} mood={pm} />
      </span>
    );
  }
  return (
    <span
      ref={ref}
      className={`zy zy-${mood} zy-v-${variant} ${className}`}
      style={{ width: size, height: size, '--zy-s': `${size}px`, ...style } as CSSProperties}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <svg viewBox="0 0 120 120" width={size} height={size}>
        <defs>
          <radialGradient id={g('b')} cx="38%" cy="34%" r="78%">
            <stop offset="0" stopColor="var(--zy-1)" />
            <stop offset=".55" stopColor="var(--zy-2)" />
            <stop offset="1" stopColor="var(--zy-3)" />
          </radialGradient>
          <linearGradient id={g('a')} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#B9F8FF" />
            <stop offset=".35" stopColor="#3DDCF5" />
            <stop offset=".72" stopColor="#1497F0" />
            <stop offset="1" stopColor="#2BE0B0" />
          </linearGradient>
          <linearGradient id={g('w')} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#E9FEFF" />
            <stop offset=".5" stopColor="var(--zy-2)" />
            <stop offset="1" stopColor="var(--zy-3)" />
          </linearGradient>
          <radialGradient id={g('l')} cx="50%" cy="85%" r="55%">
            <stop offset="0" stopColor="var(--zy-glow)" stopOpacity=".9" />
            <stop offset="1" stopColor="var(--zy-glow)" stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse className="zy-shadow" cx="60" cy="113" rx="26" ry="4" />
        <g className="zy-body">
          {/* ilova belgisi: tana orqasidagi qism */}
          {variant === 'safar' && (
            <path className="zy-ring" d="M33.6 107.7A46 46 0 1 1 86.4 107.7" fill="none" stroke={`url(#${g('a')})`} strokeWidth="4" strokeLinecap="round" />
          )}
          {variant !== 'ziyo' && (
            <g className="zy-wings" fill={`url(#${g('a')})`}>
              <path d="M31 97C15 93 7 79 11 63c3 14 12 25 25 29z" />
              <path d="M89 97c16-4 24-18 20-34-3 14-12 25-25 29z" />
            </g>
          )}
          {/* tepadagi belgi: ziyo — jingalak nur novdasi, safar — samolyot, apex — sham grafigi */}
          {variant === 'ziyo' && (
            <>
              <path className="zy-curl" d="M60 33C58 22 62 13 71 11c7-1.5 11 4 8.5 9-2 4-7.5 4-8.5 0" fill="none" stroke={`url(#${g('b')})`} strokeWidth="7.5" strokeLinecap="round" />
              <circle className="zy-tip" cx="71" cy="19.6" r="2.4" />
            </>
          )}
          {variant === 'safar' && (
            <g className="zy-plane" transform="translate(0 -3)">
              <path d="M60 1c2 0 3 2 3 5v7l14 7v3l-14-3v7l4 3v2.5l-7-2-7 2V28l4-3v-7l-14 3v-3l14-7V6c0-3 1-5 3-5z" fill={`url(#${g('a')})`} stroke="#fff" strokeWidth="1.2" strokeLinejoin="round" />
            </g>
          )}
          {variant === 'apex' && (
            <g className="zy-candles" strokeLinecap="round">
              <path d="M49 14v18" stroke="#2BD9A0" strokeWidth="1.8" />
              <rect x="46" y="18" width="6" height="10" rx="1.5" fill="#2BD9A0" />
              <path d="M60 3v29" stroke="#fff" strokeWidth="1.8" />
              <rect x="57" y="8" width="6" height="18" rx="1.5" fill="#fff" />
              <path d="M71 10v22" stroke="#F2C14E" strokeWidth="1.8" />
              <rect x="68" y="14" width="6" height="12" rx="1.5" fill="#F2C14E" />
            </g>
          )}
          <path d="M60 31c22.5 0 38 16.5 38 39.5S81 108 60 108 22 93.5 22 70.5 37.5 31 60 31z" fill={`url(#${g('b')})`} />
          <path d="M22 70.5C22 93.5 39 108 60 108s38-14.5 38-37.5" fill={`url(#${g('l')})`} opacity=".55" />
          {/* ichidagi suv to'lqini */}
          <g className="zy-wave">
            <path d="M27 93c7 4 15 4.4 22 1.6s14-4 21-1.6 15 3.6 23 0C88 103 75 108 60 108S32 103 27 93z" fill="#fff" opacity=".18" />
            <path d="M30 95.5c6 3 12.5 3.2 19 .8s13.5-3.6 20.5-1.4 13 2.8 19.5.2" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".55" />
          </g>
          {/* yaltiroq joylar */}
          <ellipse cx="41" cy="51" rx="11" ry="6.5" transform="rotate(-35 41 51)" fill="#fff" opacity=".75" />
          <circle cx="54" cy="40.5" r="3" fill="#fff" opacity=".85" />
          <circle cx="83" cy="52" r="1.8" fill="#fff" opacity=".6" />
          <path className="zy-rim" d="M90 62c3 10 1 22-7 31" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" opacity=".35" />
          {/* yonoqlar */}
          <ellipse className="zy-cheek" cx="37" cy="82" rx="6.5" ry="4" />
          <ellipse className="zy-cheek" cx="83" cy="82" rx="6.5" ry="4" />
          <g className="zy-face">
            <g className="zy-eyes">
              <g className="zy-e zy-e-round">
                <circle cx="47" cy="72" r="7" />
                <circle cx="73" cy="72" r="7" />
                <circle className="zy-shine" cx="44.6" cy="69.4" r="2.3" />
                <circle className="zy-shine" cx="70.6" cy="69.4" r="2.3" />
              </g>
              <g className="zy-e zy-e-arc">
                <path d="M40 75q7-9 14 0" />
                <path d="M66 75q7-9 14 0" />
              </g>
              <g className="zy-e zy-e-x">
                <path d="M41 67l10 5-10 5" />
                <path d="M79 67l-10 5 10 5" />
              </g>
            </g>
            <path className="zy-m zy-m-smile" d="M53 85q7 6 14 0" />
            <path className="zy-m zy-m-open" d="M51 83h18q-2 11-9 11t-9-11z" />
            <ellipse className="zy-m zy-m-o" cx="60" cy="88" rx="4" ry="4.6" />
            <path className="zy-m zy-m-wave" d="M52 88q2-3 4 0t4 0 4 0 4 0" />
          </g>
        </g>
        {/* suv sachrashi: pastda ko'lmak, yon tomonlarga otilgan toj va uchib yurgan tomchilar */}
        <g className="zy-splash" fill={`url(#${g('w')})`}>
          <ellipse className="zy-pool" cx="60" cy="109" rx="34" ry="5.5" opacity=".9" />
          <g className="zy-crown">
            <path d="M33 108c-7-3-11-9-10.5-16 2.5 5.5 6.5 9.5 13 12z" />
            <path d="M40 106c-3.5-3-5-7.5-4-12 2 3.5 4 6.5 7.5 8.5z" />
            <path d="M87 108c7-3 11-9 10.5-16-2.5 5.5-6.5 9.5-13 12z" />
            <path d="M80 106c3.5-3 5-7.5 4-12-2 3.5-4 6.5-7.5 8.5z" />
          </g>
          <path className="zy-drop zy-d1" d="M15 80c2.2 3 3.4 5.2 3.4 6.8a3.4 3.4 0 0 1-6.8 0c0-1.6 1.2-3.8 3.4-6.8z" />
          <path className="zy-drop zy-d2" d="M105 74c1.8 2.5 2.8 4.3 2.8 5.6a2.8 2.8 0 0 1-5.6 0c0-1.3 1-3.1 2.8-5.6z" />
          <path className="zy-drop zy-d3" d="M22 96c1.4 2 2.2 3.4 2.2 4.4a2.2 2.2 0 0 1-4.4 0c0-1 .8-2.4 2.2-4.4z" />
          <path className="zy-drop zy-d4" d="M99 93c1.4 2 2.2 3.4 2.2 4.4a2.2 2.2 0 0 1-4.4 0c0-1 .8-2.4 2.2-4.4z" />
        </g>
        <g className="zy-bubbles" fill="none" stroke="#fff" strokeWidth="1.4">
          <circle cx="102" cy="50" r="3" />
          <circle cx="17" cy="56" r="2.2" />
        </g>
        {/* tinglash halqalari va o'ylash nuqtalari */}
        <g className="zy-rings">
          <path d="M104 52q8 14 0 28" />
          <path d="M16 52q-8 14 0 28" />
        </g>
        <g className="zy-dots">
          <circle cx="92" cy="22" r="3" />
          <circle cx="102" cy="14" r="2.2" />
          <circle cx="109" cy="7" r="1.6" />
        </g>
        {/* aylanib chiqadigan uchqun («ziyo» — nur) */}
        <g className="zy-orbit">
          <path className="zy-spark" d="M0-6c.8 4 2 5.2 6 6-4 .8-5.2 2-6 6-.8-4-2-5.2-6-6 4-.8 5.2-2 6-6z" />
        </g>
      </svg>
      <span className="zy-burst" aria-hidden="true">
        {Array.from({ length: 8 }, (_, i) => (
          <i key={i} style={{ '--a': `${i * 45}deg` } as CSSProperties} />
        ))}
      </span>
    </span>
  );
}

/** Animatsiya klassini qayta ishga tushiradi (bir xil class ketma-ket bosilganda ham). */
function replay(el: HTMLElement | null, cls: string, key: number) {
  if (!el || !key || reduced()) return;
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
  const t = window.setTimeout(() => el.classList.remove(cls), 900);
  return () => clearTimeout(t);
}
