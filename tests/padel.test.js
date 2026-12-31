import test from 'node:test';
import assert from 'node:assert/strict';
import { BALL, COURT, PHYS, RACKET, netHeight, sideWall, backWall } from '../js/padel/court.js';
import { makeBall, predict, stepBall } from '../js/padel/physics.js';
import { PadelGame, TYPES, feedShot } from '../js/padel/game.js';
import { PadelLook } from '../js/padel/look.js';
import { V, copy, len, mulberry } from '../js/vec.js';

const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m || ''} ${a} vs ${b}`);
const run = (b, n) => { const ev = []; for (let i = 0; i < n; i++) stepBall(b, PHYS.dt, (t, d) => ev.push({ t, ...d })); return ev; };
const ball = (p, v, w = V()) => ({ p, v, w });

test('padel sizes follow the official rules', () => {
  assert.equal(COURT.halfL * 2, 20); near(netHeight(0), 0.88, 1e-9); near(netHeight(3), 0.92, 1e-9);
  assert.ok(BALL.r * 2 >= 0.0635 && BALL.r * 2 <= 0.0677 && BALL.m >= 0.056 && BALL.m <= 0.0594);
  assert.ok(RACKET.halfWid * 2 <= 0.26 && RACKET.thick <= 0.038 && RACKET.hole * 2 >= 0.009 && RACKET.hole * 2 <= 0.013);
  assert.equal(backWall(2.9), 'glass'); assert.equal(backWall(3.5), 'fence'); assert.equal(backWall(4.1), null);
  assert.equal(sideWall(9, 2.5), 'glass'); assert.equal(sideWall(-7, 2.5), 'fence'); assert.equal(sideWall(1, 1), 'fence'); assert.equal(sideWall(1, 3.2), null);
});

test('a ball dropped from 2.54 m comes up a little lower than on a hard floor', () => {
  const b = ball(V(0, 2.54 + BALL.r, 5), V()); let top = 0, hit = false;
  for (let i = 0; i < 400; i++) { stepBall(b, PHYS.dt, t => { if (t === 'bounce') hit = true; }); if (hit) { if (b.v.y <= 0) break; top = b.p.y - BALL.r; } }
  assert.ok(top > 1.15 && top < 1.45, `rebound ${top}`);
});

test('glass gives a clean bounce, and topspin changes the angle', () => {
  const b = ball(V(0, 1.2, 9.5), V(2, 0, 10)), ev = run(b, 20);
  assert.equal(ev[0].t, 'wall'); assert.equal(ev[0].kind, 'glass'); assert.ok(b.v.z < -6 && b.v.z > -8.5); assert.ok(b.v.x > 1);
  const flat = ball(V(0, 1.2, 9.5), V(0, 0, 10)), top = ball(V(0, 1.2, 9.5), V(0, 0, 10), V(120, 0, 0)); run(flat, 20); run(top, 20);
  assert.ok(Math.abs(top.v.y - flat.v.y) > 0.5);
});

test('the fence is messy, but the same ball always comes off it the same way', () => {
  const out = [], shoot = z => { const b = ball(V(2.6, 1.2, z), V(8, 0, 3)); run(b, 20); return b.v; };
  for (let i = 0; i < 30; i++) out.push(shoot(1 + i * 0.037));
  const angles = out.map(v => Math.atan2(v.z, -v.x)); assert.ok(Math.max(...angles) - Math.min(...angles) > 0.3); assert.ok(out.every(v => v.x < 0));
  assert.deepEqual(shoot(1.2), shoot(1.2));
});

test('no speed gets a ball through a wall, and only high ones leave the court', () => {
  const r = mulberry(3);
  for (let i = 0; i < 400; i++) {
    const a = r() * 6.28, b = ball(V((r() - 0.5) * 5, 0.3 + r() * 1.5, (r() - 0.5) * 18), V(Math.cos(a) * 45, (r() - 0.5) * 8, Math.sin(a) * 45));
    for (let k = 0; k < 120; k++) { const was = copy(b.p); stepBall(b, PHYS.dt, () => {}); if (Math.abs(b.p.x) > 3 || Math.abs(b.p.z) > 10) { assert.ok(was.y > 2.9, `left at height ${was.y}`); break; } }
  }
  const b = ball(V(0, 3.9, 9), V(0, 6, 10)); run(b, 60); assert.ok(b.p.z > 10);
});

test('the machine feeds what it says, clears the net and leaves a playable ball', () => {
  const r = mulberry(8);
  for (const pace of [0.85, 1, 1.2]) for (const type of TYPES) for (let i = 0; i < 12; i++) {
    const f = feedShot(type, pace, r); assert.ok(f, `${type} at ${pace}`);
    const first = f.plan.walls[0];
    if (type === 'back') assert.ok(first.kind === 'glass' && first.n.z === -1); if (type === 'side') assert.ok(first.kind === 'glass' && first.n.x); if (type === 'fence') assert.equal(first.kind, 'fence');
    assert.ok(f.spot.y >= 0.45 && f.spot.z <= 8.5 && f.plan.bounces[0].z > 0);
    const b = makeBall(); Object.assign(b, f.ball, { v: copy(f.ball.v) }); const again = predict(b); near(again.spot?.z ?? f.spot.z, f.spot.z, 1e-9);
  }
});

// Walks to the mark, points at the ball and swipes up as it comes off the wall.
function play(type, pace, seconds, { swing = true, seed = 4 } = {}) {
  const hits = [], results = [], g = new PadelGame((t, d) => { if (t === 'hit') hits.push(d); if (t === 'result') results.push(d); }, mulberry(seed));
  g.start(type, pace); const input = { move: { x: 0, z: 0 }, target: { x: 0.3, y: 0.7 } }; let y = 0.6;
  for (let i = 0; i < seconds * 240; i++) {
    const p = g.player, s = g.live && g.spot ? g.stand : null; input.move.x = s ? Math.max(-1, Math.min(1, (s.x - p.x) * 4)) : 0; input.move.z = s ? Math.max(-1, Math.min(1, (s.z - p.z) * 4)) : 0;
    const hit = g.crossing(), ready = g.live && hit && g.r.w >= g.plan.walls.filter(w => w.t <= hit.t).length;
    if (hit && swing) input.target.x += (hit.x - p.x - input.target.x) * 0.03;
    const go = swing && ready && g.eta() < 0.1 && g.lead() > -0.3; y = go ? Math.min(2, y + 5 / 240) : y + ((hit && swing ? Math.max(0.3, hit.y - 0.35) : 0.6) - y) * 0.03; input.target.y = y;
    g.step(input);
  }
  return { g, hits, results };
}
test('letting the ball come off the wall and hitting it back works for every kind of ball', () => {
  for (const type of TYPES) for (const pace of [0.85, 1]) {
    const { g, hits, results } = play(type, pace, 60), good = results.filter(r => r.good).length;
    assert.ok(results.length >= 9, `${type}: ${results.length} balls`); assert.ok(good / results.length > 0.7, `${type} at ${pace}: ${good} of ${results.length}, ${results.filter(r => !r.good).map(r => r.msg)}`);
    if (type !== 'open') assert.ok(hits.filter(h => h.wall).length / hits.length > 0.8); assert.ok(g.stats.balls === results.length);
  }
});
test('without a swing the racket never gets in the way of a ball', () => {
  const { hits, results } = play('back', 1, 30, { swing: false }); assert.equal(hits.length, 0); assert.ok(results.every(r => r.msg === 'Bounced twice'));
});

test('the view turns to the glass and is back at the racket in time to hit', () => {
  const look = new PadelLook(); let most = 0; const at = [];
  const g = new PadelGame(() => {}, mulberry(2)); g.start('back', 0.85); g.player.z = 9;
  for (let i = 0; i < 240 * 40; i++) {
    g.step({ move: { x: 0, z: 0 }, target: { x: 0.3, y: 0.7 } }); if (i % 4) continue; look.update(1 / 60, g, true); most = Math.max(most, Math.abs(look.yaw));
    if (g.live && g.r.w && Math.abs(g.lead()) < 0.04 && Math.abs(g.ball.p.x) < 1.5) at.push(Math.abs(look.yaw));
  }
  assert.ok(most > 1.3, `turned ${most}`); assert.ok(at.length > 3 && Math.max(...at) < 0.8, `at the hit ${at}`);
  const still = new PadelLook(); g.start('back', 1); for (let i = 0; i < 240 * 8; i++) { g.step({ move: { x: 0, z: 0 }, target: { x: 0.3, y: 0.7 } }); if (i % 4 === 0) still.update(1 / 60, g, false); }
  assert.ok(Math.abs(still.yaw) < 0.6); still.turn(g); for (let i = 0; i < 60; i++) still.update(1 / 60, g, false); assert.ok(Math.abs(still.yaw) > 2);
});
