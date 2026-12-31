// Hair, hats, glasses and beards for the figures in actors.js. Every piece is built the
// first time a figure wears it, in the space of the head: x to its left, y up, z forward.
import * as THREE from '../lib/three.module.js';

const V3 = THREE.Vector3, UP = new V3(0, 1, 0), mat = (color, roughness, extra) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
const ball = (w = 22, h = 16) => new THREE.SphereGeometry(1, w, h), half = (to = Math.PI / 2) => new THREE.SphereGeometry(1, 24, 12, 0, 7, 0, to);
const pipe = (r, h) => new THREE.CylinderGeometry(r, r, h, 28, 1, true);
// Many small pieces as one mesh: geo repeated at each { at, scale, up }.
function repeat(geo, spots) {
  const pos = [], nor = [], idx = [], n = geo.attributes.position.count, m = new THREE.Matrix4(), q = new THREE.Quaternion(), nm = new THREE.Matrix3(), v = new V3();
  spots.forEach(({ at, scale = [1, 1, 1], up = UP }, k) => {
    m.compose(at, q.setFromUnitVectors(UP, up), new V3(...scale)); nm.getNormalMatrix(m);
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(geo.attributes.position, i).applyMatrix4(m); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(geo.attributes.normal, i).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z); }
    for (const i of geo.index.array) idx.push(i + k * n);
  });
  geo.dispose(); const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setIndex(idx); return out;
}
const M = (g, geo, material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; g.add(m); return m; };
const top = (g, c) => { M(g, half(1.45), c.hair, 0, 0.03, -0.014, 0.0885, 0.1, 0.1).name = 'top'; };
const peak = (g, c) => { M(g, new THREE.CylinderGeometry(1, 1, 1, 22, 1, false, -Math.PI / 2, Math.PI), c.cap, 0, 0.05, 0.07, 0.076, 0.007, 0.095).rotation.x = 0.16; };
const temples = (g, m) => { for (const s of [-1, 1]) M(g, new THREE.BoxGeometry(0.005, 0.007, 0.1), m, s * 0.0815, 0.026, 0.045); };

export const PIECES = {
  hair: {
    short: top,
    spiky(g, c) {
      top(g, c); const spots = [];
      for (let r = 0; r < 4; r++) for (let i = -3; i <= 3; i++) {
        const a = i * 0.36, b = -0.75 + r * 0.5, d = new V3(Math.sin(a), Math.cos(a) * Math.cos(b), -Math.sin(b) * Math.cos(a)).normalize();
        spots.push({ at: new V3(d.x * 0.088, 0.035 + d.y * 0.108, -0.012 + d.z * 0.095), up: d.add(new V3(0, 0.35, 0.25)).normalize() });
      }
      M(g, repeat(new THREE.ConeGeometry(0.021, 0.075, 6), spots), c.hair);
    },
    mohawk(g, c) {
      M(g, repeat(new THREE.ConeGeometry(0.026, 0.1, 8), Array.from({ length: 9 }, (_, i) => { const b = -1.15 + i * 0.33, d = new V3(0, Math.cos(b), -Math.sin(b)); return { at: new V3(0, 0.02 + d.y * 0.125, -0.012 + d.z * 0.115), scale: [0.55, 1, 1.15], up: d }; })), c.hair);
    },
    afro(g, c) { M(g, ball(28, 20), c.hair, 0, 0.068, -0.04, 0.135, 0.13, 0.118); },
    curly(g, c) {
      top(g, c); const spots = [];
      for (let i = 0; i < 70; i++) { const y = 1 - i / 70 * 0.95, a = i * 2.4, r = Math.sqrt(1 - y * y), z = Math.cos(a) * r; if (y >= 0.42 || z <= 0.25) spots.push({ at: new V3(Math.sin(a) * r * 0.09, 0.03 + y * 0.1, -0.016 + z * 0.096), scale: [0.024, 0.023, 0.024] }); }
      M(g, repeat(ball(10, 8), spots), c.hair);
    },
    long(g, c) { top(g, c); M(g, ball(), c.hair, 0, -0.05, -0.052, 0.104, 0.155, 0.062); for (const s of [-1, 1]) M(g, ball(), c.hair, s * 0.083, -0.055, -0.012, 0.024, 0.12, 0.036); },
    bun(g, c) { top(g, c); M(g, ball(), c.hair, 0, 0.142, -0.035, 0.046, 0.042, 0.044); },
    pony(g, c) { top(g, c); M(g, ball(), c.hair, 0.075, 0.075, -0.085, 0.034, 0.034, 0.034); M(g, ball(), c.hair, 0.118, 0, -0.09, 0.034, 0.09, 0.034).rotation.z = 0.35; },
    tail(g, c) { top(g, c); M(g, ball(), c.hair, 0, 0.035, -0.118, 0.034, 0.036, 0.034); M(g, ball(), c.hair, 0.004, -0.045, -0.142, 0.03, 0.085, 0.03); },
    bald() {},
  },
  hat: {
    cap(g, c) { M(g, half(), c.cap, 0, 0.044, -0.004, 0.091, 0.082, 0.104); peak(g, c); },
    visor(g, c) { M(g, pipe(1, 0.03), c.wrap, 0, 0.056, -0.006, 0.09, 1, 0.103); peak(g, c); },
    band(g, c) { M(g, pipe(1, 0.026), c.wrap, 0, 0.066, -0.01, 0.087, 1, 0.1); },
    crown(g, c) {
      M(g, pipe(1, 0.03), c.wrap, 0, 0.1, -0.01, 0.075, 1, 0.085);
      M(g, repeat(new THREE.ConeGeometry(0.018, 0.05, 4), Array.from({ length: 7 }, (_, i) => { const a = i / 7 * Math.PI * 2; return { at: new V3(Math.sin(a) * 0.074, 0.137, -0.01 + Math.cos(a) * 0.084) }; })), c.cap);
    },
    beanie(g, c) {
      M(g, half(), c.cap, 0, 0.045, -0.008, 0.0965, 0.105, 0.107); M(g, new THREE.TorusGeometry(1, 0.17, 10, 32), c.cap, 0, 0.052, -0.006, 0.0885, 0.099, 0.1).rotation.x = Math.PI / 2;
      M(g, ball(), c.cap, 0, 0.158, -0.01, 0.026, 0.026, 0.026);
    },
    bucket(g, c) { M(g, new THREE.CylinderGeometry(0.078, 0.094, 0.082, 30), c.cap, 0, 0.088, -0.006, 1, 1, 1.1); M(g, new THREE.CylinderGeometry(0.093, 0.142, 0.045, 34, 1, true), c.wrap, 0, 0.036, -0.004, 1, 1, 1.08); },
    cowboy(g, c) {
      M(g, new THREE.CylinderGeometry(0.062, 0.09, 0.1, 30), c.cap, 0, 0.1, -0.006, 1, 1, 1.15); M(g, new THREE.CylinderGeometry(0.0905, 0.0915, 0.018, 30), mat(0x20160f, 0.7), 0, 0.06, -0.006, 1, 1, 1.15);
      const brim = new THREE.RingGeometry(0.05, 0.205, 48, 6); brim.rotateX(-Math.PI / 2);
      const p = brim.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, Math.max(0, Math.abs(p.getX(i)) - 0.09) ** 2 * 8);     // turned up at the sides
      brim.computeVertexNormals(); M(g, brim, c.wrap, 0, 0.05, -0.004, 0.92, 1, 0.86);
    },
  },
  glasses: {
    shades(g) {
      const dark = mat(0x0b0d12, 0.12, { metalness: 0.3 }), rim = mat(0x15171c, 0.4);
      for (const s of [-1, 1]) M(g, new THREE.CylinderGeometry(1, 1, 1, 28), dark, s * 0.036, 0.018, 0.098, 0.03, 0.008, 0.0215).rotation.x = Math.PI / 2;
      M(g, new THREE.BoxGeometry(0.03, 0.006, 0.006), rim, 0, 0.028, 0.101); temples(g, rim);
    },
    round(g) { const gold = mat(0xe0b040, 0.3, { metalness: 0.6 }); for (const s of [-1, 1]) M(g, new THREE.TorusGeometry(0.026, 0.0036, 10, 30), gold, s * 0.034, 0.018, 0.103); M(g, new THREE.BoxGeometry(0.018, 0.0045, 0.0045), gold, 0, 0.022, 0.106); temples(g, gold); },
    sport(g) {
      M(g, new THREE.CylinderGeometry(0.092, 0.09, 0.042, 36, 1, true, -1.15, 2.3), mat(0xff7a1c, 0.12, { metalness: 0.5, side: THREE.DoubleSide }), 0, 0.02, 0.006, 1, 1, 1.1);
      M(g, new THREE.CylinderGeometry(0.0935, 0.0935, 0.007, 36, 1, true, -1.2, 2.4), mat(0xf4f4f0, 0.4, { side: THREE.DoubleSide }), 0, 0.042, 0.006, 1, 1, 1.1);
    },
  },
  beard: {
    moustache(g, c) { for (const s of [-1, 1]) M(g, ball(), c.hair, s * 0.019, -0.031, 0.09, 0.022, 0.0085, 0.011).rotation.z = -s * 0.3; },
    beard(g, c) { M(g, ball(), c.hair, 0, -0.075, 0.032, 0.058, 0.046, 0.06); M(g, ball(), c.hair, 0, -0.033, 0.086, 0.026, 0.006, 0.01); },
    long(g, c) { M(g, ball(), c.hair, 0, -0.075, 0.032, 0.06, 0.05, 0.06); M(g, ball(), c.hair, 0, -0.125, 0.04, 0.046, 0.075, 0.04); M(g, ball(), c.hair, 0, -0.033, 0.087, 0.03, 0.008, 0.011); },
  },
};
// These hats press the hair flat: only what hangs below them still shows.
const TIGHT = ['cap', 'beanie', 'bucket', 'cowboy'], HANGS = ['long', 'pony', 'tail'];

// The things on one figure's head. mats: { hair, cap, wrap }, whose colours the figure sets.
export class Headwear {
  constructor(head, mats) { this.head = head; this.mats = mats; this.made = {}; }
  wear(choice) {
    const tight = TIGHT.includes(choice.hat);
    for (const kind in PIECES) {
      let id = choice[kind]; if (kind === 'hair' && tight && !HANGS.includes(id)) id = 'bald';
      const key = `${kind} ${id}`, build = Object.hasOwn(PIECES[kind], id) && PIECES[kind][id];
      if (build && !this.made[key]) { const g = this.made[key] = new THREE.Group(); build(g, this.mats); this.head.add(g); }
      for (const k in this.made) if (k.startsWith(kind + ' ')) this.made[k].visible = k === key;
      if (kind === 'hair' && this.made[key]) { const t = this.made[key].getObjectByName('top'); if (t) t.visible = !tight; }
    }
  }
}
