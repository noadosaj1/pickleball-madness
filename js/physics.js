import { BALL, COURT, NET, PADDLE, PHYS, netHeight } from './constants.js';
import { V, copy, set, add, sub, mul, mad, dot, cross, len, norm, clamp } from './vec.js';

const R = BALL.r;
const REACH = R + PADDLE.thick / 2;   // ball centre to paddle mid-plane at contact

export const makeBall = () => ({ p: V(0, 1, 0), v: V(), w: V() });

// Gravity + quadratic air drag + Magnus lift from spin.
// Padel flies its own ball through the same air: air is its { g, drag, lift }, r its radius.
export function accel(v, w, air = PHYS, r = R) {
  const s = len(v);
  const a = V(-air.drag * s * v.x, -air.g - air.drag * s * v.y, -air.drag * s * v.z);
  const ws = len(w);
  if (s > 0.1 && ws > 0.1) {
    const c = cross(w, v), cl = len(c);
    if (cl > 1e-6) {
      const S = r * ws / s;
      const Cl = Math.min(0.6 * S, 0.27);
      const k = air.lift * Cl * s * s / (ws * s);     // keeps |a| proportional to sin(angle)
      a.x += c.x * k; a.y += c.y * k; a.z += c.z * k;
    }
  }
  return a;
}

// Impulse between the ball (a hollow sphere) and a surface moving at vs.
// n points from the surface to the ball. Returns the approach speed, or 0.
export function collide(b, n, vs, e, mu, r = R) {
  const rc = mul(n, -r);
  const u = add(sub(b.v, vs), cross(b.w, rc));
  const un = dot(u, n);
  if (un >= 0) return 0;
  const jn = -(1 + e) * un;
  const ut = mad(u, n, -un), utl = len(ut);
  b.v = mad(b.v, n, jn);
  if (utl > 1e-6) {
    // Friction either slips (Coulomb limit) or grips until the contact rolls.
    const j = mul(ut, -Math.min(mu * jn, 0.4 * utl) / utl);
    b.v = add(b.v, j);
    b.w = mad(b.w, cross(rc, j), 1.5 / (r * r));
  }
  return -un;
}

// pose: { p, n, u, w, v } = centre, face normal, handle axis, cross axis, velocity
// at contact. off = contact point on the face {a: along u, c: along w}.
export function hitPaddle(b, pose, off, side, edge = 0) {
  const q = Math.hypot(off.a / PADDLE.halfLen, off.c / PADDLE.halfWid);
  const fn = mul(pose.n, side);
  const approach = Math.max(0, dot(sub(pose.v, b.v), fn));
  // Off-centre contact twists the paddle in the hand and wastes energy.
  const offV = add(mul(pose.u, off.a), mul(pose.w, off.c));
  let n = norm(mad(fn, offV, Math.min(0.06 * approach, 1.2)));
  if (edge) n = norm(mad(n, norm(offV), 0.5));
  const e = (edge ? 0.2 : 0.42) * (1 - 0.35 * Math.min(1, q * q)) * (1 - 0.006 * Math.min(approach, 25));
  const impact = collide(b, n, pose.v, e, 0.42);
  return { impact, q };
}

const local = (pose, p) => {
  const d = sub(p, pose.p);
  return { a: dot(d, pose.u), c: dot(d, pose.w), h: dot(d, pose.n) };
};
const mixL = (A, B, t) => ({ a: A.a + (B.a - A.a) * t, c: A.c + (B.c - A.c) * t, h: A.h + (B.h - A.h) * t });

// Swept test in the paddle's moving frame, so neither a fast ball nor a fast
// swing can skip past the other between two steps.
// pd: {prev, cur} poses at the ends of the step; p0->p1 covers times t0..1.
export function sweepPaddle(pd, p0, p1, t0) {
  const A = local(pd.prev, p0), B = local(pd.cur, p1);
  // p0 belongs to time t0: express it against the pose interpolated to t0.
  if (t0 > 0) {
    const m = local(pd.cur, p0);
    A.a += (m.a - A.a) * t0; A.c += (m.c - A.c) * t0; A.h += (m.h - A.h) * t0;
  }
  const HL = PADDLE.halfLen + R * 0.7, HW = PADDLE.halfWid + R * 0.7;
  let tin = 0, tout = 1, axis = 'in';
  for (const [k, lim] of [['h', REACH], ['a', HL], ['c', HW]]) {
    const s = A[k], d = B[k] - A[k];
    if (Math.abs(d) < 1e-9) { if (Math.abs(s) > lim) return null; continue; }
    let t1 = (-lim - s) / d, t2 = (lim - s) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    if (t1 > tin) { tin = t1; axis = k; }
    tout = Math.min(tout, t2);
    if (tin > tout) return null;
  }
  const L = mixL(A, B, tin);
  // Rounded corners
  const cr = 0.06, ca = Math.abs(L.a) - (HL - cr), cc = Math.abs(L.c) - (HW - cr);
  if (ca > 0 && cc > 0 && Math.hypot(ca, cc) > cr) return null;
  const side = (Math.abs(L.h) > 1e-6 ? L.h : A.h) >= 0 ? 1 : -1;
  const edge = axis === 'a' || axis === 'c' ||
    Math.abs(L.a) > PADDLE.halfLen + 0.006 || Math.abs(L.c) > PADDLE.halfWid + 0.006;
  return { t: tin, off: { a: L.a, c: L.c }, side, edge: edge ? 1 : 0, h: L.h };
}

function circleHit(ax, ay, bx, by, cx, cy, rad) {
  const dx = bx - ax, dy = by - ay, fx = ax - cx, fy = ay - cy;
  const A = dx * dx + dy * dy, B = fx * dx + fy * dy, C = fx * fx + fy * fy - rad * rad;
  if (A < 1e-14 || B >= 0) return -1;
  if (C <= 0) return 0;
  const D = B * B - A * C;
  if (D < 0) return -1;
  const t = (-B - Math.sqrt(D)) / A;
  return t >= 0 && t <= 1 ? t : -1;
}

const ZERO = V();
// Advances the ball one fixed step. paddles: [{prev, cur, who}]. emit(type, data).
export function stepBall(b, dt, paddles, emit) {
  const a = accel(b.v, b.w);
  let from = copy(b.p);
  let to = V(from.x + b.v.x * dt + a.x * dt * dt / 2, from.y + b.v.y * dt + a.y * dt * dt / 2, from.z + b.v.z * dt + a.z * dt * dt / 2);
  b.v = mad(b.v, a, dt);
  b.w = mul(b.w, 1 - PHYS.spinDecay * dt);
  let done = 0;                                  // fraction of the step used up
  const used = new Set();
  for (let i = 0; i < 6; i++) {
    let best = null;
    const see = (t, type, data) => { if (t >= 0 && t <= 1 && (!best || t < best.t)) best = { t, type, data }; };

    if (to.y < R && to.y < from.y) see(from.y <= R ? 0 : (from.y - R) / (from.y - to.y), 'ground');

    if (Math.abs(from.z) < 0.6 || from.z * to.z <= 0) {
      if (Math.abs(from.x) < NET.postX) {
        const top = netHeight(from.x) - NET.cordR;
        see(circleHit(from.z, from.y, to.z, to.y, 0, top, R + NET.cordR), 'cord', top);
        const s = from.z >= 0 ? 1 : -1;
        if (to.z * s < R && to.z * s < from.z * s) {
          const t = Math.abs(from.z) <= R ? 0 : (from.z * s - R) / (from.z * s - to.z * s);
          if (from.y + (to.y - from.y) * t < top) see(t, 'net', s);
        }
      }
      for (const px of [-NET.postX, NET.postX]) {
        const t = circleHit(from.x, from.z, to.x, to.z, px, 0, R + NET.postR);
        if (t >= 0 && from.y + (to.y - from.y) * t < NET.sideH + 0.02) see(t, 'post', px);
      }
    }
    for (const pd of paddles) {
      if (used.has(pd)) continue;
      const h = sweepPaddle(pd, from, to, done);
      if (h) see(h.t, 'paddle', { pd, h });
    }
    if (!best) break;

    const at = V(from.x + (to.x - from.x) * best.t, from.y + (to.y - from.y) * best.t, from.z + (to.z - from.z) * best.t);
    done += (1 - done) * best.t;
    if (best.type === 'ground') {
      at.y = R;
      const sp = -b.v.y;
      collide(b, V(0, 1, 0), ZERO, sp < 0.35 ? 0 : clamp(0.75 - 0.014 * sp, 0.5, 0.75), 0.45);
      if (sp > 0.35) emit('bounce', { p: copy(at), speed: sp });
      else { b.v.x *= 0.996; b.v.z *= 0.996; }
    } else if (best.type === 'cord') {
      const n = norm(V(0, at.y - best.data, at.z));
      const s = collide(b, n, ZERO, 0.35, 0.2);
      if (s > 0.2) emit('cord', { p: copy(at), speed: s });
    } else if (best.type === 'net') {
      at.z = best.data * R;
      const s = collide(b, V(0, 0, best.data), ZERO, 0.08, 0.3);
      b.v.x *= 0.5; b.v.y *= 0.6;
      if (s > 0.2) emit('net', { p: copy(at), speed: s });
    } else if (best.type === 'post') {
      const s = collide(b, norm(V(at.x - best.data, 0, at.z)), ZERO, 0.5, 0.3);
      emit('net', { p: copy(at), speed: s });
    } else {
      const { pd, h } = best.data;
      used.add(pd);
      const hit = hitPaddle(b, pd.cur, h.off, h.side, h.edge);
      if (hit.impact > 0) {
        // Keep the ball outside the face for the rest of the step.
        const push = REACH + 0.002 - Math.abs(h.h);
        if (push > 0) set(at, mad(at, pd.cur.n, h.side * push));
        emit('hit', { p: copy(at), speed: hit.impact, q: hit.q, edge: h.edge, who: pd.who, out: copy(b.v) });
      }
    }
    from = at;
    to = mad(from, b.v, dt * (1 - done));
    if (done >= 1) break;
  }
  b.p = to;
  if (b.p.y < R) b.p.y = R;
}

// Free flight until the ball reaches the ground. Also reports net clearance.
export function flight(p0, v0, w0, dt = 1 / 120, maxT = 4) {
  let p = copy(p0), v = copy(v0), w = copy(w0), t = 0, clear = Infinity;
  while (t < maxT) {
    const a = accel(v, w);
    const q = V(p.x + v.x * dt + a.x * dt * dt / 2, p.y + v.y * dt + a.y * dt * dt / 2, p.z + v.z * dt + a.z * dt * dt / 2);
    v = mad(v, a, dt);
    if (p.z * q.z <= 0 && p.z !== q.z) {
      const f = p.z / (p.z - q.z);
      clear = p.y + (q.y - p.y) * f - R - netHeight(p.x + (q.x - p.x) * f);
    }
    if (q.y <= R && v.y < 0) {
      const f = clamp((p.y - R) / (p.y - q.y || 1), 0, 1);
      return { p: V(p.x + (q.x - p.x) * f, R, p.z + (q.z - p.z) * f), t: t + dt * f, clear };
    }
    p = q; t += dt;
  }
  return { p, t, clear };
}

// Launch velocity that lands on (tx, tz) after about T seconds, drag included.
export function solveShot(p0, tx, tz, T, w = V()) {
  const v = V((tx - p0.x) / T, PHYS.g * T / 2 - (p0.y - R) / T, (tz - p0.z) / T);
  let f;
  for (let i = 0; i < 12; i++) {
    f = flight(p0, v, w);
    v.x += (tx - f.p.x) / T * 0.9;
    v.z += (tz - f.p.z) / T * 0.9;
    v.y += (T - f.t) * PHYS.g * 0.5;
  }
  return { v, clear: f.clear };
}

// Lowest flight time (within range) that clears the net by the wanted margin.
export function solveShotOver(p0, tx, tz, margin, Tmin = 0.6, w = V()) {
  let s;
  for (let T = Tmin; T < 2.2; T += 0.06) {
    s = solveShot(p0, tx, tz, T, w);
    if (s.clear >= margin) break;
  }
  return s;
}

// Paddle normal and velocity that turn the incoming ball into velocity `want`.
export function solvePaddle(ball, want) {
  let d = copy(want), n, v;
  for (let i = 0; i < 14; i++) {
    const dv = sub(d, ball.v);
    n = norm(dv);
    v = mul(n, Math.max(0.2, len(dv) / 1.38 + dot(ball.v, n)));
    const t = { p: copy(ball.p), v: copy(ball.v), w: copy(ball.w) };
    hitPaddle(t, { p: ball.p, n, u: V(0, 1, 0), w: V(1, 0, 0), v }, { a: 0, c: 0 }, 1);
    d = add(d, sub(want, t.v));
  }
  return { n, v };
}
export { REACH };
