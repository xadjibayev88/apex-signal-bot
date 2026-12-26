// Fon: aurora pardalari. Bitta tayyor rasm (kun va tun), hamma ekran, PIN va kirish ostida shu turadi.
// Bo'lim almashganda juda sekin suriladi (ui/base.css, `html[data-tab]`) — chuqurlik shundan seziladi.
import { memo, useEffect, useState } from 'react';
import { SKIN_EVENT, currentSkin, type Skin } from '../engine/theme';

export const wallSrc = (skin: Skin) => `./ui/fon-${skin === 'dark' ? 'tun' : 'kun'}.webp`;

export const Wall = memo(function Wall() {
  const [skin, setSkin] = useState<Skin>(currentSkin);
  useEffect(() => {
    const on = () => setSkin(currentSkin());
    window.addEventListener(SKIN_EVENT, on);
    return () => window.removeEventListener(SKIN_EVENT, on);
  }, []);
  return <div className="wall" aria-hidden="true"><img src={wallSrc(skin)} alt="" decoding="async" /></div>;
});
