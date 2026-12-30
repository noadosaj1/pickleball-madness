import test from 'node:test';
import assert from 'node:assert/strict';
import { STICK, Thumbs, rest } from '../js/touch.js';
import { SWING } from '../js/swing.js';

const W = 844;
test('two thumbs work at the same time and each keeps its own job', () => {
  const t = new Thumbs();
  assert.equal(t.down(1, 120, 300, W), 'stick'); assert.equal(t.down(2, 700, 250, W), 'aim');
  t.drag(1, 120 + STICK, 300); t.drag(2, 720, 150);
  assert.ok(Math.abs(t.move.x - 1) < 1e-9 && Math.abs(t.move.z) < 1e-9); assert.deepEqual(t.take(), { x: 20, y: -100 }); assert.deepEqual(t.take(), { x: 0, y: 0 });
  assert.equal(t.down(3, 650, 200, W), null, 'a third finger does nothing'); t.drag(3, 0, 0); assert.deepEqual(t.take(), { x: 0, y: 0 });
  t.up(1); assert.deepEqual(t.move, { x: 0, z: 0 }); t.drag(2, 730, 150); assert.equal(t.take().x, 10);
});
test('the joystick has a calm middle, never exceeds full speed and turns back at once', () => {
  const t = new Thumbs(); t.down(1, 150, 250, W); t.drag(1, 154, 252); assert.deepEqual(t.move, { x: 0, z: 0 });
  t.drag(1, 150 + STICK / 2, 250); assert.ok(t.move.x > 0.3 && t.move.x < 0.6);
  t.drag(1, 400, 100); assert.ok(Math.abs(Math.hypot(t.move.x, t.move.z) - 1) < 1e-9);
  t.drag(1, 400 - STICK * 1.5, 100); assert.ok(t.move.x < 0, 'follows the thumb');
  const c = new Thumbs(); c.down(1, 2, 380, W); assert.deepEqual(c.move, { x: 0, z: 0 }, 'landing in a corner does not move you');
});
test('left-handed swaps the sides', () => {
  const t = new Thumbs(); t.hand = -1; assert.equal(t.down(1, 100, 200, W), 'aim'); assert.equal(t.down(2, 700, 200, W), 'stick');
});
test('a lifted thumb lets the paddle sink below the serve ball without swinging', () => {
  const t = new Thumbs(); let at = { x: -0.4, y: 1.6 }, top = 0;
  for (let i = 0; i < 60 * 3; i++) { const b = rest(at, t, 1 / 60, true); top = Math.max(top, Math.hypot(b.x - at.x, b.y - at.y) * 60); at = b; }
  assert.ok(Math.abs(at.y - 0.5) < 1e-6 && Math.abs(at.x - 0.3) < 1e-6); assert.ok(top < SWING.start * 1.01, `${top}`);
  t.aim = { id: 1 }; assert.deepEqual(rest({ x: 1, y: 2 }, t, 1, true), { x: 1, y: 2 });
});
