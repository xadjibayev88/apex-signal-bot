import { useState } from 'react';
import { Ic } from './Icons';
import { setUiSound, uiSound, uiSoundOn } from '../engine/uisound';

/** Profil → Ilova → «Ovoz effektlari»: tugma, oyna va natija ovozlari. */
export function SoundSetting() {
  const [on, setOn] = useState(uiSoundOn);
  const flip = () => {
    const next = !on;
    setUiSound(next);
    setOn(next);
    if (next) uiSound('on'); // yoqilgani darhol eshitiladi
  };
  return (
    <div className="setting sound-setting">
      <span>
        <Ic name={on ? 'speaker' : 'mute'} size={20} /> Ovoz effektlari
        <br />
        <small className="muted">{on ? 'Tugma, oyna va natija ovozlari yoqilgan' : "Ilova ovozsiz ishlaydi"}</small>
      </span>
      <button type="button" role="switch" aria-checked={on} aria-label="Ovoz effektlari" className={`px-sw ${on ? 'on' : ''}`} onClick={flip}><i /></button>
    </div>
  );
}
