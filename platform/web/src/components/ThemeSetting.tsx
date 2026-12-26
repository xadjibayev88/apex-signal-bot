import { useState } from 'react';
import { Ic } from './Icons';
import { revealTheme, themePref, type ThemePref } from '../engine/theme';

const NOTE: Record<ThemePref, string> = { light: "Yorug' — kunduzi qulay", dark: 'Tungi — qorong‘ida ko‘zni charchatmaydi', auto: 'Telefon sozlamasiga qarab' };

/** Profil → «Ko'rinish»: yorug' (sukut), tungi yoki avto. */
export function ThemeSetting() {
  const [pref, setPref] = useState<ThemePref>(themePref);
  return (
    <div className="setting theme-setting">
      <span>
        <Ic name={pref === 'dark' ? 'moon' : 'sun'} size={20} /> Ko'rinish
        <br />
        <small className="muted">{NOTE[pref]}</small>
      </span>
      <div className="seg theme-seg" role="radiogroup" aria-label="Ko'rinish">
        {([['light', "Yorug'"], ['dark', 'Tungi'], ['auto', 'Avto']] as const).map(([id, label]) => (
          <button key={id} type="button" role="radio" aria-checked={pref === id} className={pref === id ? 'on' : ''} onClick={(e) => { setPref(id); void revealTheme(id, { x: e.clientX || innerWidth / 2, y: e.clientY || innerHeight / 2 }); }}>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
