import { clamp } from './vec.js';
const KEY = 'pickleball-madness';
export const settings = { sens: 1, volume: 0.7, hand: 1, look: 'mix', head: 0.8 };
export const LOOKS = ['mix', 'ball', 'paddle', 'off'];
try { if (matchMedia('(prefers-reduced-motion: reduce)').matches) settings.head = 0.4; } catch { /* keep the default */ }
try {
  const s = JSON.parse(localStorage.getItem(KEY)) || {};
  if (Number.isFinite(s.sens)) settings.sens = clamp(s.sens, 0.8, 2);
  if (Number.isFinite(s.volume)) settings.volume = clamp(s.volume, 0, 1);
  if (s.hand === -1) settings.hand = -1;
  if (LOOKS.includes(s.look)) settings.look = s.look;
  if (Number.isFinite(s.head)) settings.head = clamp(s.head, 0.3, 1);
} catch { /* storage blocked: keep the defaults */ }
export function save() { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* ignore */ } }
