import { clamp } from './vec.js';
import { LEVELS } from './ai.js';
import { RIVALS } from './ladder.js';
import { tidyOutfit } from './wardrobe.js';
import { LENGTHS } from './rules.js';
const KEY = 'pickleball-madness';
const VERSION = 2;
export const settings = { sens: 1, volume: 0.7, hand: 1, look: 'paddle', head: 0.8, level: 'easy', length: 'blitz', replay: true, ladder: 0, name: '', outfit: null };
export const tidyName = s => String(s || '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 12);
export const LOOKS = ['mix', 'ball', 'paddle', 'off'];
try { if (matchMedia('(prefers-reduced-motion: reduce)').matches) settings.head = 0.4; } catch { /* keep the default */ }
try {
  const s = JSON.parse(localStorage.getItem(KEY)) || {};
  if (Number.isFinite(s.sens)) settings.sens = clamp(s.sens, 0.8, 2);
  if (Number.isFinite(s.volume)) settings.volume = clamp(s.volume, 0, 1);
  if (Object.hasOwn(LEVELS, s.level)) settings.level = s.level;
  if (Object.hasOwn(LENGTHS, s.length)) settings.length = s.length;
  if (Number.isInteger(s.ladder)) settings.ladder = clamp(s.ladder, 0, RIVALS.length);      // rivals beaten so far
  settings.name = tidyName(s.name);
  if (s.outfit) settings.outfit = tidyOutfit(s.outfit, settings.ladder);      // null until something is chosen
  if (s.replay === false) settings.replay = false;
  if (s.hand === -1) settings.hand = -1;
  // Version 1 saved 'mix' for everyone, chosen or not. Since version 2 the paddle is the default.
  if (LOOKS.includes(s.look) && (s.v >= 2 || s.look !== 'mix')) settings.look = s.look;
  if (Number.isFinite(s.head)) settings.head = clamp(s.head, 0.3, 1);
} catch { /* storage blocked: keep the defaults */ }
export function save() { try { localStorage.setItem(KEY, JSON.stringify({ ...settings, v: VERSION })); } catch { /* ignore */ } }
