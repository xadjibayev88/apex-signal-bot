// Kirish oynasining foni: ilovaning o'z shisha foni (ui/auth.css). Yozuv ortida hech narsa suzmaydi (egasi 2026-12-23).
// phase: 'error' — qizg'ish yog'du, 'flood' — to'g'ri parol: yog'du ekranni yoritadi.

export type SkyPhase = 'idle' | 'error' | 'flood';

export function AuroraSky({ phase }: { phase: SkyPhase }) {
  return <div className={`zap-sky is-${phase}`} aria-hidden="true"><span className="zap-alarm" /><span className="zap-flood" /></div>;
}
