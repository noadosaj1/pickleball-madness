// Turns the mouse position into a moving paddle. swing.js reads the swipe and
// makes the shot; game.js adds a little help towards an incoming ball (ox, oy).
import { V, clamp, lerp, add, cross, mad, mul, norm, dot, smooth } from './vec.js';

export const EYE = { y: 1.62, back: 0.35, pitch: -13 * Math.PI / 180 };
export const PLANE = 1.0;                 // paddle plane, metres in front of the player
const DEPTH = PLANE + EYE.back;
const REACH_X = 1.4, MIN_Y = 0.07, MAX_Y = 2.25;

// Vertical field of view, widened on narrow screens so both sides stay visible.
export function fovFor(aspect) {
  const v = 72 * Math.PI / 180;
  return aspect >= 1.25 ? v : Math.min(1.75, 2 * Math.atan(Math.tan(v / 2) * 1.25 / aspect));
}

// Cursor (-1..1, y up) to a point on the paddle plane, relative to the player's feet.
export function mouseToPlane(mx, my, view) {
  const th = Math.tan(fovFor(view.aspect) / 2);
  const dx = mx * th * view.aspect * view.sens, dy = my * th * view.sens;
  const c = Math.cos(EYE.pitch), s = Math.sin(EYE.pitch);
  const fwd = Math.max(0.15, c - dy * s), up = dy * c + s;
  return { x: clamp(dx * DEPTH / fwd, -REACH_X, REACH_X), y: clamp(EYE.y + up * DEPTH / fwd, MIN_Y, MAX_Y) };
}
export function planeToMouse(x, y, view) {
  const th = Math.tan(fovFor(view.aspect) / 2);
  const a = (y - EYE.y) / DEPTH, c = Math.cos(EYE.pitch), s = Math.sin(EYE.pitch);
  const dy = (a * c - s) / (c + a * s), fwd = c - dy * s;
  return { mx: x * fwd / DEPTH / (th * view.aspect * view.sens), my: dy / (th * view.sens) };
}

export function makePose(p, n, roll, v, facing = -1) {
  const up = norm(mad(V(0, 1, 0), n, -n.y));
  const right = cross(n, up);
  const u = add(mul(up, Math.cos(roll)), mul(right, Math.sin(roll)));
  return { p, n, u, w: cross(n, u), v, facing };
}

const FWD_GAIN = 2.0, FWD_MAX = 17;      // sideways/upward swing speed drives the paddle forward
const PITCH = 12 * Math.PI / 180, YAW = 20 * Math.PI / 180, V0 = 1.4;

export class PlayerPaddle {
  constructor() {
    this.x = 0.3; this.y = 0.9; this.vx = 0; this.vy = 0;
    this.tx = 0.3; this.ty = 0.9;
    this.depth = 0; this.pitch = 0; this.yaw = 0; this.speed = 0;
    this.ox = this.oy = this.oz = this.ax = this.ay = this.az = 0;             // help from the game towards an incoming ball
    this.hand = 1;
    this.holdDepth = false;               // no forward reach while waiting to serve
    this.pose = this.build(V(0, 0, 8), V());
    this.prev = this.pose;
  }
  jump(x, y) { this.x = this.tx = x; this.y = this.ty = y; this.vx = this.vy = 0; this.jumped = true; }

  step(dt, target, body, bodyV) {
    // Critically damped follow: smooths 60 Hz mouse events into a clean velocity.
    const W = 85;
    this.vx += (W * W * (target.x - this.x) - 2 * W * this.vx) * dt;
    this.vy += (W * W * (target.y - this.y) - 2 * W * this.vy) * dt;
    this.x += this.vx * dt; this.y += this.vy * dt;
    const s = this.speed = Math.hypot(this.vx, this.vy);

    // Pulling the paddle down while it is already low is a backswing, not a drive.
    const down = this.vy < 0 ? -this.vy / (s + 1e-6) : 0;
    const drive = 1 - down * (1 - smooth(0.85, 1.5, this.y));
    this.fwd = FWD_MAX * (1 - Math.exp(-FWD_GAIN * s / FWD_MAX)) * drive;
    this.depth += (this.fwd - this.depth / 0.22) * dt;
    this.depth = this.holdDepth ? 0 : clamp(this.depth, 0, 0.25);

    // The wrist opens the face for low balls and closes it overhead.
    const y = this.y;
    const rest = (y < 0.9 ? lerp(23, 13, clamp((y - 0.2) / 0.7, 0, 1)) : lerp(13, -7, clamp((y - 0.9) / 1.1, 0, 1))) * Math.PI / 180;
    const pT = rest + PITCH * this.vy / (s + V0), yT = YAW * this.vx / (s + V0);
    const k = 1 - Math.exp(-dt / (s > 0.8 ? 0.03 : 0.12));
    this.pitch += (pT - this.pitch) * k;
    this.yaw += (yT - this.yaw) * k;

    this.prev = this.pose;
    this.pose = this.build(body, bodyV);
    if (this.jumped) { this.prev = this.pose; this.jumped = false; }   // a jump is not a swing
  }

  // Move the help offset like a hand: a damped spring with limited speed and push.
  ease(dt, x, y, z, w, top, acc) {
    const dx = x - this.ox, dy = y - this.oy, dz = z - this.oz, d = Math.hypot(dx, dy, dz) || 1, k = Math.min(1, 2 * top / w / d) * w * w;
    let fx = dx * k - 2 * w * this.ax, fy = dy * k - 2 * w * this.ay, fz = dz * k - 2 * w * this.az;
    const f = Math.hypot(fx, fy, fz), c = f > acc ? acc / f : 1;
    this.ax += fx * c * dt; this.ay += fy * c * dt; this.az += fz * c * dt;
    this.ox += this.ax * dt; this.oy += this.ay * dt; this.oz += this.az * dt;
  }

  build(body, bodyV) {
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const n = V(Math.sin(this.yaw) * cp, sp, -Math.cos(this.yaw) * cp);
    // Handle points back to the hand; the tip swings outward on either side.
    const px = this.x + this.ox, py = this.y + this.oy;
    const dx = px - 0.12 * this.hand;
    const roll = Math.atan(dx / 0.4) * (1 + 0.45 * smooth(0.9, 0.3, py) + 0.25 * smooth(0.9, 0.2, py));
    const p = V(body.x + px, py, Math.max(0.08, body.z - PLANE - this.depth + this.oz));
    const v = V(bodyV.x + this.vx, this.vy, bodyV.z - (this.fwd || 0));
    return Object.assign(makePose(p, n, roll, v), { roll });
  }
}
