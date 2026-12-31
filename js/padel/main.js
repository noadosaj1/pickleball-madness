// Padel in the browser: menus, input, sound and drawing. The play itself is in game.js and match.js.
import * as THREE from '../../lib/three.module.js';
import { COURT, PHYS, setCourt } from './court.js';
import { MACHINE } from './game.js';
import { PadelMatch } from './match.js';
import { MATES, locked, mateStyle, person, rivals } from './cast.js';
import { PadelLook } from './look.js';
import { buildRacket, buildWorld, feltBall } from './world.js';
import { BallView, Opponent, PlayerBody, PlayerView, buildMachine, scrap } from '../actors.js';
import { UI } from '../ui.js';
import { portraits } from '../portraits.js';
import { EYE, fovFor, mouseToPlane, planeToMouse } from '../paddle.js';
import { Sound } from '../audio.js';
import { STICK, Thumbs, rest } from '../touch.js';
import { save, settings } from '../settings.js';
import { DEFAULT, lookOf } from '../wardrobe.js';
import { clamp } from '../vec.js';

const $ = id => document.getElementById(id), canvas = $('view'), KEY = 'pickleball-madness-padel';
const opts = { ball: 'back', pace: '0.85', camera: 'auto', size: 'singles', length: 'blitz', mate: 'brick' }; let level = 'easy', beaten = [];
$('mates').insertAdjacentHTML('beforeend', Object.keys(MATES).map(id => { const m = person(id); return `<label><input type="radio" name="mate" value="${id}"><span><img src="./img/${id}.webp" alt="" style="--c:${m.color}"><i><b>${m.name}</b><small>${MATES[id][0]}</small></i></span></label>`; }).join(''));
try {
  const s = JSON.parse(localStorage.getItem(KEY)) || {}; for (const k in opts) if (document.querySelector(`input[name=${k}][value="${s[k]}"]`)) opts[k] = s[k];
  if (Array.isArray(s.beaten)) beaten = ['easy', 'medium', 'hard', 'pro'].filter(l => s.beaten.includes(l)); if (['easy', 'medium', 'hard', 'pro'].includes(s.level) && !locked(s.level, beaten)) level = s.level;
} catch { /* keep the defaults */ }
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ ...opts, level, beaten })); } catch { /* storage blocked */ } };
const sound = new Sound(); sound.setVolume(settings.volume);
const game = new PadelMatch(onEvent), calm = matchMedia('(prefers-reduced-motion: reduce)').matches, look = new PadelLook(calm);
const view = { aspect: 1, sens: settings.sens }, thumbs = new Thumbs();

let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
catch (e) { $('boot').textContent = 'This browser could not start 3D graphics (WebGL 2).'; throw e; }
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const world = buildWorld(renderer), { scene } = world, camera = new THREE.PerspectiveCamera(72, 1, 0.05, 300);
world.show('singles');
const ballView = new BallView(scene), machine = buildMachine(scene), me = new PlayerView(scene); feltBall(ballView);
{ // The hand and colours from Customize, holding a padel racket
  const l = lookOf(settings.outfit || DEFAULT); me.equip(l); const r = buildRacket(l.paddle[0], l.paddle[1]); r.add(me.fist, me.wrist); scene.remove(me.paddle); scene.add(r); me.paddle = r;
}
// The others are the figures from the pickleball court, with a padel racket in their hand.
const foes = [new Opponent(scene), null], pal = new PlayerBody(scene);
function dress(fig, look) { fig.dress(look); arm(fig, look); }
function arm(fig, look) { const old = fig.paddle, r = buildRacket(look.paddle[0], look.paddle[1]); r.visible = old.visible; fig.home.add(r); fig.home.remove(old); scrap(old); fig.paddle = r; }
foes[0].visible = false;

// ---------- Menu ----------
// kind: 'match' or 'feed' while there is something to go back to.
let kind = null, shown = 'home', playing = false, touch = null, resumeIn = 0, cast = null;
const PANELS = ['home', 'ai', 'practice', 'paused', 'over'];
const vsUI = Object.create(UI.prototype);                    // only its VS screen
function panel(id) {
  shown = id; playing = !id; $('shade').hidden = !id || id === 'vs'; for (const p of PANELS) $(p).hidden = p !== id; document.body.classList.toggle('playing', playing); $('shade').scrollTop = 0; letGo(); mouse.jump = true;
}
function go(cmd) {
  sound.unlock();
  if (cmd === 'exit') location.href = './index.html#play';
  else if (cmd === 'home' || cmd === 'ai' || cmd === 'practice') { quit(); if (cmd === 'ai') levels(); panel(cmd); }
  else if (cmd === 'feed') feed(); else if (cmd === 'again') { if (kind === 'feed') feed(); else match(level); }
  else if (cmd === 'resume' && shown === 'paused') { if (game.phase === 'rally') { resumeIn = 1; call('Ready', '', '', 0.9); } panel(null); }
}
document.addEventListener('click', e => { const b = e.target.closest('[data-go], [data-level]'); if (!b) return; b.blur(); if (b.dataset.level) { sound.unlock(); match(b.dataset.level); } else go(b.dataset.go); });
function quit() { kind = null; vsUI.vsStop(); game.phase = 'idle'; game.ballOn = false; for (const f of foes) if (f) f.visible = false; pal.visible = false; }
function levels() {
  $('mates').hidden = opts.size !== 'doubles';
  for (const b of document.querySelectorAll('[data-level]')) { const l = b.dataset.level; b.disabled = locked(l, beaten); b.classList.toggle('primary', l === level); if (l === 'pro') b.lastElementChild.textContent = b.disabled ? 'Beat Hard to open this' : 'Smash it out of the court, and use the fence'; }
}
function fresh(k) { kind = k; resumeIn = 0; look.reset(); ballView.clear(); ballView.wipe(); call(''); hint(''); says(''); $('board').hidden = k !== 'match'; $('drill').hidden = k !== 'feed'; }
function feed() {
  quit(); fresh('feed'); setCourt('singles'); world.show('singles'); game.score = null; game.mine = true; game.mustBounce = false; game.start(opts.ball, +opts.pace); stats(); panel(null);
  hint(opts.ball === 'open' ? 'Swipe up to hit the ball' : 'Let it go past, then hit it off the wall', 6);
}
function match(l) {
  quit(); level = l; keep(); fresh('match'); const doubles = opts.size === 'doubles', them = rivals(l, doubles, opts.mate), mate = doubles ? person(opts.mate) : null;
  cast = { them, mate, us: mate ? `You & ${mate.name}` : 'You', they: them.map(r => r.name).join(' & '), a: them[0].name, b: them[1]?.name, mateName: mate?.name };
  world.show(opts.size); foes[1] ||= doubles ? new Opponent(scene) : null; them.forEach((r, i) => { dress(foes[i], r.look); foes[i].visible = true; }); if (mate) { dress(pal.fig, mate.look); pal.visible = true; }
  game.startMatch({ doubles, level: l, length: opts.length, mate: mate ? mateStyle(opts.mate, l) : {} }); board(); panel('vs'); sound.whoosh();
  vsUI.vs({ you: { name: cast.us, tag: l[0].toUpperCase() + l.slice(1), line: mate ? `${mate.name}: ${MATES[opts.mate][0].toLowerCase()}` : 'Challenger', pic: picture(lookOf(settings.outfit || DEFAULT), 'you', YOU, settings.hand, false, 'you'), color: YOU },
    foe: { name: cast.they, tag: doubles ? 'Doubles' : 'Singles', line: them[0].title, pic: picture(them[0].look, them[0].stance, them[0].color, 1, them[0].big, them[0].id), color: them[0].color }, match: { blitz: 'First to 3 games', classic: 'One set', marathon: 'Best of 3 sets' }[opts.length] },
  () => sound.slam(), () => { panel(null); if (document.hidden) pause(); });
}
$('vs').addEventListener('pointerup', () => vsUI.vsEnd());
const YOU = '#1f66c9', drawn = new Map();                    // pictures with a padel racket, each drawn once
function picture(look, stance, color, hand, big, file) {
  const k = JSON.stringify([look, hand]);
  if (!drawn.has(k)) try { drawn.set(k, portraits([{ look, stance, color, hand, big }], arm)[0]); } catch { return `./img/${file}.webp`; }
  return drawn.get(k);
}
function set(name, value) { for (const i of document.querySelectorAll(`input[name=${name}], input[name=p${name}]`)) i.checked = i.value === String(value); }
for (const k of [...Object.keys(opts), 'hand']) {
  set(k, k === 'hand' ? settings.hand : opts[k]);
  for (const i of document.querySelectorAll(`input[name=${k}], input[name=p${k}]`)) i.addEventListener('change', () => { if (k === 'hand') { settings.hand = +i.value; save(); } else { opts[k] = i.value; keep(); } set(k, i.value); apply(); });
}
function apply() { game.setHand(settings.hand); thumbs.hand = settings.hand; document.body.classList.toggle('lefty', settings.hand < 0); document.body.classList.toggle('manual', opts.camera === 'hand'); look.turned = 0; levels(); }
const pause = () => { if (playing) panel('paused'); };
$('pauseBtn').addEventListener('click', pause); addEventListener('blur', pause); document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
// A swipe may start on the button too, so it never blocks the racket thumb.
$('turn').addEventListener('pointerdown', e => { e.preventDefault(); if (e.pointerType === 'touch') { $('turn').releasePointerCapture?.(e.pointerId); thumbs.down(e.pointerId, e.clientX, e.clientY, innerWidth); } turn(); });
function turn() { if (playing && opts.camera === 'hand') look.turn(game); }
let callT = 0, hintT = 0, saysT = 0;
function says(text, you) { const m = $('mine'); if (text) { call(''); m.textContent = text; m.className = you ? 'on you' : 'on'; } else m.classList.remove('on'); saysT = 1.1; }
function board() {
  const s = game.score; $('board').classList.toggle('sets', s.rule.sets > 1);
  for (const r of document.querySelectorAll('#board .row')) { const t = r.dataset.team; r.querySelector('span').textContent = t === 'near' ? cast.us : cast.they; r.querySelector('u').textContent = s.sets[t]; r.querySelector('em').textContent = s.games[t]; r.querySelector('b').textContent = s.show(t); r.classList.toggle('serving', s.serverTeam === t && !s.winner); }
}
function call(text, sub = '', cls = '', t = 1.2) { const c = $('call'); if (text) { c.querySelector('strong').textContent = text; c.querySelector('span').textContent = sub; } c.className = text ? `on ${cls}` : ''; callT = t; }
function hint(text, t = 1.6) { $('hint').textContent = text; hintT = t; }
function stats() { const s = game.stats; for (const [k, v] of Object.entries({ in: `${s.good}/${s.balls}`, row: s.streak, walls: s.walls })) $(`s-${k}`).textContent = v; }

// ---------- Input, as in the pickleball game ----------
const keys = new Set(), mouse = { x: 0.2, y: -0.3, jump: true };
const MOVE = { KeyW: 'w', ArrowUp: 'w', KeyA: 'a', ArrowLeft: 'a', KeyS: 's', ArrowDown: 's', KeyD: 'd', ArrowRight: 'd' };
function letGo() { keys.clear(); thumbs.reset(); }
function useTouch(on) { if (touch === on) return; touch = on; letGo(); mouse.jump = true; document.body.classList.toggle('touch', on); }
addEventListener('keydown', e => {
  sound.unlock(); if (e.key === 'Escape') { e.preventDefault(); if (!e.repeat) { if (playing) pause(); else if (shown === 'paused') go('resume'); else if (shown === 'vs') vsUI.vsEnd(); else if (shown === 'ai' || shown === 'practice') go('home'); else if (shown === 'home') go('exit'); } return; }
  if (shown === 'vs' && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); if (!e.repeat) vsUI.vsEnd(); return; }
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
    sound.paddle(d.speed * (d.smash ? 0.9 : 0.6), 0.9, 0, pan, far); if (sound.ok) sound.tone(190, 120, 0.09, far ? 0.12 : 0.3, pan);
    if (d.who === 'player' && d.n) { me.face = d.n; me.turn = 1; if (kind === 'feed') hint(d.timing ? (d.timing > 0 ? 'A little early' : 'A little late') : 'Good timing'); }
    if (d.who === 'player' || d.who === 'mate') says('');
    if (d.serve) hint('');
  } else if (type === 'setup') { ballView.clear(); says(''); board(); }
  else if (type === 'serve') onServe(d);
  else if (type === 'call') { if (d.mine) says('Yours!', true); else says(`${cast.mateName}: Mine!`); }
  else if (type === 'matchEnd') onEnd(d.winner === 'near'); else if (type === 'bounce') { sound.bounce(d.speed * 0.8, pan, far); if (d.speed > 1) ballView.mark(d.p); }
  else if (type === 'wall') {
    const k = clamp(d.speed / 16, 0.1, 1) * (far ? 0.45 : 1); if (!sound.ok) return;
    if (d.kind === 'glass') { sound.tone(310, 240, 0.1, 0.5 * k, pan); sound.tone(1250, 1180, 0.05, 0.12 * k, pan, 'triangle'); } else { sound.burst(3200, 2.5, 0.2, 0.45 * k, pan); sound.tone(520, 500, 0.24, 0.1 * k, pan, 'triangle'); }
  } else if (type === 'net') sound.net(d.speed, pan); else if (type === 'cord') sound.cord(d.speed, pan);
  else if (type === 'result') { if (kind === 'match') onPoint(d); else { stats(); call(d.msg, '', d.good ? 'good' : 'bad'); sound.chime(d.good); } }
}

const nameOf = id => id === 'player' ? 'You' : id === 'mate' ? cast.mateName : cast[id], teamName = t => t === 'near' ? (cast.mate ? 'your team' : 'you') : cast.they;
function onServe({ who, second }) {
  const s = game.score, o = s.serverTeam === 'near' ? 'far' : 'near', big = [['match', 'Match point'], ['set', 'Set point']].flatMap(([w, l]) => ['near', 'far'].filter(t => (w !== 'set' || s.rule.sets > 1) && s.wins(t, w)).map(t => `${l}, ${teamName(t)}`))[0];
  const serves = who === 'player' ? 'Your serve' : `${nameOf(who)} serves`;
  ballView.clear(); if (second) call('Second serve', '', '', 0.9); else call(`${s.show(s.serverTeam)} – ${s.show(o)}`, s.golden ? `Golden point. ${big || 'Next point wins the game'}` : big || serves, '', 1.4);
  hint(who === 'player' ? 'Swipe up through the ball to serve' : '', 9);
}
function onPoint(d) {
  board(); if (d.outcome === 'let') { call('Let', 'Serve again', '', 1.1); return; }
  if (d.outcome === 'fault') { call(d.msg, 'Second serve next', game.r.team === 'near' ? 'bad' : 'good', 1.1); return; }
  const won = d.winner === 'near', n = teamName(d.winner), what = { point: `Point, ${n}`, game: `Game, ${n}`, set: `Set, ${n}`, match: `Game and match, ${n}` }[d.outcome];
  call(d.msg === 'Bounced twice' ? (won ? 'Winner!' : 'Bounced twice') : d.smash && won ? `${d.msg}!` : d.msg, what, won ? 'good' : 'bad', 2); says(''); sound.chime(won);
}
function onEnd(won) {
  const s = game.score, st = game.stats, many = s.rule.sets > 1, last = s.past.at(-1), top = many ? s.sets : last, o = $('over'), q = x => o.querySelector(x), opens = won && level === 'hard' && !beaten.includes('hard');
  if (won && !beaten.includes(level)) { beaten.push(level); keep(); }
  q('h2').textContent = won ? `You beat ${cast.they}` : `${cast.they} ${cast.b ? 'win' : 'wins'}`; q('.note').hidden = !opens; q('.note').textContent = 'You opened the Pro level.'; q('.us').textContent = cast.us; q('.them').textContent = cast.they;
  const b = o.querySelectorAll('.final b'); b[0].textContent = top.near; b[1].textContent = top.far; q('.setline').hidden = !many; q('.setline').textContent = `Sets: ${s.past.map(p => `${p.near} – ${p.far}`).join(',  ')}`;
  q('.stats').innerHTML = [['Points', st.rallies], ['Longest rally', `${st.longest} hits`], ['Your fastest', `${Math.round(st.top * 3.6)} km/h`], ['Hit off a wall', st.walls], ['Smashes', st.smashes]].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  kind = 'match'; panel('over'); sound.fanfare(won);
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
    input.target.x = from.x + (aim.x - from.x) * i / n; input.target.y = from.y + (aim.y - from.y) * i / n; game.step(input); if (!playing) break;
    if (++tick % 3 === 0 && game.ballOn) ballView.record(game.ball.p);
  }
  if (n) { from.x = aim.x; from.y = aim.y; }
}
// Everyone else on the court, and the box to serve into.
function people(dt) {
  const b = world.box, match = kind === 'match'; b.visible = match && game.phase === 'serve'; if (b.visible) { b.scale.set(COURT.halfW - 0.1, COURT.service - 0.1, 1); b.position.set(-game.score.sx * COURT.halfW / 2, 0.006, -COURT.service / 2); b.material.opacity = calm ? 0.32 : 0.32 + Math.sin(clock * 3.2) * 0.07; }
  if (!match || !dt) return; const at = game.ballOn ? game.ball.p : camera.position, holds = b => game.phase === 'botServe' && game.server === b.id;
  [game.a, game.b].forEach((b, i) => { if (b) foes[i].update(b, dt, holds(b), at); }); if (game.mate) pal.update(game.mate, 1, dt, at);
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
  if ((callT -= run) < 0) call(''); if ((hintT -= run) < 0) hint(''); if ((saysT -= run) < 0) says('');
  const started = !!kind;
  if (started) {
    camera.position.set(p.x, EYE.y, p.z + EYE.back); if (run) look.update(run, game, opts.camera === 'auto');
    // Near the back glass the head stays inside the court.
    camera.position.z = Math.min(camera.position.z, 9.85); camera.rotation.set(look.pitch, look.yaw, 0, 'YXZ');
  } else { camera.position.set(2.2, 2.5, 9.2); camera.lookAt(-1.2, 0.7, 0); }
  camera.updateMatrixWorld();
  let fade = 1;
  if (game.live && b.z < game.paddle.pose.p.z) { tmp.set(b.x, b.y, b.z).project(camera); tmp2.copy(game.paddle.pose.p).project(camera); if (Math.hypot((tmp.x - tmp2.x) * view.aspect, tmp.y - tmp2.y) < 0.24) fade = 0.42; }
  me.visible = started && shown !== 'over'; if (started) me.update(game.paddle.pose, p, settings.hand, fade, run);
  machine.visible = kind !== 'match'; machine.position.set(game.machineX, 0, MACHINE.z - 0.35);
  people(run);
  const on = started && game.live && game.mine !== false, grow = (g, t) => g.children[1].scale.setScalar(1 + 1.4 * clamp(t - game.clock, 0, 1));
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
useTouch(matchMedia('(hover: none) and (pointer: coarse)').matches); apply(); panel('home');
requestAnimationFrame(t => { last = t; frame(t); $('boot').classList.add('done'); });
window.padel = { match, go, game, look, camera, renderer, thumbs, opts, me };          // for automated browser tests
