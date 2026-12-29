import test from 'node:test';
import assert from 'node:assert/strict';
import { BALL, COURT, NET, PHYS, netHeight } from '../js/constants.js';
import { V, norm, mulberry } from '../js/vec.js';
import { accel, flight, hitPaddle, makeBall, solvePaddle, solveShot, stepBall, sweepPaddle } from '../js/physics.js';
import { makePose, mouseToPlane, planeToMouse, PlayerPaddle } from '../js/paddle.js';

const run = (b, n, paddles = [], ev = []) => { for (let i = 0; i < n; i++) stepBall(b, PHYS.dt, paddles, (t, d) => ev.push({ t, ...d })); return ev; };
const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m || ''} ${a} vs ${b}`);

test('regulation court, net and ball sizes', () => {
  near(COURT.halfW * 2, 6.096, 1e-9); near(COURT.halfL * 2, 13.4112, 1e-9); near(COURT.kitchen, 2.1336, 1e-9);
  near(netHeight(0), 0.8636, 1e-9); near(netHeight(COURT.halfW), 0.9144, 1e-9);
  assert.ok(BALL.r * 2 >= 0.0729 && BALL.r * 2 <= 0.0755);
  assert.ok(BALL.m >= 0.0221 && BALL.m <= 0.0265);
});

test('drop test rebounds within the regulation 30-34 inch range (from 78 in)', () => {
  const b = makeBall(); b.p = V(2, 78 * 0.0254 + BALL.r, 3);
  let peak = 0, bounced = false;
  for (let i = 0; i < 480; i++) { stepBall(b, PHYS.dt, [], t => { if (t === 'bounce') bounced = true; }); if (bounced && b.v.y > 0) peak = Math.max(peak, b.p.y); }
  near((peak - BALL.r) / 0.0254, 32, 3.5, 'rebound inches');
});

test('drag slows the ball and terminal speed is finite', () => {
  assert.ok(accel(V(0, 0, -20), V()).z > 0);
  near(Math.sqrt(PHYS.g / PHYS.drag), 16, 3);
});

test('topspin dips, backspin floats, sidespin curves', () => {
  const go = w => flight(V(0, 1, 6), V(0, 4, -11), w).p;
  const flat = go(V()), top = go(V(-120, 0, 0)), back = go(V(120, 0, 0)), side = go(V(0, 120, 0));
  assert.ok(top.z > flat.z + 0.5, 'topspin lands shorter');
  assert.ok(back.z < flat.z - 0.3, 'backspin lands longer');
  assert.ok(Math.abs(side.x) > 0.5, 'sidespin moves sideways');
});

test('ball never passes through the net at any speed, height or angle', () => {
  const rng = mulberry(5);
  for (let i = 0; i < 1500; i++) {
    const s = rng() < 0.5 ? 1 : -1, x = (rng() - 0.5) * 5, sp = 3 + rng() * 45;
    const b = makeBall(); b.p = V(x, 0.1 + rng() * 0.72, s * (0.05 + rng() * 0.6)); b.v = V((rng() - 0.5) * 2, 0, -s * sp);
    for (let k = 0; k < 90; k++) {
      const z = b.p.z, y = b.p.y; stepBall(b, PHYS.dt, [], () => {});
      if (z * b.p.z < 0) assert.ok(Math.max(y, b.p.y) > netHeight(b.p.x) - 0.01, `through net at y=${b.p.y} speed ${sp}`);
    }
  }
});

test('net cord deflects the ball instead of ignoring it', () => {
  const b = makeBall(); b.p = V(0, netHeight(0) + BALL.r * 0.6, 0.5); b.v = V(0, 0.4, -9);
  const ev = run(b, 60);
  assert.ok(ev.some(e => e.t === 'cord'));
  assert.ok(Math.abs(b.v.z) < 8.5);
});

test('swept collision: fast swings and fast balls never tunnel through the face', () => {
  const rng = mulberry(9);
  for (let i = 0; i < 4000; i++) {
    const n = norm(V((rng() - 0.5), (rng() - 0.5), -1));
    const swing = 5 + rng() * 60, vb = 5 + rng() * 40, a = (rng() - 0.5) * 0.2, c = (rng() - 0.5) * 0.15;
    const p0 = V(0, 1, 5), A = makePose(p0, n, rng() * 3 - 1.5, V(n.x * swing, n.y * swing, n.z * swing));
    // Place the ball on the hitting side so that it meets the face mid-step.
    const f = 0.02 + rng() * 0.96, dt = PHYS.dt;
    const B = { ...A, p: V(p0.x + n.x * swing * dt, p0.y + n.y * swing * dt, p0.z + n.z * swing * dt) };
    const gap = 0.0442 + (swing + vb) * dt * f;
    const q0 = V(p0.x + n.x * gap + A.u.x * a + A.w.x * c, p0.y + n.y * gap + A.u.y * a + A.w.y * c, p0.z + n.z * gap + A.u.z * a + A.w.z * c);
    const q1 = V(q0.x - n.x * vb * dt, q0.y - n.y * vb * dt, q0.z - n.z * vb * dt);
    const h = sweepPaddle({ prev: A, cur: B }, q0, q1, 0);
    assert.ok(h, `missed at swing ${swing} ball ${vb}`);
    near(h.t, f, 0.02); near(h.off.a, a, 1e-6); near(h.off.c, c, 1e-6);
  }
});

test('faster swings hit harder, off-centre hits are weaker and deflect', () => {
  const hit = (sp, off) => { const b = makeBall(); b.v = V(0, 0, 8); hitPaddle(b, makePose(V(), V(0, 0, -1), 0, V(0, 0, -sp)), off, 1); return b.v; };
  const c = { a: 0, c: 0 };
  assert.ok(-hit(10, c).z > -hit(5, c).z + 4);
  const off = hit(8, { a: 0, c: 0.08 });
  assert.ok(-off.z < -hit(8, c).z * 0.95);
  assert.ok(Math.abs(off.x) > 0.5);
});

test('brushing up the ball makes topspin, brushing down makes backspin', () => {
  const spin = vy => { const b = makeBall(); b.v = V(0, 0, 8); hitPaddle(b, makePose(V(), V(0, 0, -1), 0, V(0, vy, -6)), { a: 0, c: 0 }, 1); return b.w.x; };
  assert.ok(spin(6) < -20); assert.ok(spin(-6) > 20);
});

test('shot and paddle solvers agree with the simulation', () => {
  const p = V(1, 0.8, -6), s = solveShot(p, -1.5, 5, 1.2);
  const f = flight(p, s.v, V()); near(f.p.x, -1.5, 0.03); near(f.p.z, 5, 0.03);
  const b = makeBall(); b.v = V(1, -2, -7); b.w = V(30, 0, 0);
  const { n, v } = solvePaddle(b, s.v);
  hitPaddle(b, makePose(V(), n, 0, v, 1), { a: 0, c: 0 }, 1);
  near(b.v.x, s.v.x, 0.05); near(b.v.y, s.v.y, 0.05); near(b.v.z, s.v.z, 0.05);
});

test('mouse mapping round-trips and the paddle face follows the movement', () => {
  const view = { aspect: 4 / 3, sens: 1.2 };
  for (const [x, y] of [[0, 1], [0.8, 0.4], [-1, 1.6]]) { const m = planeToMouse(x, y, view), q = mouseToPlane(m.mx, m.my, view); near(q.x, x, 1e-9); near(q.y, y, 1e-9); }
  const swing = (dx, dy) => { const p = new PlayerPaddle(); p.jump(0, 1); for (let i = 0; i < 24; i++) p.step(PHYS.dt, { x: dx * i / 240, y: 1 + dy * i / 240 }, V(0, 0, 7), V()); return p.pose; };
  assert.ok(swing(4, 0).n.x > 0.12); assert.ok(swing(-4, 0).n.x < -0.12);
  assert.ok(swing(0, 4).n.y > swing(0, -4).n.y + 0.15);
  assert.ok(swing(0, 4).v.z < -4, 'swinging drives the paddle forward');
});
