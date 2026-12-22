// To'liq gapni tarjima qiladi. Gap ichida qalin so'z, tugma nomi yoki rangli son bo'lsa ishlatiladi:
// DOM tarjimoni matnni bo'laklab ko'radi, boshqa tilda esa so'z tartibi boshqacha.
//   <T s="[[Save]] ni bosing" />          [[…]] — Binance'dagi tugma nomi (tarjima qilinmaydi)
//   <T s="Tarmoq: **{0}**" v={[net]} />   **…** — qalin, {0} — qiymat (matn yoki element)
import { Fragment, useSyncExternalStore, type ReactNode } from 'react';
import { currentLang, lookup, LANG_EVENT } from './index';

const subscribe = (cb: () => void) => { window.addEventListener(LANG_EVENT, cb); return () => window.removeEventListener(LANG_EVENT, cb); };
/** Joriy til; til almashsa komponent qayta chiziladi. */
export const useLang = () => useSyncExternalStore(subscribe, currentLang);

function parts(text: string, v: ReactNode[]): ReactNode[] {
  return text.split(/(\[\[.+?\]\]|\*\*.+?\*\*|\{\d+\})/).map((x, i) => {
    if (x.startsWith('[[')) return <kbd key={i} className="bg-k">{x.slice(2, -2)}</kbd>;
    if (x.startsWith('**')) return <b key={i}>{parts(x.slice(2, -2), v)}</b>;
    const m = /^\{(\d+)\}$/.exec(x);
    return <Fragment key={i}>{m ? v[Number(m[1])] : x}</Fragment>;
  });
}

export function T({ s, v = [] }: { s: string; v?: ReactNode[] }) {
  useLang();
  return <span data-no-i18n="">{parts(lookup(s), v)}</span>;
}
