import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT, HATS, PATTERNS, RACKETS, SHIRTS, TABS, choices, lockedBy, lookOf, prizes, surprise, tidyOutfit } from '../js/wardrobe.js';
import { RIVALS } from '../js/ladder.js';

const all = RIVALS.map(r => r.id);
test('bosses give away their racket, and Ace the crown too', () => {
  const open = b => choices('racket', b).filter(c => !c.lock).length;
  assert.equal(open([]), 5); assert.equal(open(['skye']), 6); assert.equal(open(all), Object.keys(RACKETS).length); assert.equal(open(undefined), 15);
  assert.equal(lockedBy('racket', 'blaze', []), 'Blaze'); assert.equal(lockedBy('racket', 'blaze', ['blaze']), null);
  assert.equal(lockedBy('hat', 'crown', all.slice(0, -1)), 'Ace'); assert.equal(lockedBy('hat', 'crown', all), null); assert.equal(lockedBy('hat', 'cap', []), null);
  assert.match(prizes(RIVALS.at(-1)), /Gold.*crown/);
});
test('an outfit from storage or from a friend is always wearable', () => {
  for (const o of [null, 'x', 5, {}, { shirt: 'nope' }, { shirt: ['red'] }, { racket: 'constructor', hat: '__proto__' }]) assert.deepEqual(tidyOutfit(o), DEFAULT);
  const o = { shirt: 'pink', pattern: 'twotone', racket: 'ace', hat: 'crown', extra: 1 };      // as saved before there was hair to choose
  assert.deepEqual(tidyOutfit(o), { ...DEFAULT, shirt: 'pink', pattern: 'twotone', racket: 'ace', hat: 'crown' });
  assert.deepEqual(tidyOutfit(o, ['benny']), { ...DEFAULT, shirt: 'pink', pattern: 'twotone', racket: 'carbon', hat: 'cap' });
  for (const shirt in SHIRTS) for (const pattern in PATTERNS) for (const hat in HATS) for (const racket in RACKETS) { const l = lookOf({ ...DEFAULT, shirt, pattern, hat, racket }); assert.ok(l.paddle.length === 3 && l.shirt !== l.trim); }
});
test('every part can be chosen in Customize, and a surprise only uses what is won', () => {
  const parts = Object.values(TABS).flat().map(([k]) => k); assert.deepEqual([...parts].sort(), Object.keys(DEFAULT).sort());
  for (const k of parts) assert.ok(choices(k).some(c => c.id === DEFAULT[k]), k);
  for (let i = 0; i < 300; i++) { const o = surprise(['benny']); assert.deepEqual(tidyOutfit(o, ['benny']), o); for (const v of Object.values(lookOf(o))) assert.notEqual(v, undefined); }
});
