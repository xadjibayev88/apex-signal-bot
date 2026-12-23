// Kirish oynasining foni: ilovaning o'z aurorasi (nx/auth.css). Yozuv ortida hech narsa suzmaydi (egasi 2026-12-23).
// phase: 'error' — qizg'ish yog'du, 'flood' — to'g'ri parol: yog'du ekranni yoritadi.
import './zap-sky.css';

export type SkyPhase = 'idle' | 'error' | 'flood';

export function AuroraSky({ phase }: { phase: SkyPhase }) {
  return <div className={`zap-sky is-${phase}`} aria-hidden="true"><span className="zap-alarm" /><span className="zap-flood" /></div>;
}
