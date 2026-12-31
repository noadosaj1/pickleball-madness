// How a padel ball bounces off turf, glass, fence and net. Flight and spin are shared with
// pickleball (../physics.js); everything the ball touches is padel's own.
import { BALL, COURT, NET, PHYS, backWall, netHeight, sideWall } from './court.js';
import { accel, collide } from '../physics.js';
import { V, clamp, copy, mad, mul, norm } from '../vec.js';

const R = BALL.r, ZERO = V();
export const makeBall = () => ({ p: V(0, 1, 0), v: V(), w: V() });
const fly = b => accel(b.v, b.w, PHYS, R);

// Turf with sand: grips the ball, and is a little softer than the hard floor of the official
// drop test (135 to 145 cm back from 2.54 m).
const turf = s => s < 0.35 ? 0 : clamp(0.765 - 0.006 * s, 0.5, 0.75);
// Glass is hard and smooth: a clean bounce that keeps most of its speed.
const GLASS = { e: s => clamp(0.8 - 0.008 * s, 0.55, 0.78), mu: 0.22 };
// Wires 5 cm apart: how the ball leaves depends on which part of a wire it meets. It looks random,
// but the same spot always answers the same way, so the ball can be predicted and tests repeat.
function wire(a, b) {
  const h = k => { const s = Math.sin(a * 127.1 * k + b * 311.7 + k * 74.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  return { a: h(1), b: h(2), e: h(3) };
}
function bounceOff(b, kind, n, at) {
  if (kind === 'glass') {
    const into = -(b.v.x * n.x + b.v.y * n.y + b.v.z * n.z);
    return collide(b, n, ZERO, GLASS.e(into), GLASS.mu, R);
  }
  const k = wire(Math.round((n.x ? at.z : at.x) / 0.01), Math.round(at.y / 0.01));
  const s = collide(b, norm(V(n.x + (n.x ? 0 : k.a * 0.24), k.b * 0.2, n.z + (n.x ? k.a * 0.24 : 0))), ZERO, 0.42 + 0.14 * k.e, 0.5, R);
  // A tilted wire must never let the ball through.
  if (b.v.x * n.x + b.v.z * n.z < 0.3) { if (n.x) b.v.x = n.x * 0.3; else b.v.z = n.z * 0.3; }
  return s;
}

function cordHit(z0, y0, z1, y1, cy, rad) {
  const dz = z1 - z0, dy = y1 - y0, fy = y0 - cy, A = dz * dz + dy * dy, B = z0 * dz + fy * dy, C = z0 * z0 + fy * fy - rad * rad;
  if (A < 1e-14 || B >= 0) return -1;
  if (C <= 0) return 0;
  const D = B * B - A * C; if (D < 0) return -1;
  const t = (-B - Math.sqrt(D)) / A; return t <= 1 ? t : -1;
}
export const outside = p => Math.abs(p.x) > COURT.halfW || Math.abs(p.z) > COURT.halfL;

// Advances the ball one fixed step. emit(type, data): 'bounce', 'wall', 'net' or 'cord'.
export function stepBall(b, dt, emit) {
  const a = fly(b);
  let from = copy(b.p), to = V(from.x + b.v.x * dt + a.x * dt * dt / 2, from.y + b.v.y * dt + a.y * dt * dt / 2, from.z + b.v.z * dt + a.z * dt * dt / 2), done = 0;
  b.v = mad(b.v, a, dt); b.w = mul(b.w, 1 - PHYS.spinDecay * dt);
  for (let i = 0; i < 6; i++) {
    let best = null;
    const see = (t, type, data) => { if (t >= 0 && t <= 1 && (!best || t < best.t)) best = { t, type, data }; };
    if (to.y < R && to.y < from.y) see(from.y <= R ? 0 : (from.y - R) / (from.y - to.y), 'turf');
    if (!outside(from)) {
      for (const [k, lim] of [['x', COURT.halfW - R], ['z', COURT.halfL - R]]) {
        const s = Math.sign(to[k] - from[k]); if (!s || to[k] * s <= lim) continue;
        const t = Math.max(0, (lim - from[k] * s) / ((to[k] - from[k]) * s)), y = from.y + (to.y - from.y) * t;
        const kind = k === 'x' ? sideWall(from.z + (to.z - from.z) * t, y) : backWall(y);
        if (kind) see(t, 'wall', { kind, n: k === 'x' ? V(-s, 0, 0) : V(0, 0, -s) });
      }
      if (Math.abs(from.z) < 0.6 || from.z * to.z <= 0) {
        const top = netHeight(from.x) - NET.cordR, s = from.z >= 0 ? 1 : -1;
        see(cordHit(from.z, from.y, to.z, to.y, top, R + NET.cordR), 'cord', top);
        if (to.z * s < R && to.z * s < from.z * s) {
          const t = Math.abs(from.z) <= R ? 0 : (from.z * s - R) / (from.z * s - to.z * s);
          if (from.y + (to.y - from.y) * t < top) see(t, 'net', s);
        }
      }
    }
    if (!best) break;
    const at = V(from.x + (to.x - from.x) * best.t, from.y + (to.y - from.y) * best.t, from.z + (to.z - from.z) * best.t);
    done += (1 - done) * best.t;
    if (best.type === 'turf') {
      at.y = R; const s = -b.v.y;
      collide(b, V(0, 1, 0), ZERO, turf(s), 0.5, R);
      if (s > 0.35) emit('bounce', { p: copy(at), speed: s }); else { b.v.x *= 0.99; b.v.z *= 0.99; }
    } else if (best.type === 'wall') {
      const { kind, n } = best.data, speed = bounceOff(b, kind, n, at);
      if (speed > 0.2) emit('wall', { p: copy(at), kind, n, speed });
    } else if (best.type === 'cord') {
      const s = collide(b, norm(V(0, at.y - best.data, at.z)), ZERO, 0.35, 0.2, R); if (s > 0.2) emit('cord', { p: copy(at), speed: s });
    } else {
      at.z = best.data * R; const s = collide(b, V(0, 0, best.data), ZERO, 0.08, 0.3, R);
      b.v.x *= 0.5; b.v.y *= 0.6; if (s > 0.2) emit('net', { p: copy(at), speed: s });
    }
    from = at; to = mad(from, b.v, dt * (1 - done));
    if (done >= 1) break;
  }
  b.p = to; if (b.p.y < R) b.p.y = R;
}

// Free flight to the first bounce, walls left out, with the height it clears the net by.
export function flight(p0, v0, w0, dt = 1 / 120) {
  const b = { p: copy(p0), v: copy(v0), w: copy(w0) }; let clear = Infinity;
  for (let t = 0; t < 4; t += dt) {
    const a = fly(b), p = b.p, q = V(p.x + b.v.x * dt + a.x * dt * dt / 2, p.y + b.v.y * dt + a.y * dt * dt / 2, p.z + b.v.z * dt + a.z * dt * dt / 2);
    b.v = mad(b.v, a, dt);
    if (p.z * q.z <= 0 && p.z !== q.z) { const f = p.z / (p.z - q.z); clear = p.y + (q.y - p.y) * f - R - netHeight(p.x + (q.x - p.x) * f); }
    if (q.y <= R && b.v.y < 0) { const f = clamp((p.y - R) / (p.y - q.y || 1), 0, 1); return { p: V(p.x + (q.x - p.x) * f, R, p.z + (q.z - p.z) * f), t: t + dt * f, clear }; }
    b.p = q;
  }
  return { p: b.p, t: 4, clear };
}
// Launch velocity that lands on (tx, tz) after about T seconds.
export function solveShot(p0, tx, tz, T, w = V()) {
  const v = V((tx - p0.x) / T, PHYS.g * T / 2 - (p0.y - R) / T, (tz - p0.z) / T); let f;
  for (let i = 0; i < 12; i++) {
    f = flight(p0, v, w);
    v.x += (tx - f.p.x) / T * 0.9; v.z += (tz - f.p.z) / T * 0.9; v.y += (T - f.t) * PHYS.g * 0.5;
  }
  return { v, clear: f.clear };
}
export function solveShotOver(p0, tx, tz, margin, Tmin, w) {
  let s; for (let T = Tmin; T < 2.6; T += 0.06) { s = solveShot(p0, tx, tz, T, w); if (s.clear >= margin) break; }
  return s;
}

// Where a ball will go: a point every 1/60 s until its second bounce, with the bounces (n) and
// walls (w) so far, plus the first landing and each wall it meets.
export function predict(ball, maxT = 4) {
  const b = { p: copy(ball.p), v: copy(ball.v), w: copy(ball.w) }, path = [], walls = [], bounces = []; let i = 0;
  while (++i < maxT / PHYS.dt && bounces.length < 2 && !outside(b.p)) {
    const t = i * PHYS.dt;
    stepBall(b, PHYS.dt, (type, d) => { if (type === 'bounce') bounces.push({ ...d.p, t }); else if (type === 'wall') walls.push({ ...d, t }); });
    if (i % 4 === 0 && bounces.length < 2) path.push({ t, x: b.p.x, y: b.p.y, z: b.p.z, vz: b.v.z, n: bounces.length, w: walls.length });
  }
  return { path, walls, bounces };
}
