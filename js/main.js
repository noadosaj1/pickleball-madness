import * as THREE from '../lib/three.module.js';
import { COURT, PHYS } from './constants.js';
import { clamp } from './vec.js';
import { Game } from './game.js';
import { LEVELS } from './ai.js';
import { EYE, fovFor, mouseToPlane, planeToMouse } from './paddle.js';
import { buildWorld } from './world.js';
import { BallView, Opponent, PlayerBody, PlayerView, buildMachine } from './actors.js';
import { Sound } from './audio.js';
import { Look } from './look.js';
import { Recorder, Replay, shotCam } from './replay.js';
import { LENGTHS } from './rules.js';
import { RIVALS } from './ladder.js';
import { UI } from './ui.js';
import { Tutorial } from './tutorial.js';
import { STICK, Thumbs, rest } from './touch.js';
import { save, settings } from './settings.js';
import { NEWS, lastSeen, markSeen, unseen } from './news.js';

const canvas = document.getElementById('view');
const ui = new UI(go);
const sound = new Sound(); sound.setVolume(settings.volume);
const game = new Game(onEvent);
game.setHand(settings.hand);

let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
catch (e) { ui.failed('This browser could not start 3D graphics (WebGL 2).'); throw e; }
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;

const world = buildWorld(renderer), { scene } = world;
const camera = new THREE.PerspectiveCamera(72, 1, 0.05, 400);
const me = new PlayerView(scene), ballView = new BallView(scene), rival = new Opponent(scene), body = new PlayerBody(scene), machine = buildMachine(scene);
machine.visible = false;

// ---------- State ----------
let kind = null;                    // 'match' | 'practice' | 'tutorial' while a session exists
let tutorial = null, practiceOpts = null, settingsFrom = 'menu', lastSpeed = 0, resumeIn = 0;
const playing = () => kind && !ui.shown;
const tape = new Recorder();
let replay = null, taped = 0;        // set while a winning shot is shown again
let foe = null;                      // the ladder rival of this match, or null in a normal one
const view = { aspect: 1, sens: settings.sens };
const thumbs = new Thumbs(); thumbs.hand = settings.hand;
let touch = null;                    // true while playing with fingers, false with mouse and keys

function go(cmd) {
  sound.unlock();
  if (cmd === 'match') { if (foe === null) begin('match'); else meet(foe); }
  else if (cmd === 'ladder') openLadder();
  else if (/^boss\d$/.test(cmd)) { if (+cmd[4] <= settings.ladder) meet(+cmd[4]); }
  else if (cmd === 'vsSkip') ui.vsEnd();
  else if (cmd === 'rival') { foe = null; ui.level(settings.level); ui.panel('rival'); }
  else if (Object.hasOwn(LEVELS, cmd)) { settings.level = cmd; save(); begin('match'); }
  else if (cmd === 'tutorial') begin('tutorial');
  else if (cmd === 'practice') ui.panel('practice');
  else if (cmd === 'startPractice') { practiceOpts = ui.practiceOptions(); begin('practice'); }
  else if (cmd === 'settings') { settingsFrom = ui.shown; ui.panel('settings'); }
  else if (cmd === 'back') ui.panel(ui.shown === 'settings' ? settingsFrom : 'menu');
  else if (cmd === 'pause') pause();
  else if (cmd === 'resume') resume();
  else if (cmd === 'restart') begin(kind);
  else if (cmd === 'skip') { if (replay && playing()) endReplay(); }
  else if (cmd === 'coachNext') { if (tutorial && playing()) tutorial.next(); }
  else if (cmd === 'news') ui.news(NEWS.slice(0, 3));
  else if (cmd === 'newsClose') { ui.news(null); markSeen(); }
  else if (cmd === 'menu') toMenu();
}
// ---------- Boss ladder ----------
const YOU = '#1f66c9', pic = name => `./img/${name}.webp`;
function openLadder() {
  toMenu(); new Image().src = pic(settings.hand < 0 ? 'you-left' : 'you');      // ready before the VS screen needs it
  ui.ladder(RIVALS, settings.ladder, RIVALS.map(r => pic(r.id))); ui.panel('ladder');
}
function meet(i) {
  const r = RIVALS[i]; foe = i; begin('match'); ui.panel('vs'); sound.whoosh();
  ui.vs({ you: { name: 'You', tag: 'Challenger', line: settings.ladder ? `${settings.ladder} of ${RIVALS.length} beaten` : 'First climb', pic: pic(settings.hand < 0 ? 'you-left' : 'you'), color: YOU },
    foe: { name: r.name, tag: `Rival ${i + 1} of ${RIVALS.length}`, line: r.title, pic: pic(r.id), color: r.color }, match: r.sets > 1 ? `Best of ${r.sets} sets` : 'One set to 11' },
  () => sound.slam(), () => { ui.panel(null); letGo(); mouse.jump = true; if (document.hidden) pause(); });
}
function ending(win) {
  if (foe === null) return { title: win ? `You beat the ${settings.level} rival` : `The ${settings.level} rival wins`, go: 'match', label: 'Play again' };
  const r = RIVALS[foe], next = RIVALS[foe + 1];
  if (!win) return { title: `${r.name} wins`, note: 'Have another go. Your place on the ladder is safe.', go: 'match', label: 'Try again', ladder: true };
  const fresh = foe >= settings.ladder; settings.ladder = Math.max(settings.ladder, foe + 1); save();
  if (!next) return { title: 'You are the champion', note: `You beat ${r.name} and finished the ladder.`, go: 'match', label: 'Play again', ladder: true };
  return { title: `You beat ${r.name}`, note: fresh ? `${next.name}, ${next.title.toLowerCase()}, is waiting for you.` : '', go: `boss${foe + 1}`, label: `Play ${next.name}`, ladder: true };
}
function toMenu() {
  foe = null; ui.vsStop(); rival.dress();
  closeReplay(); kind = null; tutorial = null; game.stop(); game.ai.x = 0.4; game.ai.z = -4.4; game.ai.place(0.4, -4.4);
  rival.visible = true; machine.visible = false; me.visible = false; ui.mode(null); ui.panel('menu');
}
function begin(k) {
  if (k !== 'match') foe = null;
  closeReplay(); ui.vsStop(); kind = k; tutorial = null; lastSpeed = 0; resumeIn = 0; letGo(); mouse.jump = true;
  ui.mode(k); ui.panel(null); ballView.clear(); look.reset();
  rival.visible = k === 'match'; me.visible = true;
  if (k === 'match') { 
    const r = foe === null ? null : RIVALS[foe];
    rival.dress(r ? r.look : {}); ui.foe(r ? r.name : 'Rival');
    game.ai.level = r ? r.ai : LEVELS[settings.level]; game.startMatch('player', r ? r.sets : LENGTHS[settings.length]); ui.score(game.match); }
  else if (k === 'practice') {
    if (practiceOpts.type === 'serve') game.startDrill('serve', { sx: 1, alternate: true }); else game.startDrill('feed', practiceOpts);
    ui.drill(game.stats, 0);
  } else { tutorial = new Tutorial(game, touch, { coach: (...a) => ui.coach(...a), cheer: () => { ui.call('Nice', '', 'good', 0.9); sound.chime(true); } }, toMenu); tutorial.next(); }
}
// The game stands still during a replay and goes on with the next point after it.
function startReplay() {
  replay = new Replay(tape); taped = 0; ballView.clear(); ballView.wipe(); ui.replay(true);
  const s = replay.at(0); body.update(s.player, settings.hand, 1, s.ball.p); rival.update(s.ai, 1, false, s.ball.p);
  body.visible = true; me.visible = false; zoom();
}
function closeReplay() {
  tape.clear(); if (!replay) return;
  replay = null; zoom(); body.visible = false; me.visible = true; ballView.clear(); ballView.wipe(); ui.replay(false);
}
function endReplay() { closeReplay(); letGo(); mouse.jump = true; acc = 0; game.next(); }
function pause() { if (playing()) { ui.panel('paused'); letGo(); } }
function resume() {
  if (ui.shown !== 'paused') return;
  ui.panel(null); letGo(); mouse.jump = true;
  if (game.phase === 'rally') { resumeIn = 1; ui.call('Ready', '', '', 0.9); }
}

// ---------- Input ----------
const keys = new Set(), mouse = { x: 0.2, y: -0.3, jump: true };
const MOVE = { KeyW: 'w', ArrowUp: 'w', KeyA: 'a', ArrowLeft: 'a', KeyS: 's', ArrowDown: 's', KeyD: 'd', ArrowRight: 'd' };
const keyOf = e => MOVE[e.code] || (/^[wasd]$/i.test(e.key || '') ? e.key.toLowerCase() : null);
addEventListener('keydown', e => {
  sound.unlock();
  if (e.code === 'Escape' || e.key === 'Escape') {
    e.preventDefault(); if (e.repeat) return;
    if (ui.newsOpen) go('newsClose');
    else if (playing()) pause(); else if (ui.shown === 'paused') resume(); else if (ui.shown === 'settings' || ui.shown === 'practice' || ui.shown === 'rival' || ui.shown === 'ladder') go('back'); else if (ui.shown === 'vs') ui.vsEnd();
    return;
  }
  if (ui.shown === 'vs' && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); if (!e.repeat) ui.vsEnd(); return; }
  if (!playing() || e.metaKey || e.ctrlKey || e.altKey) return;
  if (replay && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); if (!e.repeat) go('skip'); return; }
  const k = keyOf(e);
  if (k) { keys.add(k); e.preventDefault(); }
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat && tutorial) tutorial.next(); }
});
addEventListener('keyup', e => { const k = keyOf(e); if (k) keys.delete(k); if (e.key === 'Meta') keys.clear(); });
function letGo() { keys.clear(); thumbs.reset(); }
// Whatever was used last decides which controls are shown, so a tablet with a mouse works both ways.
function useTouch(on) {
  if (touch === on) return;
  touch = on; letGo(); mouse.jump = true; ui.controls(touch, settings.hand);
  if (tutorial) { tutorial.touch = touch; if (tutorial.step) tutorial.relabel(); }
}
function onMove(e) {
  if (e.pointerType === 'touch') { thumbs.drag(e.pointerId, e.clientX, e.clientY); return; }
  useTouch(false);
  mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = 1 - e.clientY / innerHeight * 2;
}
addEventListener('pointermove', onMove);
addEventListener('pointerdown', e => {
  sound.unlock();
  if (e.pointerType !== 'touch') { onMove(e); return; }
  useTouch(true);
  if (playing() && e.target === canvas) thumbs.down(e.pointerId, e.clientX, e.clientY, innerWidth);
});
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { sound.unlock(); if (e.pointerType === 'touch') thumbs.up(e.pointerId); });
// Coming back into the window must not count as one enormous swing.
document.documentElement.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') mouse.jump = true; });
document.documentElement.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') { onMove(e); mouse.jump = true; } });
for (const t of ['contextmenu', 'gesturestart', 'dragstart', 'selectstart']) document.addEventListener(t, e => e.preventDefault());
addEventListener('blur', () => { letGo(); pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

ui.bindSettings(settings, what => {
  if (what === 'sens') view.sens = settings.sens;
  if (what === 'volume') sound.setVolume(settings.volume);
  if (what === 'volumeDone') { sound.unlock(); sound.paddle(14, 0, 0, 0, false); }
  if (what === 'hand') { game.setHand(settings.hand); thumbs.hand = settings.hand; ui.controls(touch, settings.hand); }
  save();
});

// ---------- Game events ----------
const called = s => s === 'player' ? 'you' : foe === null ? 'rival' : RIVALS[foe].name;
function onEvent(type, d) {
  if (kind === 'match') tape.event(type, d);
  effects(type, d);
  if (type === 'hit') {
    if (d.who === 'player') lastSpeed = Math.hypot(d.out.x, d.out.y, d.out.z);
    if (d.swing) { me.face = d.n; me.turn = 1; }
    if (kind === 'practice' && d.swing) ui.hint(d.timing ? (d.timing > 0 ? 'A little early' : 'A little late') : 'Good timing'); else ui.hint('');
  } else if (type === 'feed') { sound.machine(); ballView.clear(); }
  else if (type === 'setup') { ballView.clear(); if (game.match) ui.score(game.match); }
  else if (type === 'serve') onServe(d.who);
  else if (type === 'result') onResult(d);
  else if (type === 'matchEnd') {
    const win = d.winner === 'player'; ui.over(win, d, ending(win)); ui.mode('match'); ui.panel('over'); kind = null; sound.fanfare(win);
  }
}
// What a hit or a bounce sounds and looks like, in play and in a replay.
function effects(type, d) {
  const pan = d.p ? d.p.x / 4 : 0, far = d.p && d.p.z < 0;
  if (type === 'hit') sound.paddle(d.speed, d.q, d.edge, pan, d.who === 'ai');
  else if (type === 'bounce') { sound.bounce(d.speed, pan, far); if (d.speed > 1) ballView.mark(d.p); }
  else if (type === 'net') { sound.net(d.speed, pan); world.net.hit(d.p, d.speed, -d.p.z); }
  else if (type === 'cord') { sound.cord(d.speed, pan); world.net.hit(d.p, d.speed * 0.6, -d.p.z); }
}
function onServe(who) {
  ballView.clear();
  const m = game.match;
  if (m) {
    const theirs = foe === null ? 'Rival' : called('ai'), mp = m.matchPoint, sp = m.setPoint, s = m.score, fresh = m.best > 1 && !s.player && !s.ai;
    ui.call(`${s[m.server]} – ${s[m.server === 'player' ? 'ai' : 'player']}`, mp ? `Match point, ${called(mp)}` : sp ? `Set point, ${called(sp)}`
      : (fresh ? `Set ${m.past.length + 1}. ` : '') + (who === 'player' ? 'Your serve' : `${theirs} serves`), '', 1.3);
  }
  if (who === 'player' && kind !== 'tutorial') ui.hint('Swipe up through the ball. Tilt the swipe left or right to aim');
  else ui.hint('');
}
function onResult(d) {
  const mine = d.winner === 'player';
  if (kind === 'match') {
    ui.score(game.match); const n = called(d.winner);
    const what = { point: `Point, ${n}`, set: `Set, ${n}. ${d.score.player} – ${d.score.ai}`, match: `Game and match, ${n}`, sideout: mine ? 'Side out, your serve' : `Side out, ${n} serves` }[d.outcome];
    const winner = d.code === 'double-bounce';
    ui.call(winner ? (mine ? 'Winner!' : 'Bounced twice') : d.msg, winner ? what : `${mine ? `${foe === null ? 'Rival' : called('ai')}'s fault` : 'Your fault'}. ${what}`, mine ? 'good' : 'bad', 2.2);
  } else {
    if (kind === 'practice') ui.drill(game.stats, lastSpeed);
    ui.call(d.code === 'double-bounce' ? 'Missed' : d.msg, '', mine ? 'good' : 'bad', 1.1);
    if (tutorial) tutorial.onResult(d);
  }
  sound.chime(mine);
}

// ---------- Frame loop ----------
const look = new Look();
const input = { move: { x: 0, z: 0 }, target: { x: 0.3, y: 0.7 } };
const from = { x: 0.3, y: 0.7 };
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
let last = performance.now(), acc = 0, clock = 0, trailTick = 0, ratio = Math.min(devicePixelRatio || 1, 1.75), slow = 0, frames = 0, spent = 0;

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
  view.aspect = camera.aspect = w / h; zoom();
}
// A replay is filmed from further away, so it zooms in and shows a slightly larger ball.
function zoom() {
  camera.fov = fovFor(view.aspect) * 180 / Math.PI * (replay ? 0.72 : 1); camera.updateProjectionMatrix();
  ballView.mesh.scale.setScalar(replay ? 1.6 : 1);
}
addEventListener('resize', resize);
resize();

// If the device cannot hold the frame rate, draw fewer pixels.
function adapt(ms) {
  if (ms > 100) return;
  frames++; spent += ms;
  if (frames < 60) return;
  const avg = spent / frames; frames = spent = 0;
  slow = avg > 19.5 ? slow + 1 : 0;
  if (slow >= 2 && ratio > 0.8) { ratio = Math.max(0.8, ratio * 0.85); slow = 0; resize(); }
}

// The paddle moves with the thumb, not to it: the thumb can be anywhere on its side.
function thumbAim(dt) {
  const d = thumbs.take(), gain = 1.25;
  mouse.x += d.x / innerWidth * 2 * gain; mouse.y -= d.y / innerHeight * 2 * gain;
  const at = rest(mouseToPlane(mouse.x, mouse.y, view), thumbs, dt, game.phase === 'serve' || game.phase === 'setup');
  const m = planeToMouse(at.x, at.y, view); mouse.x = m.mx; mouse.y = m.my;       // never further than the paddle can go
}

function simulate(dt) {
  if (touch) thumbAim(dt);
  const aim = mouseToPlane(mouse.x, mouse.y, view);
  if (mouse.jump) { mouse.jump = false; game.paddle.jump(aim.x, aim.y); from.x = aim.x; from.y = aim.y; }
  if (resumeIn > 0) { resumeIn -= dt; from.x = aim.x; from.y = aim.y; game.paddle.jump(aim.x, aim.y); return; }
  input.move.x = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0);
  input.move.z = (keys.has('s') ? 1 : 0) - (keys.has('w') ? 1 : 0);
  if (touch) { input.move.x = thumbs.move.x; input.move.z = thumbs.move.z; }
  if (tutorial) tutorial.update(dt, input);
  acc = Math.min(acc + dt, 0.07);                         // after a long stall, slow down rather than jump
  const n = Math.floor(acc / PHYS.dt); acc -= n * PHYS.dt;
  for (let i = 1; i <= n; i++) {
    // Spread the mouse movement of this frame over its physics steps.
    input.target.x = from.x + (aim.x - from.x) * i / n; input.target.y = from.y + (aim.y - from.y) * i / n;
    game.step(input);
    if (kind === 'match') {
      tape.step(game);
      if (tape.ready && settings.replay && game.phase === 'dead' && game.t > 1.3) { startReplay(); return; }
    }
    if (++trailTick % 3 === 0 && (game.phase === 'rally' || game.phase === 'dead')) ballView.record(game.ball.p);
    if (!playing()) break;
  }
  if (n) { from.x = aim.x; from.y = aim.y; }
}

function playReplay(dt) {
  if (replay.done) { endReplay(); return; }
  for (const e of replay.advance(dt)) effects(e.type, e.d);
  const every = 3 * PHYS.dt;                                // the trail keeps its length in slow motion
  for (; taped + every <= replay.t; taped += every) ballView.record(replay.at(taped + every).ball.p);
}

const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
function frame(now) {
  requestAnimationFrame(frame);
  const ms = now - last; last = now;
  const dt = Math.min(ms / 1000, 0.1); clock += dt;
  if (playing()) { adapt(ms); if (replay) playReplay(dt); else simulate(dt); if (touch) ui.thumbs(thumbs, STICK); }

  const sdt = replay && playing() ? dt * replay.speed(replay.t) : 0, was = replay && replay.at(replay.t);
  if (replay) {
    const c = shotCam(replay, replay.t, reduced);
    camera.position.copy(c.eye); camera.lookAt(c.look.x, c.look.y, c.look.z); camera.updateMatrixWorld();
    if (sdt) body.update(was.player, settings.hand, sdt, was.ball.p);
  } else if (kind || ui.shown === 'over') {
    const p = game.player, b = game.ball;
    camera.position.set(p.x, EYE.y, p.z + EYE.back);
    if (playing()) look.update(resumeIn > 0 ? 0 : dt, game, settings.look, settings.head);
    camera.rotation.set(look.pitch, look.yaw, 0, 'YXZ'); camera.updateMatrixWorld();
    // Let the ball show through the paddle when the paddle covers it.
    let fade = 1;
    if (game.phase === 'rally' && b.p.z < game.paddle.pose.p.z) {
      tmp.set(b.p.x, b.p.y, b.p.z).project(camera); tmp2.copy(game.paddle.pose.p).project(camera);
      if (Math.hypot((tmp.x - tmp2.x) * view.aspect, tmp.y - tmp2.y) < 0.24) fade = 0.42;
    }
    me.update(game.paddle.pose, p, settings.hand, fade, dt);
  } else {
    const a = reduced ? 0.5 : 0.5 + Math.sin(clock * 0.07) * 0.45;
    camera.position.set(Math.sin(a) * 8.2, 2.5, Math.cos(a) * 9.6); camera.lookAt(-1.1, 0.75, -0.6); camera.updateMatrixWorld();
  }
  if (rival.g.visible) {
    if (!kind) game.ai.pose = game.ai.readyPose();
    if (replay) { if (sdt) rival.update(was.ai, sdt, false, was.ball.p); }
    else if (ui.shown !== 'paused' && ui.shown !== 'settings') rival.update(game.ai, dt, game.phase === 'aiServe', game.ballOn ? game.ball.p : camera.position);
  }
  machine.visible = game.mode === 'drill' && game.drill.kind === 'feed';
  const t = world.targetBox; t.visible = game.phase === 'serve';
  if (t.visible) { t.position.x = -game.sx * COURT.halfW / 2; t.material.opacity = reduced ? 0.32 : 0.32 + Math.sin(clock * 3.2) * 0.07; }
  const ld = game.landing; world.landing.visible = !!ld && !!kind && !replay;
  if (world.landing.visible) {                              // the outer ring closes in as the ball comes down
    world.landing.position.set(ld.x, 0.008, ld.z); world.landing.children[1].scale.setScalar(1 + 1.4 * clamp(ld.at - game.clock, 0, 1));
  }
  world.net.update(dt);
  if (replay) ballView.update(was.ball, true, camera, sdt);
  else ballView.update(game.ball, game.ballOn, camera, playing() && !(resumeIn > 0) ? dt : 0);
  renderer.render(scene, camera);
}

useTouch(matchMedia('(hover: none) and (pointer: coarse)').matches);
toMenu();
requestAnimationFrame(t => { last = t; frame(t); ui.booted(); ui.news(unseen(lastSeen())); });
// Handy for automated browser tests.
window.pickleball = { game, ui, view, renderer, camera, look, thumbs, tape, get replay() { return replay; }, begin, get foe() { return foe; }, get mouse() { return mouse; }, get touch() { return touch; } };
