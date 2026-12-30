// What a player can wear. An outfit is only a short list of names, such as
// { shirt: 'red', pattern: 'stripes', racket: 'flames', hat: 'cap' }, so the same choice
// keeps working if the players are drawn differently one day. Looks never change the play.
import { RIVALS } from './ladder.js';

export const SHIRTS = {
  blue: ['Blue', 0x2468b4, 0xf1f4f6], red: ['Red', 0xc8372f, 0xf6f1ee], green: ['Green', 0x23814f, 0xeef3d2], purple: ['Purple', 0x7440bd, 0xf0e6ff],
  orange: ['Orange', 0xe57a24, 0x2b2f3a], pink: ['Pink', 0xdd5c93, 0xfff0f6], black: ['Black', 0x1c1f26, 0xd8ef3b], white: ['White', 0xf0f1ee, 0x24487a],
};
export const PATTERNS = { plain: 'Plain', stripes: 'Stripes', twotone: 'Two-tone' };
// name, accent, base, design. The bosses' own rackets come from the ladder.
export const RACKETS = {
  carbon: ['Carbon', '#d8ef3b', '#16191d', 'bands'], flames: ['Flames', '#ff4a1c', '#1a1214', 'flames'], waves: ['Waves', '#38b6ff', '#0b2440', 'waves'],
  checks: ['Checkers', '#f1f3ee', '#20262e', 'checks'], neon: ['Neon', '#ff3df0', '#120a24', 'neon'],
  ...Object.fromEntries(RIVALS.map(r => [r.id, [r.racket, ...r.look.paddle]])),
};
export const HATS = { cap: 'Cap', visor: 'Visor', band: 'Headband', none: 'No hat', crown: 'Crown' };
// Beaten rivals give away their racket, and the champion the crown too.
const PRIZE = { crown: RIVALS.length - 1, ...Object.fromEntries(RIVALS.map((r, i) => [r.id, i])) };
export const lockedBy = (id, beaten) => Object.hasOwn(PRIZE, id) && PRIZE[id] >= beaten ? RIVALS[PRIZE[id]].name : null;
export const prizes = i => i === RIVALS.length - 1 ? `the ${RIVALS[i].racket} racket and the crown` : `the ${RIVALS[i].racket} racket`;

export const DEFAULT = { shirt: 'blue', pattern: 'plain', racket: 'carbon', hat: 'cap' };
const LISTS = { shirt: SHIRTS, pattern: PATTERNS, racket: RACKETS, hat: HATS };
// Anything unknown, or not earned yet, falls back to the default. A friend's outfit passes with all prizes.
export function tidyOutfit(o, beaten = RIVALS.length) {
  const out = { ...DEFAULT };
  for (const k in LISTS) if (o && typeof o[k] === 'string' && Object.hasOwn(LISTS[k], o[k]) && !lockedBy(o[k], beaten)) out[k] = o[k];
  return out;
}
export const sameOutfit = (a, b) => Object.keys(DEFAULT).every(k => a[k] === b[k]);
// For Opponent.dress() in actors.js.
export function lookOf(o) {
  const [, shirt, trim] = SHIRTS[o.shirt], light = o.shirt === 'white';
  return { shirt, trim, pattern: o.pattern, hat: o.hat, cap: o.hat === 'crown' ? 0xf0bf38 : o.hat === 'cap' || light ? 0xf3f3ee : trim, brow: 0.12, paddle: RACKETS[o.racket].slice(1) };
}
