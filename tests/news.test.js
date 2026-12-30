import test from 'node:test';
import assert from 'node:assert/strict';
import { NEWS, unseen } from '../js/news.js';

test('every update has the next id, a date and something to read', () => {
  NEWS.forEach((n, i) => {
    assert.equal(n.id, NEWS.length - i, 'newest first, no gaps'); assert.ok(n.date && n.items.length);
    for (const [title, text] of n.items) assert.ok(title.length < 40 && text.length > 0 && text.length < 120);
  });
});
test('the popup shows what is new since the last visit, once', () => {
  const n = [5, 4, 3, 2, 1].map(id => ({ id })), ids = seen => unseen(seen, n).map(x => x.id);
  assert.deepEqual(ids(0), [5]); assert.deepEqual(ids(5), []); assert.deepEqual(ids(3), [5, 4]); assert.deepEqual(ids(1), [5, 4, 3]);
});
