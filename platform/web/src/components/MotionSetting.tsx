import { useState } from 'react';
import { Ic } from './Icons';
import { getMotionPref, setMotionPref, type MotionPref } from '../engine/reduce-motion';

/** Profil → «Harakat»: odatiy yoki kamaytirilgan (siljish va sakrashlarsiz). */
export function MotionSetting() {
  const [pref, setPref] = useState<MotionPref>(getMotionPref());
  const pick = (p: MotionPref) => {
    setPref(p);
    setMotionPref(p);
  };
  return (
    <div className="setting theme-setting motion-setting">
      <span>
        <Ic name="sparkle" size={18} /> Harakat
        <br />
        <small className="muted">{pref === 'reduce' ? "Kamaytirilgan — siljish va sakrashlarsiz" : "Odatiy — telefon sozlamasiga qarab"}</small>
      </span>
      <div className="seg theme-seg" role="radiogroup" aria-label="Harakat">
        {([['system', 'Odatiy'], ['reduce', 'Kam']] as const).map(([id, label]) => (
          <button key={id} type="button" role="radio" aria-checked={pref === id} className={pref === id ? 'on' : ''} onClick={() => pick(id)}>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
