import test from 'node:test';
import assert from 'node:assert/strict';
import { mulberry } from '../js/vec.js';
import { Game } from '../js/game.js';
import { EYE, fovFor } from '../js/paddle.js';
import { Look } from '../js/look.js';
import { Follower } from './bot.js';

const ASPECT = 4 / 3, TH = Math.tan(fovFor(ASPECT) / 2);
// Screen position (-1..1) of a point for a head turned by (yaw, pitch).
function screen(q, p, l) {
  const x = q.x - p.x, y = q.y - EYE.y, z = q.z - p.z - EYE.back, c = Math.cos(l.yaw), s = Math.sin(l.yaw);
  const X = x * c - z * s, Z = x * s + z * c, C = Math.cos(l.pitch), S = Math.sin(l.pitch), Y = y * C + Z * S, D = -(Z * C - y * S);
  return D <= 0.05 ? null : { x: X / D / TH / ASPECT, y: Y / D / TH };
}
const seen = q => q && Math.abs(q.x) < 1 && Math.abs(q.y) < 1;

function watch(mode, strength, fps = 60, seeds = [1, 2]) {
  const m = { n: 0, ball: 0, hits: 0, paddle: 0, top: 0, jerk: 0, yaw: 0, down: 0, shots: '' };
  for (const seed of seeds) {
    const rng = mulberry(seed), look = new Look(); let hit = false;
    const g = new Game((t, d) => { if (t === 'hit' && d.who === 'player') { hit = true; m.shots += d.out.x.toFixed(6); } }, rng), bot = new Follower(rng);
    g.startMatch('player'); let py = look.yaw, pp = look.pitch, pw = 0;
    for (let f = 0; f < fps * 60; f++) {
      for (let i = 0; i < 240 / fps; i++) g.step(bot.update(1 / 240, g));
      look.update(1 / fps, g, mode, strength);
      const w = Math.hypot(look.yaw - py, look.pitch - pp) * fps; m.top = Math.max(m.top, w); m.jerk = Math.max(m.jerk, Math.abs(w - pw)); py = look.yaw; pp = look.pitch; pw = w;
      if (g.phase === 'rally' && g.ball.p.z < g.player.z - 1) { m.n++; if (seen(screen(g.ball.p, g.player, look))) m.ball++; }
      if (hit) { hit = false; m.hits++; m.yaw = Math.max(m.yaw, Math.abs(look.yaw)); m.down += look.pitch; if (seen(screen(g.paddle.pose.p, g.player, look))) m.paddle++; }
    }
  }
  m.down /= m.hits; return m;
}

test('the mix keeps the ball in sight and has the paddle in view at every hit', () => {
  const m = watch('mix', 0.8), off = watch('off', 0.8);
  assert.ok(m.hits > 15); assert.ok(m.ball / m.n > 0.985, `ball in view ${m.ball / m.n}`); assert.equal(m.paddle, m.hits);
  assert.ok(m.down < off.down - 0.1, `looks down to the contact: ${m.down} vs ${off.down}`); assert.ok(m.yaw > 0.2, `turns to the side: ${m.yaw}`);
});
test('following the paddle keeps it in view, does not look up after the ball and rarely loses it', () => {
  const m = watch('paddle', 0.8); assert.equal(m.paddle, m.hits); assert.ok(m.ball / m.n > 0.9, `ball in view ${m.ball / m.n}`);
  const g = new Game(() => {}, mulberry(1)), look = new Look(); g.startDrill('feed', { type: 'lob' });
  for (let i = 0; i < 240 * 10; i++) { g.step({ move: { x: 0, z: 0 }, target: { x: 0.35, y: 0.6 } }); look.update(1 / 240, g, 'paddle', 0.8); assert.ok(look.pitch <= EYE.pitch + 0.03, `looks up: ${look.pitch}`); }
});
test('head turns stay smooth and calm in every mode, at 30, 60 and 120 frames', () => {
  for (const mode of ['mix', 'ball', 'paddle']) for (const fps of [30, 60, 120]) {
    const m = watch(mode, 1, fps, [3]);
    assert.ok(m.top < 5, `${mode} ${fps}: ${m.top} rad/s`); assert.ok(m.jerk < 90 / fps, `${mode} ${fps}: speed change ${m.jerk} per frame`);
  }
});
test('the camera never changes a shot', () => { assert.equal(watch('mix', 1).shots, watch('off', 1).shots); });
