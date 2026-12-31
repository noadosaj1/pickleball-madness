// What a player can wear. An outfit is only a short list of names, such as
// { shirt: 'red', pattern: 'stripes', racket: 'flames', hat: 'cap' }, so the same choice
// keeps working if the players are drawn differently one day. Looks never change the play.
import { RIVALS } from './ladder.js';

// name, colour, second colour
export const SHIRTS = {
  blue: ['Blue', 0x2468b4, 0xf1f4f6], red: ['Red', 0xc8372f, 0xf6f1ee], green: ['Green', 0x23814f, 0xeef3d2], purple: ['Purple', 0x7440bd, 0xf0e6ff],
  orange: ['Orange', 0xe57a24, 0x2b2f3a], pink: ['Pink', 0xdd5c93, 0xfff0f6], black: ['Black', 0x1c1f26, 0xd8ef3b], white: ['White', 0xf0f1ee, 0x24487a],
  yellow: ['Yellow', 0xf0c92b, 0x1c1f26], teal: ['Teal', 0x12a79a, 0xf6ff5a], sky: ['Sky', 0x5ab4ea, 0xffffff], lime: ['Lime', 0xb4dd2a, 0x1d2b33],
};
export const PATTERNS = { plain: ['Plain'], stripes: ['Stripes'], twotone: ['Two-tone'], hoops: ['Band'], checks: ['Checks'], sash: ['Sash'] };
// name, accent, base, design. The bosses' own rackets come from the ladder.
export const RACKETS = {
  carbon: ['Carbon', '#d8ef3b', '#16191d', 'bands'], flames: ['Flames', '#ff4a1c', '#1a1214', 'flames'], waves: ['Waves', '#38b6ff', '#0b2440', 'waves'],
  checks: ['Checkers', '#f1f3ee', '#20262e', 'checks'], neon: ['Neon', '#ff3df0', '#120a24', 'neon'],
  ...Object.fromEntries(RIVALS.map(r => [r.id, [r.racket, ...r.look.paddle]])),
};
export const HATS = { none: ['No hat'], cap: ['Cap'], visor: ['Visor'], band: ['Headband'], beanie: ['Beanie'], bucket: ['Bucket hat'], cowboy: ['Cowboy hat'], crown: ['Crown'] };
const HAT_COLORS = { white: ['White', 0xf3f3ee], black: ['Black', 0x1c1f26], red: ['Red', 0xc8372f], blue: ['Blue', 0x2468b4], yellow: ['Yellow', 0xe0a92a], green: ['Green', 0x23814f] };
const HAIR = { short: ['Short'], spiky: ['Spiky'], mohawk: ['Mohawk'], afro: ['Afro'], curly: ['Curly'], long: ['Long'], bun: ['Bun'], pony: ['Ponytail'], bald: ['Bald'] };
const HAIR_COLORS = { black: ['Black', 0x17120f], dark: ['Dark brown', 0x3a261a], brown: ['Brown', 0x7a4a24], blond: ['Blond', 0xd9b15a], red: ['Red', 0xb5451f], white: ['White', 0xe9edf2], blue: ['Blue', 0x2f86e8], pink: ['Pink', 0xe2478f] };
const SKIN = { one: ['Skin 1', 0xf3d3bd], two: ['Skin 2', 0xe0b08c], three: ['Skin 3', 0xc68d6a], four: ['Skin 4', 0xa36b48], five: ['Skin 5', 0x7a4a30], six: ['Skin 6', 0x54321f] };
const BEARDS = { none: ['None'], moustache: ['Moustache'], beard: ['Beard'], long: ['Long beard'] };
const GLASSES = { none: ['None'], shades: ['Sunglasses'], round: ['Round'], sport: ['Sport'] };
const CLOTH = { black: ['Black', 0x20262f, 0xd8ef3b], white: ['White', 0xf1f2ee, 0x2a7fd0], blue: ['Blue', 0x2468b4, 0xf4f4f0], red: ['Red', 0xc8372f, 0xf4f4f0], green: ['Green', 0x23814f, 0xf4f4f0], purple: ['Purple', 0x7440bd, 0xf4f4f0], orange: ['Orange', 0xe57a24, 0xf4f4f0], pink: ['Pink', 0xdd5c93, 0xf4f4f0] };   // the second colour is the sole of the shoe
const BAND_COLORS = { white: ['White', 0xf3f3ee], black: ['Black', 0x1c1f26], red: ['Red', 0xc8372f], blue: ['Blue', 0x2468b4], yellow: ['Yellow', 0xe0a92a], lime: ['Lime', 0xd8ef3b] };

const LISTS = { shirt: SHIRTS, pattern: PATTERNS, racket: RACKETS, hat: HATS, hatColor: HAT_COLORS, hair: HAIR, hairColor: HAIR_COLORS, skin: SKIN, beard: BEARDS, shorts: CLOTH, shoes: CLOTH, glasses: GLASSES, wrist: { on: ['On'], off: ['Off'] }, wristColor: BAND_COLORS };
export const DEFAULT = { shirt: 'blue', pattern: 'plain', racket: 'carbon', hat: 'cap', hatColor: 'white', hair: 'short', hairColor: 'dark', skin: 'three', beard: 'none', shorts: 'black', shoes: 'white', glasses: 'none', wrist: 'on', wristColor: 'white' };
// The tabs of Customize. Each group is the part it changes, its heading, how it is shown, and when.
export const TABS = {
  Shirt: [['shirt', 'Colour', 'dots'], ['pattern', 'Pattern', 'three']],
  Racket: [['racket', 'Win more in Career', 'rackets']],
  Hat: [['hat', 'Hat', 'four'], ['hatColor', 'Colour', 'dots', o => o.hat !== 'none' && o.hat !== 'crown']],
  Hair: [['hair', 'Style', 'five'], ['hairColor', 'Colour', 'dots eight']],
  Face: [['skin', 'Skin', 'dots'], ['beard', 'Beard', 'four']],
  Legs: [['shorts', 'Shorts', 'dots eight'], ['shoes', 'Shoes', 'dots eight']],
  Extras: [['glasses', 'Glasses', 'four'], ['wrist', 'Wristbands', 'four'], ['wristColor', 'Colour', 'dots', o => o.wrist === 'on']],
};
const css = n => '#' + n.toString(16).padStart(6, '0');
// Everything there is for one part: { id, name, css, lock }. lock is the boss to beat first.
export const choices = (part, beaten) => Object.entries(LISTS[part]).map(([id, [name, color]]) => ({ id, name, css: typeof color === 'number' ? css(color) : '', lock: lockedBy(part, id, beaten) }));

// Beaten bosses give away their racket, and the champion the crown too. No list of them means all are won, as for a friend's outfit.
const CHAMPION = RIVALS.at(-1).id;
export function lockedBy(part, id, beaten) {
  const boss = part === 'hat' && id === 'crown' ? CHAMPION : part === 'racket' ? id : null, r = boss && RIVALS.find(x => x.id === boss);
  return r && beaten && !beaten.includes(boss) ? r.name : null;
}
export const prizes = r => r.id === CHAMPION ? `the ${r.racket} racket and the crown` : `the ${r.racket} racket`;

// Anything unknown, or not earned yet, falls back to the default.
export function tidyOutfit(o, beaten) {
  const out = { ...DEFAULT };
  for (const k in LISTS) if (o && typeof o[k] === 'string' && Object.hasOwn(LISTS[k], o[k]) && !lockedBy(k, o[k], beaten)) out[k] = o[k];
  return out;
}
export function surprise(beaten, rng = Math.random) {
  const out = {};
  for (const k in LISTS) { const ids = Object.keys(LISTS[k]).filter(id => !lockedBy(k, id, beaten)); out[k] = ids[Math.floor(rng() * ids.length)]; }
  for (const k of ['beard', 'glasses']) if (rng() < 0.4) out[k] = 'none';
  return out;
}
export const sameOutfit = (a, b) => Object.keys(DEFAULT).every(k => a[k] === b[k]);
// For Opponent.dress() and PlayerView.equip() in actors.js.
export function lookOf(o) {
  const [, shirt, trim] = SHIRTS[o.shirt], [, shoe, sole] = CLOTH[o.shoes];
  return { shirt, trim, pattern: o.pattern, shorts: CLOTH[o.shorts][1], shoe, sole, hat: o.hat, cap: o.hat === 'crown' ? 0xf0bf38 : HAT_COLORS[o.hatColor][1], style: o.hair, hair: HAIR_COLORS[o.hairColor][1],
    skin: SKIN[o.skin][1], beard: o.beard, glasses: o.glasses, wrist: o.wrist === 'on' ? BAND_COLORS[o.wristColor][1] : null, brow: 0.12, smile: 0.6, paddle: RACKETS[o.racket].slice(1) };
}
