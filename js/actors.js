// Paddle, hand, ball, opponent and ball machine meshes.
import * as THREE from '../lib/three.module.js';
import { BALL, PADDLE, COURT } from './constants.js';
import { clamp, lerp, lerpV, norm, smooth } from './vec.js';
import { makePose } from './paddle.js';
import { canvasTex } from './world.js';
import { drawFace, drawShirt } from './paint.js';
import { DEFAULT, lookOf } from './wardrobe.js';

const V3 = THREE.Vector3;
const std = (color, roughness = 0.7, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
const shade = (o, cast = true, recv = false) => { o.traverse(m => { if (m.isMesh) { m.castShadow = cast; m.receiveShadow = recv; } }); return o; };

function roundRect(hw, hl, r, taper) {
  const s = new THREE.Shape();
  s.moveTo(-hw + r, hl); s.lineTo(hw - r, hl); s.quadraticCurveTo(hw, hl, hw, hl - r);
  s.lineTo(hw, -hl + r * 1.2); s.quadraticCurveTo(hw, -hl + 0.012, taper, -hl);
  s.lineTo(-taper, -hl); s.quadraticCurveTo(-hw, -hl + 0.012, -hw, -hl + r * 1.2);
  s.lineTo(-hw, hl - r); s.quadraticCurveTo(-hw, hl, -hw + r, hl);
  return s;
}

// Local frame: x across the face, y along the handle towards the tip, z = face normal.
export function buildPaddle(accent = '#d8ef3b', base = '#16191d', art = 'bands') {
  const g = new THREE.Group(), hl = PADDLE.halfLen, hw = PADDLE.halfWid, t = PADDLE.thick;
  const face = canvasTex(256, 330, (c, w, h) => drawFace(c, w, h, accent, base, art));
  const core = new THREE.ExtrudeGeometry(roundRect(hw - 0.004, hl - 0.004, 0.045, 0.03), { depth: t - 0.001, bevelEnabled: false, curveSegments: 8 });
  core.translate(0, 0, -(t - 0.001) / 2);
  const uv = core.attributes.uv, ps = core.attributes.position, nm = core.attributes.normal;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + (nm.getZ(i) < 0 ? -1 : 1) * ps.getX(i) / hw / 2, ps.getY(i) / hl / 2 + 0.5);
  const faceMat = std(0xffffff, 0.55, { map: face, transparent: true });
  g.add(new THREE.Mesh(core, faceMat));
  // Edge guard
  const pts = roundRect(hw, hl, 0.047, 0.03).getPoints(8).map(p => new V3(p.x, p.y, 0));
  pts.pop();
  const guard = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'centripetal'), 72, t * 0.5, 6, true), std(new THREE.Color(accent).multiplyScalar(0.85), 0.5, { transparent: true }));
  g.add(guard);
  const wrap = canvasTex(32, 128, (c, w, h) => { c.fillStyle = '#24272b'; c.fillRect(0, 0, w, h); c.strokeStyle = '#0e1012'; c.lineWidth = 3; for (let y = -32; y < h; y += 16) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y + 16); c.stroke(); } });
  const hlen = PADDLE.handle;
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.0165, 0.0175, hlen + 0.02, 12), std(0xffffff, 0.9, { map: wrap })); handle.scale.z = 0.86; handle.position.y = -hl - hlen / 2 + 0.01; g.add(handle);
  const butt = new THREE.Mesh(new THREE.CylinderGeometry(0.0205, 0.0205, 0.012, 14), std(accent, 0.5)); butt.position.y = -hl - hlen; g.add(butt);
  shade(g);
  g.userData.fade = [faceMat, guard.material];
  return g;
}

function scrap(o) { o.traverse(m => { if (m.geometry) m.geometry.dispose(); if (m.material) { if (m.material.map) m.material.map.dispose(); m.material.dispose(); } }); }

const _x = new V3(), _y = new V3(), _z = new V3();
export function applyPose(obj, pose) {
  _x.set(-pose.w.x, -pose.w.y, -pose.w.z); _y.set(pose.u.x, pose.u.y, pose.u.z); _z.set(pose.n.x, pose.n.y, pose.n.z);
  obj.matrixAutoUpdate = false;
  obj.matrix.makeBasis(_x, _y, _z).setPosition(pose.p.x, pose.p.y, pose.p.z);
  obj.matrixWorldNeedsUpdate = true;
}

// Limb: unit-length lathe along +y, stretched between two joints.
function limb(profile, mat, seg = 14) {
  const g = new THREE.LatheGeometry(profile.map(([y, r]) => new THREE.Vector2(r, y)), seg);
  const m = new THREE.Mesh(g, mat); m.castShadow = true; return m;
}
const UP = new V3(0, 1, 0), _d = new V3();
function span(m, a, b) {
  _d.copy(b).sub(a); const l = _d.length() || 1e-4;
  m.position.copy(a); m.quaternion.setFromUnitVectors(UP, _d.multiplyScalar(1 / l)); m.scale.set(1, l, 1);
}
// Two-bone IK: writes the middle joint, bending towards `pole`.
const _a = new V3(), _b = new V3();
function bend(root, end, l1, l2, pole, out) {
  _a.copy(end).sub(root); let d = _a.length(); _a.multiplyScalar(1 / (d || 1));
  const dd = clamp(d, Math.abs(l1 - l2) + 0.01, l1 + l2 - 0.002);
  const c = (l1 * l1 + dd * dd - l2 * l2) / (2 * dd), h = Math.sqrt(Math.max(0, l1 * l1 - c * c));
  _b.copy(pole).addScaledVector(_a, -pole.dot(_a)).normalize();
  return out.copy(root).addScaledVector(_a, c * Math.max(1, d / dd)).addScaledVector(_b, h);
}

const SKIN = 0xc68d6a;
function buildFist(mat) {
  // Wraps the handle; origin at the handle centre, handle along y.
  const g = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 14), mat); palm.scale.set(0.024, 0.046, 0.036); palm.position.set(0.019, 0, 0.004); g.add(palm);
  for (let i = 0; i < 4; i++) {
    const y = 0.034 - i * 0.0215, c = new THREE.CatmullRomCurve3([new V3(0.026, y, -0.02), new V3(0.004, y - 0.002, -0.03), new V3(-0.021, y - 0.004, -0.016), new V3(-0.023, y - 0.004, 0.008), new V3(-0.008, y - 0.004, 0.024)]);
    const r = 0.0105 - i * 0.0006, f = new THREE.Mesh(new THREE.TubeGeometry(c, 14, r, 8), mat); g.add(f);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), mat); tip.position.set(-0.008, y - 0.004, 0.024); g.add(tip);
  }
  const th = new THREE.CatmullRomCurve3([new V3(0.03, -0.012, 0.022), new V3(0.018, 0.018, 0.034), new V3(-0.004, 0.04, 0.03), new V3(-0.018, 0.047, 0.02)]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(th, 12, 0.0115, 8), mat));
  const tt = new THREE.Mesh(new THREE.SphereGeometry(0.0115, 8, 6), mat); tt.position.set(-0.018, 0.047, 0.02); g.add(tt);
  return g;
}

// The player's own paddle and the hand that holds it, ending in a short wristband.
const WRIST_BEND = Math.cos(48 * Math.PI / 180);
export class PlayerView {
  constructor(scene) {
    this.paddle = buildPaddle(); scene.add(this.paddle);
    const skin = std(SKIN, 0.62), band = std(0xf2f2ee, 0.95);
    this.fist = buildFist(skin); this.fist.position.y = -PADDLE.halfLen - PADDLE.handle * 0.55; this.paddle.add(this.fist);
    // Heel of the hand, wrist and band share one direction, starting inside the palm.
    this.wrist = new THREE.Group(); this.paddle.add(this.wrist);
    const part = pts => new THREE.LatheGeometry(pts.map(([y, r]) => new THREE.Vector2(r, y)), 24);
    const flat = m => { m.scale.set(1, 1, 0.84); this.wrist.add(m); };
    flat(new THREE.Mesh(part([[-0.012, 0], [-0.008, 0.018], [0.004, 0.028], [0.02, 0.0305], [0.036, 0.0275], [0.052, 0.0255], [0.075, 0.026]]), skin));
    flat(new THREE.Mesh(part([[0.054, 0.024], [0.055, 0.0295], [0.059, 0.0315], [0.078, 0.0325], [0.1, 0.0325], [0.106, 0.031], [0.11, 0.027], [0.112, 0.018], [0.1125, 0]]), band));
    shade(this.fist); shade(this.wrist);
    this.dir = new V3(0, -1, 0); this.aim = new V3(); this.axis = new V3(); this.turn = 0; this.twist = 0; this.face = null; this.fade = 1;
  }
  set visible(v) { this.paddle.visible = v; }
  // Another racket in the same hand.
  equip(design) {
    const old = this.paddle, home = old.parent; old.remove(this.fist, this.wrist);
    this.paddle = buildPaddle(...design); this.paddle.visible = old.visible; this.paddle.add(this.fist, this.wrist);
    home.add(this.paddle); home.remove(old); scrap(old);
  }
  update(real, body, hand, fade, dt) {
    // Around contact the wrist turns the face to the angle of the shot, then eases back.
    this.turn *= Math.exp(-dt * 7); this.twist += (this.turn - this.twist) * (1 - Math.exp(-dt * 32));
    const pose = this.face && this.twist > 0.01 ? makePose(real.p, norm(lerpV(real.n, this.face, this.twist)), real.roll, real.v) : real;
    applyPose(this.paddle, pose);
    this.fist.scale.set(hand * 1.12, 1.12, 1.12);
    // The wrist points back to the player's shoulder and trails a fast swing a little,
    // but never bends further from the handle than a real wrist does.
    const u = this.axis.set(-pose.u.x, -pose.u.y, -pose.u.z), a = this.aim;
    a.set(body.x + 0.3 * hand - pose.p.x, 1.05 - pose.p.y, body.z - pose.p.z).normalize();
    a.x -= clamp(pose.v.x, -8, 8) * 0.03; a.y -= clamp(pose.v.y, -8, 8) * 0.03; a.normalize();
    const c = a.dot(u);
    if (c < WRIST_BEND) {
      a.addScaledVector(u, -c);
      if (a.lengthSq() < 1e-4) a.set(0, 0, 1).addScaledVector(u, -u.z);
      a.normalize().multiplyScalar(Math.sqrt(1 - WRIST_BEND ** 2)).addScaledVector(u, WRIST_BEND);
    }
    // Into the paddle's own frame, eased so that the wrist never snaps.
    const { u: U, w: W, n: N } = pose;
    _d.set(-(a.x * W.x + a.y * W.y + a.z * W.z), a.x * U.x + a.y * U.y + a.z * U.z, a.x * N.x + a.y * N.y + a.z * N.z);
    this.dir.lerp(_d, 1 - Math.exp(-dt * 18)).normalize();
    this.wrist.position.set(0.013 * hand, this.fist.position.y - 0.022, -0.006);
    this.wrist.quaternion.setFromUnitVectors(UP, this.dir);
    this.fade += (fade - this.fade) * Math.min(1, dt * 14);
    for (const m of this.paddle.userData.fade) m.opacity = this.fade;
  }
}

export class BallView {
  constructor(scene) {
    this.scene = scene;
    const tex = canvasTex(512, 256, (c, w, h) => {
      c.fillStyle = '#dcf02c'; c.fillRect(0, 0, w, h);
      // 40 holes, evenly spread over the sphere
      for (let i = 0; i < 40; i++) {
        const y = 1 - (i + 0.5) / 20, lat = Math.asin(y), lon = (i * 2.39996) % (Math.PI * 2), r = 11;
        const px = lon / (Math.PI * 2) * w, py = (0.5 - lat / Math.PI) * h, rx = Math.min(r / Math.max(0.12, Math.cos(lat)), w);
        for (const o of [-w, 0, w]) { c.fillStyle = '#6d7a10'; c.beginPath(); c.ellipse(px + o, py, rx, r, 0, 0, 7); c.fill(); c.fillStyle = '#39420a'; c.beginPath(); c.ellipse(px + o, py + 2, rx * 0.8, r * 0.78, 0, 0, 7); c.fill(); }
      }
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(BALL.r, 24, 18), std(0xffffff, 0.5, { map: tex, emissive: 0x93a41a, emissiveIntensity: 0.28 }));
    scene.add(this.mesh);
    const soft = canvasTex(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.45, 'rgba(0,0,0,.75)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
    this.shadow.rotation.x = -Math.PI / 2; scene.add(this.shadow);
    this.marks = [];
    for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.CircleGeometry(0.045, 16), new THREE.MeshBasicMaterial({ color: 0xe8f7a0, transparent: true, opacity: 0, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = 0.007; scene.add(m); this.marks.push(m); }
    this.mi = 0;
    // Trail ribbon
    const N = this.N = 22; this.hist = [];
    const g = this.tg = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3).setUsage(THREE.DynamicDrawUsage));
    const col = new Float32Array(N * 8), idx = [];
    for (let i = 0; i < N; i++) { const a = (1 - i / (N - 1)) ** 1.6 * 0.55; for (let k = 0; k < 2; k++) col.set([0.9, 1, 0.45, a], (i * 2 + k) * 4); if (i < N - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.setIndex(idx);
    this.trail = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide })); this.trail.frustumCulled = false; scene.add(this.trail);
    this.q = new THREE.Quaternion(); this.ax = new V3();
  }
  clear() { this.hist.length = 0; }
  wipe() { for (const m of this.marks) m.material.opacity = 0; }
  mark(p) { const m = this.marks[this.mi++ % this.marks.length]; m.position.x = p.x; m.position.z = p.z; m.material.opacity = 0.75; }
  // record() is called on the fixed clock so the trail does not depend on frame rate.
  record(p) { this.hist.unshift({ x: p.x, y: p.y, z: p.z }); if (this.hist.length > this.N) this.hist.pop(); }
  update(ball, on, cam, dt) {
    this.mesh.visible = this.shadow.visible = on;
    for (const m of this.marks) m.material.opacity *= Math.exp(-dt * 0.9);
    if (!on) { this.trail.visible = false; return; }
    const p = ball.p; this.mesh.position.set(p.x, p.y, p.z);
    const w = Math.hypot(ball.w.x, ball.w.y, ball.w.z);
    if (w > 0.01) { this.ax.set(ball.w.x / w, ball.w.y / w, ball.w.z / w); this.q.setFromAxisAngle(this.ax, w * dt); this.mesh.quaternion.premultiply(this.q); }
    const s = 0.11 + p.y * 0.05; this.shadow.position.set(p.x, 0.009, p.z); this.shadow.scale.set(s, s, 1); this.shadow.material.opacity = clamp(0.8 - p.y * 0.13, 0.3, 0.8);
    const H = this.hist; this.trail.visible = H.length > 2; if (!this.trail.visible) return;
    const pos = this.tg.attributes.position, c = cam.position;
    for (let i = 0; i < this.N; i++) {
      const a = i ? H[Math.min(i, H.length - 1)] : p, b = H[Math.min(i + 1, H.length - 1)], a0 = i ? H[Math.min(i - 1, H.length - 1)] : a;
      _x.set(a0.x - b.x, a0.y - b.y, a0.z - b.z); _y.set(a.x - c.x, a.y - c.y, a.z - c.z); _z.crossVectors(_x, _y);
      const l = _z.length(), r = l > 1e-6 ? BALL.r * 0.85 * (1 - i / this.N) / l : 0;
      pos.setXYZ(i * 2, a.x + _z.x * r, a.y + _z.y * r, a.z + _z.z * r); pos.setXYZ(i * 2 + 1, a.x - _z.x * r, a.y - _z.y * r, a.z - _z.z * r);
    }
    pos.needsUpdate = true;
  }
}

export class Opponent {
  constructor(scene, look = {}) {
    const g = this.g = new THREE.Group(); scene.add(g);
    const skin = std(0xd2a07c, 0.62), shirt = std(0xffffff, 0.85), sleeve = std(0xffffff, 0.85), shorts = std(0x20262f, 0.88), sock = std(0xf1f1ed, 0.9), shoe = std(0xf4f4f0, 0.6), sole = std(0x2a7fd0, 0.6), hair = std(0x3a261a, 0.9), cap = std(0xf3f3ee, 0.8);
    this.mats = { skin, shirt, sleeve, shorts, hair, cap }; this.wear = {}; this.brows = [];
    const M = (geo, mat, parent, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; parent.add(m); return m; };
    const S = new THREE.SphereGeometry(1, 22, 16), lathe = pts => new THREE.LatheGeometry(pts.map(([y, r]) => new THREE.Vector2(r, y)), 22);
    // Torso: origin at the pelvis, facing +z
    const torso = this.torso = new THREE.Group(); g.add(torso);
    // Cloth runs by height, so that a pattern goes straight around the body.
    const cloth = (m, y0, k) => { const u = m.geometry.attributes.uv, p = m.geometry.attributes.position; for (let i = 0; i < u.count; i++) u.setY(i, clamp(y0 + p.getY(i) * k, 0.002, 0.998)); return m; };
    cloth(M(lathe([[-0.02, 0.0], [-0.02, 0.178], [0.08, 0.166], [0.2, 0.162], [0.34, 0.186], [0.42, 0.188], [0.48, 0.165], [0.525, 0.1], [0.55, 0.058], [0.55, 0]]), shirt, torso, 0, 0, 0, 1.06, 1, 0.66), 0, 1 / 0.55);
    for (const s of [-1, 1]) cloth(M(S.clone(), shirt, torso, s * 0.168, 0.44, 0, 0.066, 0.062, 0.066), 0.8, 0.113);
    M(new THREE.CylinderGeometry(0.052, 0.06, 0.13, 14), skin, torso, 0, 0.59, 0.004);
    const head = this.head = new THREE.Group(); head.position.set(0, 0.715, 0.018); torso.add(head);
    M(S, skin, head, 0, 0.012, 0, 0.082, 0.108, 0.096); M(S, skin, head, 0, -0.05, 0.008, 0.063, 0.062, 0.0705);
    M(S, skin, head, 0, -0.008, 0.098, 0.013, 0.02, 0.016); for (const s of [-1, 1]) { M(S, skin, head, s * 0.083, -0.002, -0.005, 0.012, 0.027, 0.018); M(S, std(0xffffff, 0.3), head, s * 0.031, 0.02, 0.083, 0.0125, 0.0085, 0.008); M(S, std(0x2b1c12, 0.3), head, s * 0.031, 0.02, 0.0895, 0.0058, 0.0062, 0.004); this.brows.push(Object.assign(M(S, hair, head, s * 0.031, 0.041, 0.088, 0.018, 0.0042, 0.007), { side: s })); }
    this.mouth = M(S, std(0x9c5546, 0.6), head, 0, -0.05, 0.077, 0.021, 0.0055, 0.008);
    this.grin = M(new THREE.TorusGeometry(0.021, 0.0035, 8, 16, Math.PI), std(0x7a3a30, 0.6), head, 0, -0.04, 0.078, 1, 0.7, 1); this.grin.rotation.z = Math.PI;
    M(S, hair, head, 0, 0.012, -0.018, 0.0865, 0.1, 0.09);
    const dome = M(new THREE.SphereGeometry(1, 22, 10, 0, 7, 0, Math.PI / 2), cap, head, 0, 0.044, -0.004, 0.091, 0.082, 0.104);
    const brim = M(new THREE.CylinderGeometry(1, 1, 1, 22, 1, false, -Math.PI / 2, Math.PI), cap, head, 0, 0.05, 0.07, 0.076, 0.007, 0.095); brim.rotation.x = 0.16;
    // Other things to wear, chosen in dress()
    const group = (...m) => { const o = new THREE.Group(); head.add(o); o.add(...m); return o; };
    const ring = (r, h) => new THREE.CylinderGeometry(r, r, h, 28, 1, true), wrap = Object.assign(cap.clone(), { side: THREE.DoubleSide }); this.wrap = wrap;
    this.wear.cap = group(dome, brim);
    this.wear.band = group(M(ring(1, 0.026), wrap, head, 0, 0.066, -0.01, 0.087, 1, 0.1));
    const peak = brim.clone(); this.wear.visor = group(M(ring(1, 0.03), wrap, head, 0, 0.056, -0.006, 0.09, 1, 0.103), peak);
    this.wear.crown = group(M(ring(1, 0.03), wrap, head, 0, 0.1, -0.01, 0.075, 1, 0.085), ...Array.from({ length: 7 }, (_, i) => { const a = i / 7 * Math.PI * 2; return M(new THREE.ConeGeometry(0.018, 0.05, 4), cap, head, Math.sin(a) * 0.074, 0.137, -0.01 + Math.cos(a) * 0.084); }));
    this.wear.hair = group(M(new THREE.SphereGeometry(1, 24, 12, 0, 7, 0, 1.45), hair, head, 0, 0.03, -0.014, 0.0885, 0.1, 0.1));
    this.wear.tail = group(M(S, hair, head, 0, 0.035, -0.118, 0.034, 0.036, 0.034), M(S, hair, head, 0.004, -0.045, -0.142, 0.03, 0.085, 0.03));
    this.wear.beard = group(M(S, hair, head, 0, -0.075, 0.032, 0.058, 0.046, 0.06), M(S, hair, head, 0, -0.033, 0.086, 0.026, 0.006, 0.01));
    // Shorts
    this.pelvis = new THREE.Group(); g.add(this.pelvis);
    M(lathe([[-0.13, 0], [-0.13, 0.13], [-0.06, 0.168], [0.03, 0.166], [0.03, 0]]), shorts, this.pelvis, 0, 0, 0, 1.05, 1, 0.74);
    const L = (p, m) => { const x = limb(p, m); g.add(x); return x; };
    this.legs = [-1, 1].map(s => ({
      s, thigh: L([[0, 0.078], [0.4, 0.074], [0.8, 0.056], [1, 0.05]], skin), leg: L([[0, 0], [0, 0.098], [0.3, 0.104], [0.66, 0.108], [0.66, 0.098], [0.6, 0.06]], shorts),
      shin: L([[0, 0.05], [0.12, 0.052], [0.32, 0.058], [0.7, 0.039], [1, 0.034]], skin), sock: L([[0.68, 0.041], [0.72, 0.043], [1, 0.04]], sock), knee: M(S, skin, g, 0, 0, 0, 0.051, 0.051, 0.051),
      foot: (() => { const f = new THREE.Group(); g.add(f); M(S, shoe, f, 0, 0.045, 0.045, 0.047, 0.045, 0.135); M(S, shoe, f, 0, 0.075, -0.025, 0.043, 0.05, 0.06); M(new THREE.BoxGeometry(0.086, 0.022, 0.255), sole, f, 0, 0.012, 0.045); return f; })(),
      hip: new V3(), k: new V3(), ank: new V3(),
    }));
    this.arms = [-1, 1].map(s => ({
      s, up: L([[0, 0.047], [0.3, 0.049], [1, 0.036]], skin), sleeve: L([[0, 0], [0, 0.064], [0.3, 0.068], [0.56, 0.07], [0.56, 0.062], [0.5, 0.045]], sleeve), fore: L([[0, 0.037], [0.25, 0.042], [1, 0.026]], skin),
      elb: M(S, skin, g, 0, 0, 0, 0.037, 0.037, 0.037), hand: M(S, skin, g, 0, 0, 0, 0.034, 0.046, 0.034), sh: new V3(), e: new V3(), w: new V3(),
    }));
    this.home = scene; this.dress(look);
    this.ph = 0; this.lean = new V3(); this.sp = 0; this.pole = new V3(); this.t = 0; this.off = new V3(0.3, 1.0, 0.35);
  }
  // Changes clothes, hair, face and paddle. Anything left out is what the rival wears by default.
  dress({ shirt = 0xc8452f, trim = 0xffffff, pattern = 'plain', shorts = 0x20262f, skin = 0xd2a07c, hair = 0x3a261a, cap = 0xf3f3ee, hat = 'cap', tail = false, beard = false, brow = 0, smile = 0, paddle = ['#ff7a3c', '#22262c'] } = {}) {
    const m = this.mats, css = c => '#' + new THREE.Color(c).getHexString();
    for (const k of ['shirt', 'sleeve']) {
      if (m[k].map) m[k].map.dispose();
      const flat = pattern === 'plain' || (k === 'sleeve' && pattern === 'twotone');
      m[k].map = flat ? null : canvasTex(16, 256, (c, w, h) => drawShirt(c, w, h, css(shirt), css(trim), pattern));
      m[k].color.set(!flat ? 0xffffff : k === 'sleeve' && pattern === 'twotone' ? trim : shirt); m[k].needsUpdate = true;
    }
    m.shorts.color.set(shorts); m.skin.color.set(skin); m.hair.color.set(hair); m.cap.color.set(cap); this.wrap.color.set(cap);
    for (const k of ['cap', 'band', 'visor', 'crown']) this.wear[k].visible = k === hat;
    this.wear.hair.visible = hat !== 'cap'; this.wear.tail.visible = tail; this.wear.beard.visible = beard;
    for (const b of this.brows) { b.rotation.z = b.side * brow; b.scale.y = brow > 0.3 ? 0.006 : 0.0042; }
    this.grin.visible = smile > 0; this.grin.scale.y = 0.7 * smile; this.mouth.visible = !smile;
    const old = this.paddle; this.paddle = buildPaddle(...paddle); this.home.add(this.paddle);
    if (old) { this.paddle.visible = old.visible; this.home.remove(old); scrap(old); }
  }
  set visible(v) { this.g.visible = this.paddle.visible = v; }
  update(ai, dt, holding, ballP) {
    this.t += dt;
    const pose = ai.pose, p = pose.p; applyPose(this.paddle, pose);
    const sp = Math.hypot(ai.vx, ai.vz); this.sp += (sp - this.sp) * Math.min(1, dt * 9);
    const run = clamp(this.sp / 2.4, 0, 1); this.ph += dt * (3.5 + this.sp * 3.1) * (run > 0.04 ? 1 : 0);
    const k = PADDLE.halfLen + PADDLE.handle * 0.6, gx = p.x - pose.u.x * k, gy = p.y - pose.u.y * k, gz = p.z - pose.u.z * k;
    const low = smooth(0.95, 0.35, gy), S = Math.min(1, dt * 11);
    const reachX = clamp((gx - ai.x) * 0.3, -0.24, 0.24), reachZ = clamp((gz - ai.z - 0.2) * 0.35, -0.08, 0.26);
    this.lean.x += (reachX - this.lean.x) * S; this.lean.z += (reachZ + low * 0.1 - this.lean.z) * S; this.lean.y += (low - this.lean.y) * S;
    const bob = Math.sin(this.ph * 2) * 0.022 * run + Math.sin(this.t * 2.1) * 0.004;
    const hy = 0.86 - 0.17 * this.lean.y + bob, hx = ai.x + this.lean.x * 0.35, hz = ai.z - 0.03;
    this.pelvis.position.set(hx, hy, hz); this.torso.position.set(hx, hy + 0.02, hz);
    const twist = clamp((gx - ai.x) * 0.55, -0.6, 0.6);
    this.torso.rotation.set(0.2 + this.lean.z * 0.9 + run * 0.06, twist, -this.lean.x * 0.75, 'YXZ'); this.pelvis.rotation.y = twist * 0.4;
    if (ballP) { const yaw = clamp(Math.atan2(ballP.x - hx, Math.max(0.6, ballP.z - hz)) - twist, -0.9, 0.9), dy = clamp((ballP.y - 1.6) / Math.hypot(ballP.x - hx, ballP.z - hz, 0.5), -0.5, 0.5); this.head.rotation.set(-0.15 - dy * 0.8, yaw * 0.8, 0, 'YXZ'); }
    this.torso.updateMatrix();
    const dx = sp > 0.05 ? ai.vx / sp : 0, dz = sp > 0.05 ? ai.vz / sp : 0;
    for (const l of this.legs) {
      const ph = this.ph + (l.s > 0 ? Math.PI : 0), st = Math.sin(ph) * 0.27 * run, up = Math.max(0, Math.cos(ph)) * 0.13 * run;
      l.hip.set(hx + l.s * 0.092, hy - 0.05, hz);
      l.ank.set(ai.x + l.s * lerp(0.21, 0.13, run) + dx * st, 0.085 + up, ai.z + (l.s > 0 ? 0.06 : -0.04) * (1 - run) + dz * st);
      bend(l.hip, l.ank, 0.43, 0.42, this.pole.set(l.s * 0.25, 0, 1), l.k);
      span(l.thigh, l.hip, l.k); span(l.leg, l.hip, l.k); span(l.shin, l.k, l.ank); span(l.sock, l.k, l.ank); l.knee.position.copy(l.k);
      l.foot.position.set(l.ank.x, l.ank.y - 0.085, l.ank.z); l.foot.rotation.set(up * 2.2, l.s * 0.2, 0);
    }
    for (const a of this.arms) {
      a.sh.set(a.s * 0.18, 0.445, 0).applyMatrix4(this.torso.matrix);
      if (a.s < 0) a.w.set(gx, gy, gz);                       // paddle hand (the opponent's right)
      else {
        if (holding) this.off.set(ballP.x, ballP.y - 0.06, ballP.z);
        else { _x.set(ai.x + 0.22 + Math.sin(this.ph) * 0.06 * run, hy + 0.24, ai.z + 0.3 - Math.sin(this.ph) * 0.12 * run); this.off.lerp(_x, S); }
        a.w.copy(this.off);
      }
      bend(a.sh, a.w, 0.29, 0.28, this.pole.set(a.s * 0.6, -1, -0.35), a.e);
      span(a.up, a.sh, a.e); span(a.sleeve, a.sh, a.e); span(a.fore, a.e, a.w); a.elb.position.copy(a.e); a.hand.position.copy(a.w);
    }
  }
}

export const FRIEND_LOOK = { shirt: 0xc8452f, brow: 0.12, hair: 0x1d1512, paddle: ['#ff7a3c', '#22262c'] };
export const YOUR_LOOK = lookOf(DEFAULT);
// A person as others see them: the player in replays, and a friend across the net.
// It is the same figure, turned around, and mirrored for a left-handed player.
export class PlayerBody {
  // facing: -1 at the near end, 1 for a friend at the far end.
  constructor(scene, look = YOUR_LOOK, facing = -1) {
    this.turn = new THREE.Group(); scene.add(this.turn); this.facing = facing;
    this.fig = new Opponent(this.turn, look);
    this.me = { x: 0, z: 0, vx: 0, vz: 0, pose: null }; this.visible = false;
  }
  set visible(v) { this.turn.visible = v; }
  update(p, hand, dt, ballP) {
    const sz = this.facing, sx = sz * hand; this.turn.scale.set(sx, 1, sz); this.turn.position.set(0, 0, 0); this.turn.rotation.y = 0;
    const f = a => ({ x: a.x * sx, y: a.y, z: a.z * sz }), q = p.pose, m = this.me;
    m.pose = { ...q, p: f(q.p), u: f(q.u), w: f(q.w), n: f(q.n) };
    // In play the paddle is further out than an arm is long, so the figure stands closer to it.
    const k = PADDLE.halfLen + PADDLE.handle * 0.6, gx = m.pose.p.x - m.pose.u.x * k, gz = m.pose.p.z - m.pose.u.z * k;
    const to = { x: clamp(p.x * sx, gx - 0.1, gx + 0.5), z: gz - 0.42 }, e = 1 - Math.exp(-dt * 12);
    m.x += (to.x - m.x) * e; m.z += (to.z - m.z) * e; m.vx = p.vx * sx; m.vz = p.vz * sz;
    this.fig.update(m, dt, false, f(ballP));
  }
}

// On show in the menu: standing at (x, z), turned by `angle`, in a stance from portraits.js.
PlayerBody.prototype.show = function (x, z, angle, hand, pose, off, dt) {
  this.turn.scale.set(hand, 1, 1); this.turn.position.set(x, 0, z); this.turn.rotation.y = angle;
  this.fig.update({ x: 0, z: 0, vx: 0, vz: 0, pose }, dt, true, { x: off.x, y: off.y + 0.06, z: off.z });
  this.fig.head.rotation.set(-0.03, 0.06, 0);
};

export function buildMachine(scene) {
  const g = new THREE.Group(), body = std(0x2a3f5c, 0.45, { metalness: 0.25 }), dark = std(0x15181b, 0.5, { metalness: 0.4 }), lime = std(0xd8ef3b, 0.5);
  const M = (geo, m, x, y, z, rx = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); g.add(o); return o; };
  M(new THREE.BoxGeometry(0.5, 0.62, 0.46), body, 0, 0.5, 0); M(new THREE.BoxGeometry(0.505, 0.04, 0.465), lime, 0, 0.66, 0);
  M(new THREE.CylinderGeometry(0.36, 0.23, 0.32, 24, 1, true), Object.assign(dark.clone(), { side: THREE.DoubleSide }), 0, 1.2, -0.06);
  M(new THREE.CylinderGeometry(0.075, 0.075, 0.26, 20, 1, true), Object.assign(dark.clone(), { side: THREE.DoubleSide }), 0, 0.93, 0.26, Math.PI / 2 - 0.35);
  for (const s of [-1, 1]) M(new THREE.CylinderGeometry(0.12, 0.12, 0.06, 20), dark, s * 0.24, 0.12, -0.12, 0, Math.PI / 2);
  M(new THREE.BoxGeometry(0.3, 0.2, 0.05), dark, 0, 0.1, 0.18);
  const yb = std(0xdcf02c, 0.5); for (let i = 0; i < 14; i++) M(new THREE.SphereGeometry(BALL.r, 10, 8), yb, Math.cos(i * 2.4) * 0.05 * (i % 5), 1.27 + (i % 3) * 0.03, -0.06 + Math.sin(i * 2.4) * 0.05 * (i % 5));
  shade(g); g.position.set(0, 0, -6.45); scene.add(g); return g;
}
