// Fon: aurora pardalari. Bitta tayyor rasm (kun va tun), hamma ekran, PIN va kirish ostida shu turadi.
// Bo'lim almashganda juda sekin suriladi (ui/base.css, `html[data-tab]`) — chuqurlik shundan seziladi.
import { memo, useEffect, useState } from 'react';
import { WARM_EVENT, WIDE_WALL, wallSrc } from '../engine/theme';
import { useMedia } from '../nx/useMedia';
import { useSkin } from '../nx/useSkin';

const BOTH = ['light', 'dark'] as const;

export const Wall = memo(function Wall() {
  const skin = useSkin(), wide = useMedia(WIDE_WALL);
  const [both, setBoth] = useState(false); // rejim tugmasi ko'rindi: ikkinchi fon ham tagida tayyor turadi
  useEffect(() => {
    const on = () => setBoth(true);
    window.addEventListener(WARM_EVENT, on);
    return () => window.removeEventListener(WARM_EVENT, on);
  }, []);
  return <div className="wall" aria-hidden="true">{BOTH.filter((s) => both || s === skin).map((s) => <img key={s} className={s === skin ? 'on' : ''} src={wallSrc(s, wide)} alt="" decoding={s === skin && !both ? 'async' : 'sync'} />)}</div>;
});
