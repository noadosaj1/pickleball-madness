// The backdrop of Customize: the player on their own in front of turning rays, with their name behind them.
import * as THREE from '../lib/three.module.js';
import { canvasTex } from './world.js';

const FOV = 30, TALL = 1.98, MIDDLE = 0.92;                   // metres to fit, hat and racket included, and where their middle is
const flat = (color, opacity) => new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false, toneMapped: false, fog: false });
function wedges(from, to, radius = 60) {
  const pos = [], r = Math.PI / 180;
  for (let a = 0; a < 360; a += 20) pos.push(0, 0, 0, Math.cos((a + from) * r) * radius, Math.sin((a + from) * r) * radius, 0, Math.cos((a + to) * r) * radius, Math.sin((a + to) * r) * radius, 0);
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
}

export class Studio {
  constructor() {
    const s = this.scene = new THREE.Scene(); s.background = new THREE.Color();
    s.add(new THREE.HemisphereLight(0xdfeaff, 0x7d7784, 1.4));
    for (const [c, i, x, y, z] of [[0xfff3e2, 3, 1.4, 2.6, 2.6], [0xffffff, 0.7, -0.6, 0.2, 3], [0xffffff, 3, -2.2, 1.9, -1.8], [0xffffff, 3, 2.2, 1.9, -1.8]]) { const l = new THREE.DirectionalLight(c, i); l.position.set(x, y, z); s.add(l); }
    this.rays = new THREE.Group(); this.rays.position.set(0, 1.2, -6); s.add(this.rays);
    this.rays.add(new THREE.Mesh(wedges(0, 4), flat(0xffffff, 0.09)), new THREE.Mesh(wedges(11, 15), flat(0x000000, 0.13))); for (const m of this.rays.children) m.frustumCulled = false;
    this.name = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), flat(0xffffff, 0.2)); this.name.position.set(0, 1.42, -1.2); s.add(this.name);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(1, 40), flat(0x050c18, 0.45)); floor.rotation.x = -Math.PI / 2; floor.position.y = 0.002; floor.scale.set(0.52, 0.34, 1); s.add(floor);
  }
  color(css) { this.scene.background.set(css); }
  call(text) {
    text = text.toUpperCase(); if (text === this.text) return; this.text = text;
    const font = 'italic 900 200px "Avenir Next Condensed","Arial Narrow","Roboto Condensed","Helvetica Neue",Arial,sans-serif', c = document.createElement('canvas').getContext('2d'); c.font = font;
    const w = Math.ceil(c.measureText(text).width) + 50, old = this.name.material.map; if (old) old.dispose();
    this.wide = w / 180; this.name.material.map = canvasTex(w, 180, x => { x.font = font; x.fillStyle = '#fff'; x.textAlign = 'center'; x.fillText(text, w / 2, 163); }); this.name.material.needsUpdate = true;
  }
  turn(dt) { this.rays.rotation.z += dt * 0.08; }
  // Points the camera so that the figure fills the part of the screen that is free: { x, y, w, h } in pixels.
  frame(camera, free, W, H) {
    const k = 2 * Math.tan(FOV * Math.PI / 360), scale = Math.min(free.h / TALL, free.w / 1.25), d = H / (scale * k);     // scale: pixels per metre
    camera.fov = FOV; camera.position.set(0, MIDDLE + d * 0.06, d); camera.lookAt(0, MIDDLE, 0);
    camera.setViewOffset(W, H, W / 2 - free.x - free.w / 2, H / 2 - free.y - free.h / 2, W, H); camera.updateMatrixWorld();
    const far = (d + 1.2) / d, w = Math.min(free.w * 0.94 / scale * far, 1.15 * this.wide); this.name.scale.set(w, w / this.wide, 1);
  }
}
