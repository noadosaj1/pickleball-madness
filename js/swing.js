// Reads the player's mouse swipe as a swing and turns it into a shot.
//
// The swipe decides the shot: its direction aims, its speed sets power and depth,
// its slope sets height and spin. Timing and racket placement shift the result.
// The launch is then solved with the same gravity, drag and spin as every other
// ball, so the flight is real; there is just no guesswork about racket angle.
import { COURT } from './constants.js';
import { V, clamp, copy, lerp, smooth } from './vec.js';
import { solvePaddle, solveShotOver } from './physics.js';

export const SWING = { start: 1.2, stop: 0.7, look: 0.08 };

export class SwingReader {
  constructor() { this.hist = []; this.cur = null; this.active = false; this.rising = false; this.prev = 0; }

  // x, y: mouse position on the racket plane. eta: seconds until the ball arrives.
  update(clock, x, y, vx, vy, eta) {
    const s = Math.hypot(vx, vy), H = this.hist;
    H.push({ t: clock, x, y });
    while (H.length > 2 && clock - H[0].t > SWING.look) H.shift();
    this.rising = s > this.prev * 1.002; this.prev = s;
    const c = this.cur;
    // Turning back starts a new swing, so a backswing never counts as the hit.
    const turned = this.active && c.dir && (vx * c.dir.x + vy * c.dir.y) < -0.2 * s && s > 0.6;
    if ((!this.active && s > SWING.start) || turned) {
      this.active = true;
      this.cur = { t0: clock, x0: x, y0: y, peak: 0, peakT: clock, dir: null, eta, used: false };
      this.hist = [{ t: clock, x, y }];
    } else if (this.active && s < SWING.stop) this.active = false;
    if (!this.active) return;
    const k = this.cur, o = this.hist[0], dx = x - o.x, dy = y - o.y, d = Math.hypot(dx, dy);
    if (s >= k.peak && d > 0.015) {
      // Averaged over the last moments: one jittery mouse event cannot turn the shot.
      k.peak = s; k.peakT = clock; k.eta = eta;
      k.dir = { x: dx / d, y: dy / d };
    }
    k.len = Math.hypot(x - k.x0, y - k.y0);
  }
}

function curve(points, x) {
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i], [x0, y0] = points[i - 1];
    if (x <= x1) return lerp(y0, y1, (x - x0) / (x1 - x0));
  }
  return points[points.length - 1][1];
}
// Swing speed (m/s on the racket plane) to landing distance past the net.
const DEPTH = [[1.2, 1.3], [2, 2.6], [3, 4.2], [5, 5.3], [9, 6.1], [13, 6.6], [17, 7.4]];
const SERVE_DEPTH = [[1, 1.9], [1.6, 3.2], [3, 4.5], [6, 5.4], [11, 6.2], [17, 7.2]];

// How far a swipe points sideways, -1 to 1, with a calm middle for straight shots.
export const sideways = dir => Math.sign(dir.x) * smooth(0.17, 0.97, Math.abs(dir.x));

// p: ball, swing: from the reader, wide: metres between racket and ball,
// side: which side of the body the ball is on, sx: set when serving.
export function planShot({ p, swing, wide = 0, side = 1, serveSide = 0 }) {
  const { dir, peak: s } = swing, t = sideways(dir);
  const poor = smooth(0.35, 1.25, wide);                       // stretched or badly placed
  // Early swings pull the ball across the body, late ones push it wide.
  const e = swing.eta - 0.05, off = Math.sign(e) * Math.max(0, Math.abs(e) - 0.05);
  const pull = serveSide ? 0 : clamp(-side * off * 3.6, -0.75, 0.75);
  let tx, tz, vh = 6.6 + 0.8 * Math.min(s, 13), margin, w;
  if (serveSide) {
    tx = -serveSide * COURT.halfW / 2 + t * 1.75;
    tz = curve(SERVE_DEPTH, s) + wide * 0.4;
    margin = 0.3 + 0.3 * smooth(0.7, 1, dir.y); vh *= 0.92;
  } else {
    tx = t === 0 ? p.x * 0.45 : lerp(p.x * 0.45, Math.sign(t) * 2.55, Math.abs(t));
    tx = clamp(tx + pull, -2.8 - 0.5 * poor, 2.8 + 0.5 * poor);
    tz = curve(DEPTH, s) * (1 - 0.3 * poor);
    margin = 0.2 + 0.75 * smooth(0.45, 1, dir.y) * (1 - 0.6 * smooth(4, 10, s)) - 0.42 * poor;
    if (dir.y < -0.2) margin = Math.min(margin, 0.14);
    if (p.y > 1.25 && dir.y < 0.1) { vh *= 1.3; margin = Math.min(margin, 0.12); }        // overhead
    vh *= 1 - 0.25 * poor;
  }
  const spin = dir.y >= 0 ? 18 + 5 * Math.min(s, 13) * dir.y : -(18 + 4 * Math.min(s, 13) * -dir.y);
  const ux = tx - p.x, uz = -tz - p.z, dist = Math.hypot(ux, uz);
  w = V(uz / dist * spin, -t * 14, -ux / dist * spin);
  return { ...solveShotOver(p, tx, -tz, margin, Math.max(0.28, dist / vh), w), w, tx, tz };
}

// The face angle that would really send the ball that way, for drawing the racket.
export const faceFor = (ball, v) => solvePaddle({ p: copy(ball.p), v: copy(ball.v), w: V() }, v).n;
