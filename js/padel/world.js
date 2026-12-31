// The padel court, the racket with its holes, and the ball machine. All generated, nothing to download.
import * as THREE from '../../lib/three.module.js';
import { BALL, COURT, NET, RACKET, WIDTH } from './court.js';
import { canvasTex } from '../world.js';
import { mulberry } from '../vec.js';

const std = (color, roughness = 0.8, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
const { halfL: H, service: S, line: L } = COURT;

export function buildWorld(renderer) {
  const scene = new THREE.Scene(), rng = mulberry(7);
  const add = (geo, mat, x = 0, y = 0, z = 0, cast = false, recv = false, to = scene) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = recv; to.add(m); return m; };
  const flat = (w, d, mat, x, y, z, recv = true) => { const m = add(new THREE.PlaneGeometry(w, d), mat, x, y, z, false, recv); m.rotation.x = -Math.PI / 2; return m; };

  // Late afternoon sky, also what the glass reflects
  const skyTex = canvasTex(1024, 512, (g, w, h) => {
    const s = g.createLinearGradient(0, 0, 0, h * 0.52); s.addColorStop(0, '#2f6fb5'); s.addColorStop(0.6, '#8fbfe2'); s.addColorStop(1, '#f3e3c8'); g.fillStyle = s; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 44; i++) { const x = rng() * w, y = h * (0.16 + rng() * 0.27), r = 30 + rng() * 60; for (const o of [-w, 0, w]) { g.save(); g.translate(x + o, y); g.scale(1, 0.22); const c = g.createRadialGradient(0, 0, 0, 0, 0, r); c.addColorStop(0, 'rgba(255,250,242,.5)'); c.addColorStop(1, 'rgba(255,250,242,0)'); g.fillStyle = c; g.fillRect(-r, -r, 2 * r, 2 * r); g.restore(); } }
    g.fillStyle = '#5f7f5c'; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 8) { const a = x / w * Math.PI * 2; g.lineTo(x, h * (0.475 + 0.012 * Math.sin(a * 3) + 0.008 * Math.sin(a * 7 + 1))); } g.lineTo(w, h); g.fill();
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(150, 32, 20), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, depthWrite: false, fog: false }));
  { const e = new THREE.Scene(); e.add(sky); const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(e, 0.02, 0.1, 300).texture; scene.environmentIntensity = 0.7; pm.dispose(); }
  scene.add(sky);
  const sun = new THREE.DirectionalLight(0xffeed2, 2.7); sun.position.set(-13, 24, 9); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 13, bottom: -13, near: 5, far: 55 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; scene.add(sun);

  flat(260, 260, std(0x587548, 1), 0, -0.06, 0);
  // The court of each size is made when it is first played on.
  const courts = {}; const show = size => { courts[size] ||= buildCourt(scene, WIDTH[size]); for (const k in courts) courts[k].visible = k === size; };

  // Marks: where it bounces, where it meets the wall, and where to stand
  const ring = (color, parts) => { const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }); for (const [a, b] of parts) g.add(new THREE.Mesh(new THREE.RingGeometry(a, b, 40), m)); g.visible = false; g.renderOrder = 3; scene.add(g); return g; };
  const landing = ring(0xf6ff8a, [[0, 0.07], [0.2, 0.235]]); landing.rotation.x = -Math.PI / 2;
  const wall = ring(0xffb03a, [[0, 0.06], [0.19, 0.225]]);
  const stand = ring(0xffffff, [[0.27, 0.31]]); stand.rotation.x = -Math.PI / 2; stand.children[0].material.opacity = 0.75;
  for (const s of [-1, 1]) { const f = new THREE.Mesh(new THREE.CircleGeometry(0.05, 20), stand.children[0].material); f.scale.set(1, 2.3, 1); f.position.x = s * 0.09; stand.add(f); }
  // The box a serve has to land in
  const box = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xe2f54a, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending })); box.rotation.x = -Math.PI / 2; box.visible = false; scene.add(box);
  return { scene, landing, wall, stand, box, show };
}

function buildCourt(scene, W) {
  const court = new THREE.Group(), rng = mulberry(7); scene.add(court);
  const add = (geo, mat, x = 0, y = 0, z = 0, cast = false, recv = false) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = recv; court.add(m); return m; };
  const flat = (w, d, mat, x, y, z) => { const m = add(new THREE.PlaneGeometry(w, d), mat, x, y, z, false, true); m.rotation.x = -Math.PI / 2; return m; };
  flat(W * 2 + 5, H * 2 + 5, std(0xa7a49b, 0.95), 0, -0.02, 0);
  // Blue turf: short fibres with sand brushed into it, thicker near the walls
  const PX = 80, turf = canvasTex(W * 2 * PX, H * 2 * PX, (g, w, h) => {
    g.fillStyle = '#1f5fae'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 23000 * W; i++) { g.fillStyle = ['rgba(10,40,90,.35)', 'rgba(70,140,220,.28)', 'rgba(20,70,140,.4)'][i % 3]; g.fillRect(rng() * w, rng() * h, 1, 2 + rng() * 3); }
    for (let i = 0; i < 23 * W; i++) { const x = rng() * w, y = rng() * h, r = 40 + rng() * 120, c = g.createRadialGradient(x, y, 0, x, y, r); c.addColorStop(0, 'rgba(226,205,160,.11)'); c.addColorStop(1, 'rgba(226,205,160,0)'); g.fillStyle = c; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
    for (let i = 0; i < 11000 * W; i++) { const edge = rng() < 0.3, x = edge ? (rng() < 0.5 ? rng() ** 2 : 1 - rng() ** 2) : rng(); g.fillStyle = `rgba(236,217,176,${0.14 + rng() * 0.3})`; g.fillRect(x * w, rng() * h, 1.3, 1.3); }
  });
  turf.anisotropy = 8; flat(W * 2, H * 2, std(0xffffff, 0.95, { map: turf, envMapIntensity: 0.5 }), 0, 0, 0);
  const white = std(0xf5f6f2, 0.8, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  for (const s of [-1, 1]) flat(W * 2, L, white, 0, 0.003, s * S); flat(L, S * 2 + 0.4, white, 0, 0.003, 0);

  buildCage(court, add, W); buildNet(add, W);
  return court;
}

function buildCage(scene, add, W) {
  const steel = std(0x15202c, 0.45, { metalness: 0.6 }), bars = [], box = new THREE.BoxGeometry(1, 1, 1);
  const bar = (x0, y0, z0, x1, y1, z1, t = 0.06) => bars.push([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0) + t, Math.abs(y1 - y0) + t, Math.abs(z1 - z0) + t]);
  // Clear, with a few soft streaks so that you can see it is there
  const streaks = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = 'rgba(190,225,240,.10)'; g.fillRect(0, 0, w, h); g.translate(w / 2, h / 2); g.rotate(-0.6);
    for (const [y, t, a] of [[-70, 34, 0.13], [-22, 9, 0.16], [64, 22, 0.1]]) { g.fillStyle = `rgba(255,255,255,${a})`; g.fillRect(-w, y, w * 2, t); }
  });
  const glass = new THREE.MeshStandardMaterial({ map: streaks, transparent: true, roughness: 0.06, metalness: 0, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 0.6 });
  const mesh = canvasTex(64, 64, (g, w, h) => { g.strokeStyle = 'rgba(24,34,44,1)'; g.lineWidth = 7; g.strokeRect(0, 0, w, h); }); mesh.wrapS = mesh.wrapT = THREE.RepeatWrapping; mesh.anisotropy = 8;
  // A panel stands on the inside face of the wall, from a to b along it and between two heights.
  const G = 0.012, panel = (kind, side, at, a, b, y0, y1) => {
    const w = b - a, h = y1 - y0; let mat = glass;
    if (kind === 'fence') { const t = mesh.clone(); t.repeat.set(w / 0.055, h / 0.055); t.needsUpdate = true; mat = new THREE.MeshLambertMaterial({ map: t, transparent: true, side: THREE.DoubleSide, depthWrite: false }); }
    const m = add(new THREE.PlaneGeometry(w, h), mat); m.renderOrder = kind === 'glass' ? 2 : 1;
    if (side) { m.rotation.y = Math.PI / 2; m.position.set(at + Math.sign(at) * G, (y0 + y1) / 2, (a + b) / 2); } else m.position.set((a + b) / 2, (y0 + y1) / 2, at + Math.sign(at) * G);
  };
  const o = 0.05;
  for (const z of [-H, H]) {
    const Z = z + Math.sign(z) * o; for (let i = 0; i < W; i++) panel('glass', false, z, -W + i * 2, -W + (i + 1) * 2, 0, 3); panel('fence', false, z, -W, W, 3, 4);
    for (let i = 0; i <= W; i++) { const x = -W + i * 2 + (i ? i === W ? o : 0 : -o), end = i % W === 0; bar(x, 0, Z, x, end ? 4 : 3, Z, end ? 0.08 : 0.035); } for (const y of [3, 4]) bar(-W, y, Z, W, y, Z, 0.05);
  }
  for (const x of [-W, W]) {
    const X = x + Math.sign(x) * o;
    for (const s of [-1, 1]) {
      const z = (a, b) => s > 0 ? [a, b] : [-b, -a];
      panel('glass', true, x, ...z(8, 10), 0, 3); panel('fence', true, x, ...z(8, 10), 3, 4); panel('glass', true, x, ...z(6, 8), 0, 2); panel('fence', true, x, ...z(6, 8), 2, 3); panel('fence', true, x, ...z(0, 6), 0, 3);
      for (const [d, h] of [[8, 4], [6, 3], [4, 3], [2, 3]]) bar(X, 0, s * d, X, h, s * d); bar(X, 4, s * 8, X, 4, s * 10, 0.05); bar(X, 3, 0, X, 3, s * 10, 0.05); bar(X, 2, s * 6, X, 2, s * 8, 0.035);
    }
    bar(X, 0, 0, X, 3, 0);
  }
  const im = new THREE.InstancedMesh(box, steel, bars.length), d = new THREE.Object3D(); im.castShadow = true;
  bars.forEach(([x, y, z, a, b, c], i) => { d.position.set(x, y, z); d.scale.set(a, b, c); d.updateMatrix(); im.setMatrixAt(i, d.matrix); }); scene.add(im);
}

function buildNet(add, W) {
  const cloth = canvasTex(64, 64, (g, w, h) => { g.strokeStyle = 'rgba(14,16,18,1)'; g.lineWidth = 9; g.strokeRect(0, 0, w, h); }, { repeat: [W * 2 / 0.045, 0.85 / 0.045], aniso: 8 });
  const geo = new THREE.PlaneGeometry(W * 2, 1, 12, 1), p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) > 0 ? NET.centerH + (NET.sideH - NET.centerH) * Math.abs(p.getX(i)) / W - 0.03 : 0.02);
  add(geo, new THREE.MeshLambertMaterial({ map: cloth, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  const tape = std(0xf6f6f2, 0.7), a = Math.atan2(NET.sideH - NET.centerH, W); for (const s of [-1, 1]) add(new THREE.BoxGeometry(W + 0.01, 0.06, 0.02), tape, s * W / 2, (NET.centerH + NET.sideH) / 2 - 0.03, 0, true).rotation.z = s * a;
  add(new THREE.BoxGeometry(0.05, NET.centerH - 0.04, 0.014), tape, 0, NET.centerH / 2, 0, true);
}

// Local frame as in ../actors.js: x across the face, y along the handle towards the tip, z out of the face.
export function buildRacket(accent = '#d8ef3b', base = '#16191d') {
  const g = new THREE.Group(), hl = RACKET.halfLen, hw = RACKET.halfWid, t = RACKET.thick, s = new THREE.Shape(), throat = -hl - 0.045;
  // A round head that narrows into the handle
  s.moveTo(0, hl); s.bezierCurveTo(hw * 0.75, hl, hw, hl * 0.6, hw, 0.02); s.bezierCurveTo(hw, -hl * 0.62, 0.062, -hl * 0.86, 0.02, throat); s.lineTo(-0.02, throat);
  s.bezierCurveTo(-0.062, -hl * 0.86, -hw, -hl * 0.62, -hw, 0.02); s.bezierCurveTo(-hw, hl * 0.6, -hw * 0.75, hl, 0, hl);
  const heart = new THREE.Path(); heart.moveTo(0, -hl - 0.012); heart.quadraticCurveTo(0.012, -hl + 0.012, 0.036, -hl + 0.034); heart.quadraticCurveTo(0, -hl + 0.044, -0.036, -hl + 0.034); heart.quadraticCurveTo(-0.012, -hl + 0.012, 0, -hl - 0.012); s.holes.push(heart);
  const step = 0.0235; let holes = 0;
  for (let r = -4; r <= 5; r++) for (let c = -5; c <= 5; c++) {
    const x = (c + (r % 2 ? 0.5 : 0)) * step, y = 0.012 + r * step * 0.9; if (Math.hypot(x / 0.092, (y - 0.012) / 0.094) > 1) continue;
    const h = new THREE.Path(); h.absarc(x, y, RACKET.hole, 0, Math.PI * 2, true); s.holes.push(h); holes++;
  }
  const geo = new THREE.ExtrudeGeometry(s, { depth: t - 0.008, bevelEnabled: false, curveSegments: 10 }); geo.translate(0, 0, -(t - 0.008) / 2);
  const uv = geo.attributes.uv, ps = geo.attributes.position, nm = geo.attributes.normal, LOW = throat, TALL = hl - throat;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + (nm.getZ(i) < 0 ? -1 : 1) * ps.getX(i) / hw / 2, (ps.getY(i) - LOW) / TALL);
  const face = canvasTex(320, 416, (c, w, h) => {
    c.fillStyle = base; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 5) for (let x = 0; x < w; x += 5) { c.fillStyle = (x + y) / 5 % 2 ? 'rgba(255,255,255,.04)' : 'rgba(0,0,0,.15)'; c.fillRect(x, y, 5, 5); }
    c.fillStyle = accent; c.beginPath(); c.moveTo(0, h * 0.5); c.quadraticCurveTo(w * 0.24, h * 0.74, w * 0.5, h * 0.8); c.quadraticCurveTo(w * 0.76, h * 0.74, w, h * 0.5); c.lineTo(w, h * 0.6); c.quadraticCurveTo(w * 0.76, h * 0.82, w * 0.5, h * 0.88); c.quadraticCurveTo(w * 0.24, h * 0.82, 0, h * 0.6); c.fill();
    c.strokeStyle = accent; c.lineWidth = 5; c.beginPath(); c.ellipse(w / 2, h * 0.36, w * 0.455, h * 0.33, 0, 3.5, 5.92); c.stroke();
  });
  const mat = std(0xffffff, 0.45, { map: face, transparent: true }), foam = std(new THREE.Color(base).lerp(new THREE.Color(accent), 0.18), 0.8, { transparent: true }), rim = std(accent, 0.45, { transparent: true });
  g.add(new THREE.Mesh(geo, [mat, foam]));
  const V3 = THREE.Vector3, pts = s.getPoints(14).map(p => new V3(p.x, p.y, 0)); pts.pop();
  const edge = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'centripetal'), 90, 0.0065, 6, true), rim); edge.scale.z = t / 0.013; g.add(edge);
  const wrap = canvasTex(32, 128, (c, w, h) => { c.fillStyle = '#24272b'; c.fillRect(0, 0, w, h); c.strokeStyle = '#0e1012'; c.lineWidth = 3; for (let y = -32; y < h; y += 16) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y + 16); c.stroke(); } });
  const len = 0.455 - (hl - throat), grip = new THREE.Mesh(new THREE.CylinderGeometry(0.0175, 0.0185, len + 0.02, 14), std(0xffffff, 0.9, { map: wrap })); grip.position.y = throat - len / 2 + 0.01; g.add(grip);
  const butt = new THREE.Mesh(new THREE.CylinderGeometry(0.0215, 0.0215, 0.012, 16), std(accent, 0.5)); butt.position.y = throat - len; g.add(butt);
  g.traverse(m => { if (m.isMesh) m.castShadow = true; }); g.userData.fade = [mat, foam, rim]; g.userData.holes = holes;
  return g;
}

// Yellow felt with the curved white line, in place of the plastic ball that BallView starts with.
export function feltBall(ballView) {
  const m = ballView.mesh; m.geometry.dispose(); m.geometry = new THREE.SphereGeometry(BALL.r, 24, 18);
  m.material = std(0xffffff, 0.95, { emissive: 0x8fa012, emissiveIntensity: 0.3, map: canvasTex(512, 256, (c, w, h) => {
    c.fillStyle = '#d9ee2f'; c.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { c.fillStyle = i % 2 ? 'rgba(255,255,255,.14)' : 'rgba(80,100,0,.14)'; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    c.strokeStyle = '#fbfcf2'; c.lineWidth = 10; c.beginPath(); for (let x = -10; x <= w + 10; x += 4) c.lineTo(x, h / 2 + Math.sin(x / w * Math.PI * 4) * h * 0.24); c.stroke();
  }) });
}
