import { BALL, PHYS } from './constants.js';
import { clamp, copy, lerp, lerpV, smooth } from './vec.js';

// Slow-motion replay of a winning shot. No browser code: Recorder remembers the last
// shot while the match runs, Replay plays it back, shotCam says where to watch from.
const LEAD = 0.55, TAIL = 0.25;      // seconds shown before the hit and after the second bounce
const SLOW = 0.26, FAST = 0.7;        // playback speed around the hit and in flight
const LONGEST = 4.8;                 // a replay never takes longer than this

export class Recorder {
  constructor() { this.clear(); }
  clear() { this.frames = []; this.events = []; this.hit = this.end = -1; this.by = null; this.won = false; }
  // Everything the game reports passes through here, before the step that caused it is added.
  event(type, d) {
    if (type === 'setup') { this.clear(); return; }
    if (this.end < 0) {
      if (type === 'hit' && !d.again) {                       // only the last shot matters
        this.frames = this.frames.slice(-Math.round(LEAD / PHYS.dt)); this.events = [];
        this.hit = this.frames.length; this.by = d.who;
      } else if (type === 'result') { this.won = d.code === 'double-bounce' && this.hit >= 0; if (!this.won) { this.end = -2; return; } }
    }
    if (['hit', 'bounce', 'net', 'cord'].includes(type)) this.events.push({ at: this.frames.length, type, d });
    // It ends with the second bounce. Over a line the news of that can come a little before or after it.
    if (this.won && this.end < 0) { const b = this.events.filter(e => e.type === 'bounce')[1]; if (b) this.end = b.at; }
  }
  step(g) {
    if (this.end === -2 || (this.end >= 0 && this.frames.length > this.end + TAIL / PHYS.dt)) return;
    if (this.frames.length > 4000) this.frames.splice(0, 2000);         // a player who waits with the serve
    const body = o => ({ x: o.x, z: o.z, vx: o.vx, vz: o.vz });
    this.frames.push({ ball: { p: copy(g.ball.p), w: copy(g.ball.w) }, player: { ...body(g.player), pose: g.paddle.pose }, ai: { ...body(g.ai), pose: g.ai.pose } });
  }
  // The point is over and was won by a shot that the other side did not reach.
  get ready() { return this.end >= 0; }
}

const mixPose = (a, b, t) => ({ p: lerpV(a.p, b.p, t), n: lerpV(a.n, b.n, t), u: lerpV(a.u, b.u, t), w: lerpV(a.w, b.w, t), v: a.v, roll: a.roll });
const mixBody = (a, b, t) => ({ x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), vx: a.vx, vz: a.vz, pose: mixPose(a.pose, b.pose, t) });

// A friend's hit moves the ball to where it was on their screen. Here it drifts there on the way to the hit instead.
function mend(frames, hit) {
  const a = frames[hit - 1], b = frames[hit]; if (!a || !b) return frames;
  const x = b.ball.p.x - a.ball.p.x, y = b.ball.p.y - a.ball.p.y, z = b.ball.p.z - a.ball.p.z; if (Math.hypot(x, y, z) < 0.1) return frames;
  return frames.map((f, i) => { if (i >= hit) return f; const k = smooth(0, hit, i + 1), p = f.ball.p; return { ...f, ball: { ...f.ball, p: { x: p.x + x * k, y: Math.max(BALL.r, p.y + y * k), z: p.z + z * k } } }; });
}

export class Replay {
  constructor(rec) {
    this.frames = mend(rec.frames.slice(0, Math.round(rec.end + TAIL / PHYS.dt) + 2), rec.hit); this.events = rec.events; this.by = rec.by;
    this.hit = rec.hit * PHYS.dt; this.end = rec.end * PHYS.dt; this.stop = (this.frames.length - 1) * PHYS.dt;
    this.t = 0; this.next = 0; this.k = 1;
    let secs = 0; for (let t = 0; t < this.stop; t += PHYS.dt) secs += PHYS.dt / this.speed(t);
    this.k = Math.max(1, secs / LONGEST); this.secs = secs / this.k;
  }
  speed(t) { return this.k * lerp(SLOW, FAST, smooth(0.12, 0.4, Math.abs(t - this.hit))); }
  get done() { return this.t >= this.stop; }
  // Moves on by dt seconds of real time and returns what happened on the way.
  advance(dt) {
    this.t = Math.min(this.stop, this.t + dt * this.speed(this.t));
    const from = this.next, n = this.t / PHYS.dt;
    while (this.next < this.events.length && this.events[this.next].at <= n) this.next++;
    return this.events.slice(from, this.next);
  }
  at(t) {
    const f = clamp(t, 0, this.stop) / PHYS.dt, i = Math.floor(f), a = this.frames[i], b = this.frames[Math.min(i + 1, this.frames.length - 1)], k = f - i;
    return { ball: { p: lerpV(a.ball.p, b.ball.p, k), w: a.ball.w }, player: mixBody(a.player, b.player, k), ai: mixBody(a.ai, b.ai, k) };
  }
}

// From beside and a little behind the winner, on the side of the paddle so that the body never
// hides the hit, moving up with the ball.
export function shotCam(r, t, still) {
  const s = r.by === 'player' ? 1 : -1, h = r.at(r.hit)[r.by], side = h.pose.p.x >= h.x ? 1 : -1;
  const go = still ? 0 : smooth(r.hit, r.end, t) * 4;
  const eye = { x: clamp(h.x + side * 3.6, -5.6, 5.6), y: 1.9, z: s * (clamp(s * h.z, 3, 7.4) + 1.3 - go) };
  let x = 0, y = 0, z = 0; const N = 9;                       // the ball, smoothed over half a second
  for (let i = 0; i < N; i++) { const p = r.at(t + (i / (N - 1) - 0.4) * 0.5).ball.p; x += p.x / N; y += p.y / N; z += p.z / N; }
  const now = r.at(t)[r.by], k = 0.35 + 0.65 * smooth(r.hit - 0.05, r.hit + 0.4, t);
  return { eye, look: lerpV({ x: now.x, y: 1.05, z: now.z - s * 0.8 }, { x, y: clamp(y, 0.4, 2.6), z }, k) };
}
