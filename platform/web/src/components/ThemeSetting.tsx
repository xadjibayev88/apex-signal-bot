import { useEffect, useState } from 'react';
import { Ic } from './Icons';
import { currentSkin, setThemePref, themePref } from '../engine/theme';
import { useSkin } from '../nx/useSkin';

/** Profil → Ilova: rejim telefon sozlamasiga qarab o'zi almashsin. Qo'lda almashtirish — Profil sahifasidagi katta tugma (ui/SkinToggle.tsx). */
export function ThemeSetting() {
  const [auto, setAuto] = useState(() => themePref() === 'auto');
  const skin = useSkin();
  useEffect(() => setAuto(themePref() === 'auto'), [skin]);
  const flip = () => {
    const next = !auto;
    setThemePref(next ? 'auto' : currentSkin());
    setAuto(next);
  };
  return (
    <div className="setting">
      <span>
        <Ic name={skin === 'dark' ? 'moon' : 'sun'} size={20} /> Avtomatik rejim
        <br />
        <small className="muted">Kun va tun telefon sozlamasiga qarab almashadi</small>
      </span>
      <button type="button" role="switch" aria-checked={auto} aria-label="Avtomatik rejim" className={`px-sw ${auto ? 'on' : ''}`} onClick={flip}><i /></button>
    </div>
  );
}
