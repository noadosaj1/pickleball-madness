// Draws the pictures in img/ for the ladder and the VS screen: the same figures as on the
// court, posed in front of a camera. Open tools/portraits.html and save each picture again
// after changing a look or a stance.
import * as THREE from '../lib/three.module.js';
import { BALL, PADDLE } from '../js/constants.js';
import { FRIEND_LOOK, Opponent, YOUR_LOOK } from '../js/actors.js';
import { RIVALS } from '../js/ladder.js';
import { V, add, cross, mul, norm } from '../js/vec.js';

const W = 680, H = 600;
// Where the paddle hand is, which way the paddle and its face point, and the other hand.
// Seen from the figure: x to its left, y up, z forward.
const STANCES = {
  you: { grip: V(-0.3, 1.16, 0.26), u: V(-0.3, 1, 0.05), n: V(0.25, 0.1, 1), off: V(0.2, 1.24, 0.34), ball: true },
  wave: { grip: V(-0.33, 1.02, 0.24), u: V(-0.35, 1, 0.1), n: V(0.3, 0, 1), off: V(0.42, 1.52, 0.16) },
  point: { grip: V(-0.36, 1.27, 0.32), u: V(-0.12, 0.95, 0.35), n: V(0.25, -0.3, 1), off: V(0.3, 0.98, 0.06) },
  ready: { grip: V(-0.1, 1.14, 0.34), u: V(-0.45, 1, 0.1), n: V(0.15, 0, 1), off: V(0.06, 1.12, 0.32) },
  arms: { grip: V(-0.02, 1.16, 0.28), u: V(0.75, 0.75, 0.05), n: V(0, 0.05, 1), off: V(-0.1, 1.07, 0.24) },
  shoulder: { grip: V(-0.27, 1.27, 0.22), u: V(-0.45, 0.9, -0.1), n: V(0.15, 0.05, 1), off: V(0.3, 0.96, 0.03) },
};
function poseOf(s, hand) {
  const u = norm(s.u), x = norm(cross(u, norm(s.n))), n = cross(x, u), k = PADDLE.halfLen + PADDLE.handle * 0.6;
  return { p: add(s.grip, mul(u, k)), u, n, w: mul(x, -hand), v: V(), roll: 0 };      // a left-hander is a mirrored figure with a readable paddle
}

// wanted: [{ look, stance, color, hand }]. Returns one image address for each.
function portraits(wanted) {
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  r.setSize(W, H, false); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1; r.setClearColor(0, 0);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(27, W / H, 0.1, 10);
  cam.position.set(0.14, 1.2, 2.45); cam.lookAt(0, 1.33, 0);
  scene.add(new THREE.HemisphereLight(0xdfeaff, 0x7d7784, 1.4));
  const key = new THREE.DirectionalLight(0xfff3e2, 3); key.position.set(1.4, 2.6, 2.6); scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.7); fill.position.set(-0.6, 0.2, 3); scene.add(fill);
  const rims = [-1, 1].map(s => { const l = new THREE.DirectionalLight(0xffffff, 4); l.position.set(s * 2.2, 1.9, -1.8); scene.add(l); return l; });
  const turn = new THREE.Group(); scene.add(turn);
  const fig = new Opponent(turn);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(BALL.r, 24, 18), new THREE.MeshStandardMaterial({ color: 0xdcf02c, roughness: 0.5 })); scene.add(ball);
  const out = wanted.map(({ look, stance, color, hand = 1 }) => {
    const s = STANCES[stance];
    fig.dress(look); turn.scale.x = hand; for (const l of rims) l.color.set(color).lerp(new THREE.Color(0xffffff), 0.35);
    const me = { x: 0, z: 0, vx: 0, vz: 0, pose: poseOf(s, hand) }; fig.off.copy(s.off);
    for (let i = 0; i < 40; i++) fig.update(me, 0.05, true, V(s.off.x, s.off.y + 0.06, s.off.z));
    fig.head.rotation.set(-0.03, 0.06, 0);
    ball.visible = !!s.ball; ball.position.set(s.off.x * hand, s.off.y + 0.07, s.off.z + 0.01);
    r.render(scene, cam); return canvas.toDataURL('image/webp', 0.9);
  });
  scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
  r.dispose(); r.forceContextLoss();
  return out;
}

const you = { look: YOUR_LOOK, stance: 'you', color: '#1f66c9' };
const all = [...RIVALS.map(r => ({ file: r.id, ...r })), { file: 'you', ...you }, { file: 'you-left', ...you, hand: -1 },
  { file: 'friend', look: FRIEND_LOOK, stance: 'you', color: '#c8452f' }];
portraits(all).forEach((src, i) => {
  const a = document.createElement('a'), m = new Image(); m.src = src; m.width = 240; a.href = src; a.download = all[i].file + '.webp'; a.append(m); document.body.append(a);
});
document.body.dataset.done = 1;
