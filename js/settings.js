import { clamp } from './vec.js';
const KEY = 'pickleball-madness';
export const settings = { sens: 1, volume: 0.7, hand: 1 };
try {
  const s = JSON.parse(localStorage.getItem(KEY)) || {};
  if (Number.isFinite(s.sens)) settings.sens = clamp(s.sens, 0.8, 2);
  if (Number.isFinite(s.volume)) settings.volume = clamp(s.volume, 0, 1);
  if (s.hand === -1) settings.hand = -1;
} catch { /* storage blocked: keep the defaults */ }
export function save() { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* ignore */ } }
