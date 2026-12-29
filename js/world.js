// The court and everything around it. All geometry and textures are generated.
import * as THREE from '../lib/three.module.js';
import { COURT, NET, netHeight } from './constants.js';
import { mulberry } from './vec.js';

const SLAB_W = 11, SLAB_L = 21.6;
export const SUN = new THREE.Vector3(-0.42, 0.82, 0.38).normalize();

function canvasTex(w, h, draw, opts = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = opts.data ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.anisotropy = opts.aniso || 4;
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...opts.repeat); }
  return t;
}
export { canvasTex };

function speckle(g, w, h, n, rng, dark, light) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = rng() < 0.5 ? dark : light;
    g.fillRect(rng() * w, rng() * h, 1 + rng() * 1.5, 1 + rng() * 1.5);
  }
}

const SKY_FRAG = `
varying vec3 vDir; uniform vec3 sun;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*noise(p); p=p*2.03+17.; a*=.5; } return s; }
void main(){
  vec3 d=normalize(vDir); float h=max(d.y,0.);
  vec3 c=mix(vec3(.62,.76,.88),vec3(.10,.28,.62),pow(h,.55));
  float s=max(dot(d,sun),0.);
  c+=vec3(1.,.85,.6)*(pow(s,6.)*.12+pow(s,900.)*6.);
  vec2 q=d.xz/(d.y+.12)*1.25;
  float cl=smoothstep(.52,.82,fbm(q+3.)); 
  c=mix(c,mix(vec3(.80,.85,.91),vec3(1.05),fbm(q*1.7+9.)),cl*smoothstep(.02,.22,d.y)*.85);
  if(d.y<0.) c=mix(vec3(.62,.76,.88),vec3(.30,.36,.26),smoothstep(0.,.12,-d.y));
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function buildWorld(renderer) {
  const scene = new THREE.Scene(), rng = mulberry(11);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(180, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { sun: { value: SUN } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: SKY_FRAG,
  }));
  {
    const envScene = new THREE.Scene(); envScene.add(sky);
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(envScene, 0.02, 0.1, 400).texture;
    scene.environmentIntensity = 0.62;
    pm.dispose();
  }
  scene.add(sky);
  scene.fog = new THREE.Fog(0xa9c3d8, 45, 170);

  const sun = new THREE.DirectionalLight(0xfff1dc, 3.0);
  sun.position.copy(SUN).multiplyScalar(30);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 13, bottom: -13, near: 5, far: 60 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 2;
  scene.add(sun);

  const std = (color, roughness = 0.8, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
  const add = (geo, mat, x = 0, y = 0, z = 0, cast = false, recv = false) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = recv; scene.add(m); return m;
  };

  // Grass, far ground
  const grass = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#4e6b34'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { g.fillStyle = ['#46612e', '#58773a', '#617f42', '#3e5729'][i % 4]; g.fillRect(rng() * w, rng() * h, 1, 2 + rng() * 3); }
  }, { repeat: [90, 90] });
  const lawn = add(new THREE.PlaneGeometry(360, 360), std(0xffffff, 1, { map: grass }), 0, -0.03, 0);
  lawn.rotation.x = -Math.PI / 2;

  // Painted acrylic slab
  const PX = 96;
  const paint = canvasTex(SLAB_W * PX, Math.round(SLAB_L * PX), (g, w, h) => {
    const X = x => (x + SLAB_W / 2) * PX, Z = z => (z + SLAB_L / 2) * PX;
    g.fillStyle = '#3f7358'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#275f94'; g.fillRect(X(-COURT.halfW), Z(-COURT.halfL), COURT.halfW * 2 * PX, COURT.halfL * 2 * PX);
    g.fillStyle = '#4a8a9c'; g.fillRect(X(-COURT.halfW), Z(-COURT.kitchen), COURT.halfW * 2 * PX, COURT.kitchen * 2 * PX);
    for (let i = 0; i < 90; i++) {                             // soft wear and faded patches
      const x = rng() * w, y = rng() * h, r = 40 + rng() * 170, gr = g.createRadialGradient(x, y, 0, x, y, r);
      const c = rng() < 0.5 ? '255,255,255' : '0,0,0';
      gr.addColorStop(0, `rgba(${c},.035)`); gr.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    speckle(g, w, h, 60000, rng, 'rgba(0,0,0,.07)', 'rgba(255,255,255,.06)');
    g.strokeStyle = 'rgba(20,20,20,.05)'; g.lineCap = 'round';
    for (let i = 0; i < 60; i++) { const x = X((rng() - 0.5) * 5), y = Z((rng() < 0.5 ? -1 : 1) * (2 + rng() * 5.5)); g.lineWidth = 2 + rng() * 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rng() - 0.5) * 40, y + (rng() - 0.5) * 30); g.stroke(); }
  }, { aniso: 8 });
  const slab = add(new THREE.PlaneGeometry(SLAB_W, SLAB_L), std(0xffffff, 0.86, { map: paint }), 0, 0, 0, false, true);
  slab.rotation.x = -Math.PI / 2;

  // Lines sit just above the paint so they stay crisp at any distance.
  const L = COURT.line, white = std(0xf4f5f1, 0.75, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const line = (x0, x1, z0, z1) => { const m = add(new THREE.PlaneGeometry(x1 - x0, z1 - z0), white, (x0 + x1) / 2, 0.003, (z0 + z1) / 2, false, true); m.rotation.x = -Math.PI / 2; };
  const { halfW: W, halfL: H, kitchen: K } = COURT;
  for (const s of [-1, 1]) {
    line(s > 0 ? W - L : -W, s > 0 ? W : -W + L, -H, H);
    line(-W, W, s > 0 ? H - L : -H, s > 0 ? H : -H + L);
    line(-W, W, s > 0 ? K - L : -K, s > 0 ? K : -K + L);
    line(-L / 2, L / 2, s > 0 ? K : -H, s > 0 ? H : -K);
  }

  const net = buildNet(scene, std);
  buildSurroundings(scene, std, rng);

  // Highlight over the service court the player must serve into.
  const box = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.1, H - K - 0.1), new THREE.MeshBasicMaterial({ color: 0xe2f54a, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }));
  box.rotation.x = -Math.PI / 2; box.position.set(0, 0.006, -(H + K) / 2); box.visible = false; scene.add(box);

  // Where the incoming ball will bounce
  const landing = new THREE.Group(); landing.visible = false; scene.add(landing);
  const glow = new THREE.MeshBasicMaterial({ color: 0xf6ff8a, transparent: true, opacity: 0.85, depthWrite: false });
  for (const [a, b] of [[0.0, 0.07], [0.2, 0.235]]) { const m = new THREE.Mesh(new THREE.RingGeometry(a, b, 40), glow); m.rotation.x = -Math.PI / 2; landing.add(m); }

  return { scene, sun, sky, net, landing, targetBox: box };
}

function buildNet(scene, std) {
  const X = NET.postX, SEG = 32, ROW = 6;
  const mesh = canvasTex(64, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(14,16,18,1)'; g.lineWidth = 9; g.strokeRect(0, 0, w, h);
  }, { repeat: [X * 2 / 0.045, 0.85 / 0.045], aniso: 8 });
  const geo = new THREE.PlaneGeometry(X * 2, 1, SEG, ROW);
  const base = geo.attributes.position;
  for (let i = 0; i < base.count; i++) { const x = base.getX(i), k = base.getY(i) + 0.5; base.setY(i, 0.05 + k * (netHeight(x) - 0.07)); }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, std(0xffffff, 0.9, { map: mesh, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  scene.add(m);
  // Solid-ish shadow stand-in, invisible to the camera.
  const sh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ alphaMap: null, side: THREE.DoubleSide, colorWrite: false, depthWrite: false }));
  const dots = canvasTex(8, 8, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 8, 8); g.fillStyle = '#fff'; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i * 3 + j * 5) % 8 < 3) g.fillRect(i, j, 1, 1); }, { data: true, repeat: [90, 12] });
  dots.magFilter = dots.minFilter = THREE.NearestFilter; dots.generateMipmaps = false;
  sh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaMap: dots, alphaTest: 0.5, side: THREE.DoubleSide });
  sh.castShadow = true; scene.add(sh);

  const tapeMat = std(0xf6f6f2, 0.7);
  const pts = []; for (let i = 0; i <= 24; i++) { const x = -X + 2 * X * i / 24; pts.push(new THREE.Vector3(x, netHeight(x) - 0.028, 0)); }
  const tape = new THREE.Group(); scene.add(tape);
  for (let i = 0; i < 24; i++) {
    const a = pts[i], b = pts[i + 1], len = a.distanceTo(b);
    const t = new THREE.Mesh(new THREE.BoxGeometry(len + 0.002, 0.055, 0.018), tapeMat);
    t.position.copy(a).add(b).multiplyScalar(0.5); t.rotation.z = Math.atan2(b.y - a.y, b.x - a.x); t.castShadow = true; tape.add(t);
  }
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.05, netHeight(0) - 0.04, 0.012), tapeMat); strap.position.y = netHeight(0) / 2; strap.castShadow = true; scene.add(strap);
  const steel = std(0x23282c, 0.42, { metalness: 0.65 });
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(NET.postR, NET.postR, 0.95, 14), steel); p.position.set(s * X, 0.475, 0); p.castShadow = true; scene.add(p);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(NET.postR * 1.05, 14, 8), steel); cap.position.set(s * X, 0.95, 0); scene.add(cap);
  }
  // Ripple when the ball hits the net.
  let amp = 0, hx = 0, hy = 0.5, t = 0, dir = 1;
  return {
    hit(p, speed, vz) { amp = Math.min(0.12, speed * 0.011); hx = p.x; hy = p.y; t = 0; dir = vz < 0 ? -1 : 1; },
    update(dt) {
      if (amp <= 0) return;
      t += dt; const k = amp * Math.exp(-t * 4);
      if (k < 0.001) amp = 0;
      for (let i = 0; i < base.count; i++) {
        const dx = base.getX(i) - hx, dy = base.getY(i) - hy, r = Math.hypot(dx, dy * 1.3);
        const hold = Math.min(1, (0.95 - base.getY(i)) * 4);
        base.setZ(i, amp ? dir * k * hold * Math.cos(t * 22 - r * 4) * Math.exp(-r * 1.6) : 0);
      }
      base.needsUpdate = true;
    },
  };
}

function buildSurroundings(scene, std, rng) {
  const dummy = new THREE.Object3D();
  const FX = 7.4, FZ = 13.2, FH = 3.0;
  // Concrete apron between slab and grass
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(FX * 2 + 0.6, FZ * 2 + 0.6), std(0x9a9a92, 0.95)); apron.rotation.x = -Math.PI / 2; apron.position.y = -0.012; apron.receiveShadow = true; scene.add(apron);

  // Chain-link fence with windscreen on the lower part
  const link = canvasTex(64, 64, (g, w, h) => { g.strokeStyle = 'rgba(70,82,80,1)'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w / 2, 0); g.lineTo(w, h / 2); g.lineTo(w / 2, h); g.closePath(); g.stroke(); });
  link.wrapS = link.wrapT = THREE.RepeatWrapping;
  const screenTex = canvasTex(512, 128, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2f6049'); gr.addColorStop(1, '#244e3b'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 5000, rng, 'rgba(0,0,0,.12)', 'rgba(255,255,255,.04)');
    g.fillStyle = 'rgba(0,0,0,.22)'; for (let x = 0; x < w; x += 128) g.fillRect(x, 0, 3, h);
    g.fillStyle = '#1a3b2c'; g.fillRect(0, 0, w, 5); g.fillRect(0, h - 5, w, 5);
  });
  screenTex.wrapS = THREE.RepeatWrapping;
  const side = (len, x, z, ry) => {
    const lt = link.clone(); lt.repeat.set(len / 0.09, FH / 0.09); lt.needsUpdate = true;
    const f = new THREE.Mesh(new THREE.PlaneGeometry(len, FH), new THREE.MeshLambertMaterial({ map: lt, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    f.position.set(x, FH / 2, z); f.rotation.y = ry; scene.add(f);
    const st = screenTex.clone(); st.repeat.set(len / 8, 1); st.needsUpdate = true;
    const s = new THREE.Mesh(new THREE.PlaneGeometry(len, 1.75), new THREE.MeshLambertMaterial({ map: st, side: THREE.DoubleSide }));
    s.position.set(x, 0.98, z); s.rotation.y = ry; s.translateZ(0.03); scene.add(s);
  };
  side(FX * 2, 0, -FZ, 0); side(FX * 2, 0, FZ, Math.PI); side(FZ * 2, -FX, 0, Math.PI / 2); side(FZ * 2, FX, 0, -Math.PI / 2);
  const posts = []; for (let x = -FX; x <= FX + 0.01; x += FX * 2 / 5) posts.push([x, -FZ], [x, FZ]);
  for (let z = -FZ + FZ * 2 / 9; z < FZ - 0.1; z += FZ * 2 / 9) posts.push([-FX, z], [FX, z]);
  const metal = std(0x2c3a36, 0.5, { metalness: 0.5 });
  const pm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.035, FH + 0.1, 8), metal, posts.length);
  posts.forEach(([x, z], i) => { dummy.position.set(x, FH / 2, z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); pm.setMatrixAt(i, dummy.matrix); }); scene.add(pm);
  for (const [len, x, z, r] of [[FX * 2, 0, -FZ, 0], [FX * 2, 0, FZ, 0], [FZ * 2, -FX, 0, 1], [FZ * 2, FX, 0, 1]]) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, len, 6), metal); b.position.set(x, FH, z); if (r) b.rotation.x = Math.PI / 2; else b.rotation.z = Math.PI / 2; scene.add(b);
  }

  // Trees: a few leaf clumps per trunk, all instanced
  const leafGeo = new THREE.IcosahedronGeometry(1, 3), p = leafGeo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.09 * Math.sin(x * 7 + y * 5) + 0.07 * Math.sin(z * 11 - y * 8) + 0.05 * Math.sin(x * 17 + z * 13);
    p.setXYZ(i, x * k, y * k, z * k);
    leafGeo.attributes.normal.setXYZ(i, x, y, z);              // smooth, round shading
  }
  const foliage = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#8b8b8b'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const v = Math.floor(70 + rng() * 185), x = rng() * w, y = rng() * h, r = 3 + rng() * 5;
      g.fillStyle = `rgb(${v},${v},${Math.floor(v * 0.86)})`;
      for (const o of [0, w]) { g.beginPath(); g.ellipse(x - o, y, r, r * 0.45, rng() * 3, 0, 7); g.fill(); }
    }
  }, { repeat: [5, 3] });
  const trees = [];
  for (let i = 0; i < 46; i++) {
    const a = rng() * Math.PI * 2, d = 21 + rng() * 26; let x = Math.cos(a) * d * 0.85, z = Math.sin(a) * d;
    if (Math.abs(x) < 10 && Math.abs(z) < 17) z = Math.sign(z || 1) * 18;
    trees.push([x, z, 0.8 + rng() * 0.75]);
  }
  for (let i = -5; i <= 5; i++) trees.push([i * 4.2 + rng() * 2, -20 - rng() * 5, 0.85 + rng() * 0.6]);
  const PER = 5, leaves = new THREE.InstancedMesh(leafGeo, new THREE.MeshLambertMaterial({ map: foliage }), trees.length * PER);
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.11, 0.2, 3, 7), new THREE.MeshLambertMaterial({ color: 0x5b4632 }), trees.length);
  const col = new THREE.Color();
  trees.forEach(([x, z, s], i) => {
    dummy.position.set(x, 1.5 * s, z); dummy.scale.setScalar(s); dummy.rotation.set(0, rng() * 6, 0); dummy.updateMatrix(); trunks.setMatrixAt(i, dummy.matrix);
    const hue = 0.24 + rng() * 0.06;
    for (let k = 0; k < PER; k++) {
      const a = k * 2.4 + rng(), r = k ? 0.95 * s : 0;
      dummy.position.set(x + Math.cos(a) * r, (3.2 + (k ? rng() * 1.3 : 1.7)) * s, z + Math.sin(a) * r);
      dummy.scale.set((1.15 + rng() * 0.5) * s, (1 + rng() * 0.4) * s, (1.15 + rng() * 0.5) * s); dummy.rotation.set(rng() * 3, rng() * 6, 0); dummy.updateMatrix();
      leaves.setMatrixAt(i * PER + k, dummy.matrix); leaves.setColorAt(i * PER + k, col.setHSL(hue, 0.4 + rng() * 0.12, 0.27 + rng() * 0.1));
    }
  });
  scene.add(leaves, trunks);

  // Low hills on the horizon
  const hill = new THREE.MeshLambertMaterial({ color: 0x57704f });
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2 + rng() * 0.2, h = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10), hill); h.position.set(Math.cos(a) * 125, -5, Math.sin(a) * 125); h.scale.set(34 + rng() * 22, 11 + rng() * 11, 34 + rng() * 16); scene.add(h); }

  // Benches, a water cooler and light poles
  const wood = std(0x9b7447, 0.75), dark = std(0x24292d, 0.5, { metalness: 0.4 });
  const box = (w, h, d, m, x, y, z, cast = true) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = cast; b.receiveShadow = true; scene.add(b); return b; };
  for (const [x, z] of [[-6.6, -3], [-6.6, 3], [6.6, -4.4]]) {
    for (const o of [-0.13, 0, 0.13]) box(0.1, 0.035, 1.7, wood, x + o, 0.46, z);
    for (const o of [-0.7, 0.7]) box(0.34, 0.44, 0.05, dark, x, 0.22, z + o);
  }
  box(0.42, 0.5, 0.42, std(0xd8642c, 0.55), 6.6, 0.25, -2.7); box(0.44, 0.07, 0.44, std(0xf1f1ec, 0.55), 6.6, 0.53, -2.7);
  box(0.26, 0.28, 0.5, std(0x2f3a66, 0.9), -6.6, 0.62, 3.3);
  for (const [x, z] of [[-7.9, -7], [7.9, -7], [-7.9, 7], [7.9, 7]]) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 7.4, 10), metal); c.position.set(x, 3.7, z); scene.add(c);
    const h = box(0.9, 0.12, 0.4, dark, x - Math.sign(x) * 0.45, 7.4, z, false); h.rotation.z = Math.sign(x) * 0.12;
  }
}
