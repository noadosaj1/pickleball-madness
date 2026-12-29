import { clamp } from './vec.js';
const KEY = 'pickleball-madness';
export const settings = { sens: 1, volume: 0.7, hand: 1, follow: true };
try { settings.follow = !matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { /* keep on */ }
try {
  const s = JSON.parse(localStorage.getItem(KEY)) || {};
  if (Number.isFinite(s.sens)) settings.sens = clamp(s.sens, 0.8, 2);
  if (Number.isFinite(s.volume)) settings.volume = clamp(s.volume, 0, 1);
  if (s.hand === -1) settings.hand = -1;
  if (typeof s.follow === 'boolean') settings.follow = s.follow;
} catch { /* storage blocked: keep the defaults */ }
export function save() { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* ignore */ } }
