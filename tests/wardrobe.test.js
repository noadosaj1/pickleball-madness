import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT, HATS, PATTERNS, RACKETS, SHIRTS, lockedBy, lookOf, prizes, tidyOutfit } from '../js/wardrobe.js';
import { RIVALS } from '../js/ladder.js';

test('bosses give away their racket, and Ace the crown too', () => {
  const open = n => Object.keys(RACKETS).filter(id => !lockedBy(id, n));
  assert.equal(open(0).length, 5); assert.equal(lockedBy('blaze', 1), 'Blaze'); assert.equal(lockedBy('blaze', 2), null);
  assert.equal(open(RIVALS.length).length, Object.keys(RACKETS).length); assert.equal(lockedBy('crown', 4), 'Ace'); assert.equal(lockedBy('crown', 5), null);
  assert.match(prizes(4), /Gold.*crown/);
});
test('an outfit from storage or from a friend is always wearable', () => {
  for (const o of [null, 'x', 5, {}, { shirt: 'nope' }, { shirt: ['red'] }, { racket: 'constructor', hat: '__proto__' }]) assert.deepEqual(tidyOutfit(o), DEFAULT);
  const o = { shirt: 'pink', pattern: 'twotone', racket: 'ace', hat: 'crown', extra: 1 };
  assert.deepEqual(tidyOutfit(o), { shirt: 'pink', pattern: 'twotone', racket: 'ace', hat: 'crown' });
  assert.deepEqual(tidyOutfit(o, 2), { shirt: 'pink', pattern: 'twotone', racket: 'carbon', hat: 'cap' });
  for (const shirt in SHIRTS) for (const pattern in PATTERNS) for (const hat in HATS) for (const racket in RACKETS) { const l = lookOf({ shirt, pattern, hat, racket }); assert.ok(l.paddle.length === 3 && l.shirt !== l.trim); }
});
