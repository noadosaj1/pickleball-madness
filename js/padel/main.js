// The padel test court in the browser: menus, input, sound and drawing. The play itself is in game.js.
import * as THREE from '../../lib/three.module.js';
import { PHYS } from './court.js';
import { MACHINE, PadelGame } from './game.js';
import { PadelLook } from './look.js';
import { buildRacket, buildWorld, feltBall } from './world.js';
import { BallView, PlayerView, buildMachine } from '../actors.js';
import { EYE, fovFor, mouseToPlane, planeToMouse } from '../paddle.js';
import { Sound } from '../audio.js';
import { STICK, Thumbs, rest } from '../touch.js';
import { save, settings } from '../settings.js';
import { DEFAULT, lookOf } from '../wardrobe.js';
import { clamp } from '../vec.js';

const $ = id => document.getElementById(id), canvas = $('view'), KEY = 'pickleball-madness-padel';
const opts = { ball: 'back', pace: '0.85', camera: 'auto' };
try { const s = JSON.parse(localStorage.getItem(KEY)) || {}; for (const k in opts) if (document.querySelector(`input[name=${k}][value="${s[k]}"]`)) opts[k] = s[k]; } catch { /* keep the defaults */ }
const sound = new Sound(); sound.setVolume(settings.volume);
const game = new PadelGame(onEvent), calm = matchMedia('(prefers-reduced-motion: reduce)').matches, look = new PadelLook(calm);
const view = { aspect: 1, sens: settings.sens }, thumbs = new Thumbs();

let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
catch (e) { $('boot').textContent = 'This browser could not start 3D graphics (WebGL 2).'; throw e; }
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const world = buildWorld(renderer), { scene } = world, camera = new THREE.PerspectiveCamera(72, 1, 0.05, 300);
const ballView = new BallView(scene), machine = buildMachine(scene), me = new PlayerView(scene); feltBall(ballView);
{ // The hand and colours from Customize, holding a padel racket
  const l = lookOf(settings.outfit || DEFAULT); me.equip(l); const r = buildRacket(l.paddle[0], l.paddle[1]); r.add(me.fist, me.wrist); scene.remove(me.paddle); scene.add(r); me.paddle = r;
}

// ---------- Menu ----------
let started = false, playing = false, touch = null, resumeIn = 0, soon = 0;
function panel(open) {
  playing = !open; $('shade').hidden = !open; document.body.classList.toggle('playing', playing); letGo(); mouse.jump = true;
  $('go').textContent = started ? 'Continue' : 'Start'; $('title').textContent = started ? 'Paused' : 'Padel test court';
}
for (const k in opts) for (const i of document.querySelectorAll(`input[name=${k}]`)) {
  i.checked = i.value === opts[k]; i.addEventListener('change', () => { opts[k] = i.value; try { localStorage.setItem(KEY, JSON.stringify(opts)); } catch { /* storage blocked */ } apply(k !== 'camera'); });
}
for (const i of document.querySelectorAll('input[name=hand]')) { i.checked = +i.value === settings.hand; i.addEventListener('change', () => { settings.hand = +i.value; save(); apply(false); }); }
function apply(restart) {
  game.setHand(settings.hand); thumbs.hand = settings.hand; document.body.classList.toggle('lefty', settings.hand < 0); document.body.classList.toggle('manual', opts.camera === 'hand'); look.turned = 0;
  if (restart) { started = false; $('go').textContent = 'Start'; $('title').textContent = 'Padel test court'; }
}
$('go').addEventListener('click', () => {
  sound.unlock(); if (!started) { game.start(opts.ball, +opts.pace); look.reset(); ballView.clear(); ballView.wipe(); stats(); call(''); hint(opts.ball === 'open' ? 'Swipe up to hit the ball' : 'Let it go past, then hit it off the wall', 6); } else if (game.phase === 'rally') { resumeIn = 1; call('Ready', '', 0.9); }
  started = true; panel(false);
});
const pause = () => { if (playing) panel(true); };
$('pauseBtn').addEventListener('click', pause); addEventListener('blur', pause); document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
// A swipe may start on the button too, so it never blocks the racket thumb.
$('turn').addEventListener('pointerdown', e => { e.preventDefault(); if (e.pointerType === 'touch') { $('turn').releasePointerCapture?.(e.pointerId); thumbs.down(e.pointerId, e.clientX, e.clientY, innerWidth); } turn(); });
function turn() { if (playing && opts.camera === 'hand') look.turn(game); }
let callT = 0, hintT = 0;
function call(text, cls = '', t = 1.2) { const c = $('call'); if (text) c.querySelector('strong').textContent = text; c.className = text ? `on ${cls}` : ''; callT = t; }
function hint(text, t = 1.6) { $('hint').textContent = text; hintT = t; }
function stats() { const s = game.stats; for (const [k, v] of Object.entries({ in: `${s.good}/${s.balls}`, row: s.streak, walls: s.walls })) $(`s-${k}`).textContent = v; }

// ---------- Input, as in the pickleball game ----------
const keys = new Set(), mouse = { x: 0.2, y: -0.3, jump: true };
const MOVE = { KeyW: 'w', ArrowUp: 'w', KeyA: 'a', ArrowLeft: 'a', KeyS: 's', ArrowDown: 's', KeyD: 'd', ArrowRight: 'd' };
function letGo() { keys.clear(); thumbs.reset(); }
function useTouch(on) { if (touch === on) return; touch = on; letGo(); mouse.jump = true; document.body.classList.toggle('touch', on); }
addEventListener('keydown', e => {
  sound.unlock(); if (e.key === 'Escape') { e.preventDefault(); if (!e.repeat) { if (playing) pause(); else if (started) $('go').click(); } return; }
  if (!playing || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.code === 'Space' || e.code === 'KeyQ') { e.preventDefault(); if (!e.repeat) turn(); }
  const k = MOVE[e.code]; if (k) { keys.add(k); e.preventDefault(); }
});
addEventListener('keyup', e => { keys.delete(MOVE[e.code]); if (e.key === 'Meta') keys.clear(); });
function onMove(e) {
  if (e.pointerType === 'touch') { thumbs.drag(e.pointerId, e.clientX, e.clientY); return; }
  useTouch(false); mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = 1 - e.clientY / innerHeight * 2;
}
addEventListener('pointermove', onMove);
addEventListener('pointerdown', e => { sound.unlock(); if (e.pointerType !== 'touch') { onMove(e); return; } useTouch(true); if (playing && e.target === canvas) thumbs.down(e.pointerId, e.clientX, e.clientY, innerWidth); });
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { sound.unlock(); if (e.pointerType === 'touch') thumbs.up(e.pointerId); });
document.documentElement.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') mouse.jump = true; });
document.documentElement.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') { onMove(e); mouse.jump = true; } });
for (const t of ['contextmenu', 'gesturestart', 'dragstart', 'selectstart']) document.addEventListener(t, e => e.preventDefault());

// ---------- What happens on court ----------
function onEvent(type, d) {
  const pan = d.p ? d.p.x / 4 : 0, far = d.p && d.p.z < 0;
  if (type === 'feed') { sound.machine(); ballView.clear(); }
  else if (type === 'hit') {
    // A soft foam core: a lower, rounder sound than a pickleball paddle.
    sound.paddle(d.speed * 0.6, 0.9, 0, pan, false); if (sound.ok) sound.tone(190, 120, 0.09, 0.3, pan);
    me.face = d.n; me.turn = 1; hint(d.timing ? (d.timing > 0 ? 'A little early' : 'A little late') : 'Good timing');
  } else if (type === 'bounce') { sound.bounce(d.speed * 0.8, pan, far); if (d.speed > 1) ballView.mark(d.p); }
  else if (type === 'wall') {
    const k = clamp(d.speed / 16, 0.1, 1) * (far ? 0.45 : 1); if (!sound.ok) return;
    if (d.kind === 'glass') { sound.tone(310, 240, 0.1, 0.5 * k, pan); sound.tone(1250, 1180, 0.05, 0.12 * k, pan, 'triangle'); } else { sound.burst(3200, 2.5, 0.2, 0.45 * k, pan); sound.tone(520, 500, 0.24, 0.1 * k, pan, 'triangle'); }
  } else if (type === 'net') sound.net(d.speed, pan); else if (type === 'cord') sound.cord(d.speed, pan);
  else if (type === 'result') { stats(); call(d.msg, d.good ? 'good' : 'bad'); sound.chime(d.good); }
}

// ---------- Frame loop ----------
const input = { move: { x: 0, z: 0 }, target: { x: 0.3, y: 0.7 } }, from = { x: 0.3, y: 0.7 };
let last = performance.now(), acc = 0, clock = 0, tick = 0, ratio = Math.min(devicePixelRatio || 1, 1.75), slow = 0, frames = 0, spent = 0;
function resize() { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); view.aspect = camera.aspect = innerWidth / innerHeight; camera.fov = fovFor(view.aspect) * 180 / Math.PI; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
function adapt(ms) {                                          // draw fewer pixels when the device cannot keep up
  if (ms > 100) return; frames++; spent += ms; if (frames < 60) return;
  slow = spent / frames > 19.5 ? slow + 1 : 0; frames = spent = 0; if (slow >= 2 && ratio > 0.8) { ratio = Math.max(0.8, ratio * 0.85); slow = 0; resize(); }
}
function simulate(dt) {
  if (touch) {
    const d = thumbs.take(); mouse.x += d.x / innerWidth * 2.5; mouse.y -= d.y / innerHeight * 2.5;
    const at = rest(mouseToPlane(mouse.x, mouse.y, view), thumbs, dt, false), m = planeToMouse(at.x, at.y, view); mouse.x = m.mx; mouse.y = m.my;
  }
  const aim = mouseToPlane(mouse.x, mouse.y, view);
  if (mouse.jump || resumeIn > 0) { mouse.jump = false; game.paddle.jump(aim.x, aim.y); from.x = aim.x; from.y = aim.y; }
  if (resumeIn > 0) { resumeIn -= dt; return; }
  let x = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0), z = (keys.has('s') ? 1 : 0) - (keys.has('w') ? 1 : 0); if (touch) ({ x, z } = thumbs.move);
  input.move.x = x; input.move.z = z;                          // up is always towards the net, wherever you look
  acc = Math.min(acc + dt, 0.07); const n = Math.floor(acc / PHYS.dt); acc -= n * PHYS.dt;
  for (let i = 1; i <= n; i++) {
    input.target.x = from.x + (aim.x - from.x) * i / n; input.target.y = from.y + (aim.y - from.y) * i / n; game.step(input);
    if (++tick % 3 === 0 && game.ballOn) ballView.record(game.ball.p);
  }
  if (n) { from.x = aim.x; from.y = aim.y; }
}
// An arrow for the way to walk, above the joystick, shown until you are close enough to the best place.
function walk(on) {
  const el = $('step'), dx = on && game.spot ? game.stand.x - game.player.x : 0, dz = on && game.spot ? game.stand.z - game.player.z : 0, far = Math.hypot(dx, dz) > 0.35; el.classList.toggle('on', far && playing); if (!far) return;
  const a = Math.atan2(dx, -dz), turn = `rotate(${a}rad)`, s = $('stick');
  if (touch) { const r = s.getBoundingClientRect(); el.style.cssText = `margin:0;bottom:auto;left:${r.left + r.width / 2 - 17}px;top:${r.top - 46}px;transform:${turn}`; } else el.style.cssText = `transform:${turn}`;
}
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
function frame(now) {
  requestAnimationFrame(frame);
  const ms = now - last, dt = Math.min(ms / 1000, 0.1); last = now; if (playing) { clock += dt; adapt(ms); simulate(dt); }
  const p = game.player, b = game.ball.p, run = playing && !(resumeIn > 0) ? dt : 0;
  if ((callT -= run) < 0) call(''); if ((hintT -= run) < 0) hint('');
  if (started) {
    camera.position.set(p.x, EYE.y, p.z + EYE.back); if (run) look.update(run, game, opts.camera === 'auto');
    // Near the back glass the head stays inside the court.
    camera.position.z = Math.min(camera.position.z, 9.85); camera.rotation.set(look.pitch, look.yaw, 0, 'YXZ');
  } else { camera.position.set(2.2, 2.5, 9.2); camera.lookAt(-1.2, 0.7, 0); }
  camera.updateMatrixWorld();
  let fade = 1;
  if (game.live && b.z < game.paddle.pose.p.z) { tmp.set(b.x, b.y, b.z).project(camera); tmp2.copy(game.paddle.pose.p).project(camera); if (Math.hypot((tmp.x - tmp2.x) * view.aspect, tmp.y - tmp2.y) < 0.24) fade = 0.42; }
  me.visible = started; if (started) me.update(game.paddle.pose, p, settings.hand, fade, run);
  machine.position.set(game.machineX, 0, MACHINE.z - 0.35);
  const on = started && game.live, grow = (g, t) => g.children[1].scale.setScalar(1 + 1.4 * clamp(t - game.clock, 0, 1));
  world.landing.visible = on && !!game.landing; if (world.landing.visible) { world.landing.position.set(game.landing.x, 0.008, game.landing.z); grow(world.landing, game.landing.t); }
  const w = on && game.wallAt && game.wallAt.t > game.clock ? game.wallAt : null; world.wall.visible = !!w;
  if (w) { world.wall.position.set(w.p.x + w.n.x * 0.01, w.p.y, w.p.z + w.n.z * 0.01); world.wall.rotation.y = w.n.x ? Math.PI / 2 : 0; grow(world.wall, w.t); }
  world.stand.visible = on && !!game.spot; if (world.stand.visible) world.stand.position.set(game.stand.x, 0.006, game.stand.z);
  if (touch) {
    const s = thumbs.stick, el = $('stick'); el.classList.toggle('on', !!s); el.style.cssText = s ? `left:${s.x - 62}px;top:${s.y - 62}px;right:auto;bottom:auto` : ''; el.firstElementChild.style.transform = s ? `translate(${thumbs.move.x * STICK}px,${thumbs.move.z * STICK}px)` : ''; $('swipe').classList.toggle('on', !!thumbs.aim);
  }
  walk(on);
  if (opts.camera === 'hand') { $('turn').classList.toggle('on', !!look.turned); $('turn').classList.toggle('now', !!w && !look.turned && w.p.z > p.z - 2); }
  ballView.update(game.ball, started && game.ballOn, camera, run); renderer.render(scene, camera);
}
useTouch(matchMedia('(hover: none) and (pointer: coarse)').matches); apply(false); panel(true);
requestAnimationFrame(t => { last = t; frame(t); $('boot').classList.add('done'); });
window.padel = { game, look, camera, renderer, thumbs, opts, me };          // for automated browser tests
