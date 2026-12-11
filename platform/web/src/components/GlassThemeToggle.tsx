// Light / Dark kaliti — namunaviy video 1:1 (egasi 2026-12-11): shishasimon tabletka, dumaloq tugma ustida
// tiniq shisha linza; bosilganda linza cho'zilib narigi chetga sirpanadi, quyosh ↔ oy, yozuv almashadi.
import { useEffect, useState } from 'react';
import { setThemePref } from '../engine/theme';
import './glass-theme-toggle.css';

const isDark = () => document.documentElement.dataset.theme !== 'light';

export function GlassThemeToggle({ onChange }: { onChange?: (dark: boolean) => void }) {
  const [dark, setDark] = useState(isDark);
  const [moved, setMoved] = useState(0);
  useEffect(() => {
    const mo = new MutationObserver(() => setDark(isDark()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => mo.disconnect();
  }, []);
  const toggle = () => {
    const html = document.documentElement;
    const next = !dark;
    html.classList.add('theme-anim');
    setMoved((n) => n + 1);
    setThemePref(next ? 'dark' : 'light');
    setDark(next);
    onChange?.(next);
    window.setTimeout(() => html.classList.remove('theme-anim'), 800);
  };
  return (
    <button
      type="button"
      className={`gtt ${dark ? 'is-dark' : 'is-light'}`}
      role="switch"
      aria-checked={dark}
      aria-label={dark ? 'Tungi rejim — kunduzgiga o‘tish' : 'Kunduzgi rejim — tungiga o‘tish'}
      onClick={toggle}
    >
      <span className="gtt-txt gtt-light" aria-hidden="true">Light</span>
      <span className="gtt-txt gtt-dark" aria-hidden="true">Dark</span>
      <span className="gtt-knob" aria-hidden="true">
        <span key={moved} className={`gtt-lens${moved ? ' go' : ''}`} />
        <span className="gtt-core">
          <svg className="gtt-sun" viewBox="0 0 24 24" width="20" height="20">
            <circle cx="12" cy="12" r="4.2" fill="currentColor" />
            <g stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M12 2.6v2.2M12 19.2v2.2M2.6 12h2.2M19.2 12h2.2M5.4 5.4l1.6 1.6M17 17l1.6 1.6M5.4 18.6 7 17M17 7l1.6-1.6" />
            </g>
          </svg>
          <svg className="gtt-moon" viewBox="0 0 24 24" width="20" height="20">
            <path d="M19.6 14.8A8 8 0 0 1 9.2 4.4a8 8 0 1 0 10.4 10.4z" fill="currentColor" />
          </svg>
        </span>
      </span>
    </button>
  );
}
