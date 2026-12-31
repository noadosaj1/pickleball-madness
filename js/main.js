import * as THREE from '../lib/three.module.js';
import { COURT, PHYS } from './constants.js';
import { clamp } from './vec.js';
import { Game } from './game.js';
import { LEVELS } from './ai.js';
import { EYE, fovFor, mouseToPlane, planeToMouse } from './paddle.js';
import { buildWorld } from './world.js';
import { BallView, FRIEND_LOOK, Opponent, PlayerBody, PlayerView, buildMachine } from './actors.js';
import { Sound } from './audio.js';
import { Look } from './look.js';
import { Recorder, Replay, shotCam } from './replay.js';
import { LENGTHS } from './rules.js';
import { RIVALS, canPlay, nextBoss, tidyBeaten } from './ladder.js';
import { UI } from './ui.js';
import { Tutorial } from './tutorial.js';
import { STICK, Thumbs, rest } from './touch.js';
import { save, settings, tidyName } from './settings.js';
import { Duel } from './duel.js';
import { Link, fullCode, tidyCode } from './online.js';
import { DEFAULT, RACKETS, TABS, choices, lookOf, prizes, sameOutfit, surprise, tidyOutfit } from './wardrobe.js';
import { drawFace } from './paint.js';
import { STANCES, poseOf, portraits } from './portraits.js';
import { Studio } from './studio.js';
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
const me = new PlayerView(scene), ballView = new BallView(scene), rival = new Opponent(scene), body = new PlayerBody(scene), pal = new PlayerBody(scene, FRIEND_LOOK, 1), machine = buildMachine(scene);
machine.visible = false;

// ---------- State ----------
let kind = null;                    // 'match' | 'practice' | 'tutorial' while a session exists
let tutorial = null, practiceOpts = null, settingsFrom = 'menu', lastSpeed = 0, resumeIn = 0;
const playing = () => kind && !ui.shown;
const tape = new Recorder();
let replay = null, taped = 0;        // set while a winning shot is shown again
let foe = null;                      // the ladder rival of this match, or null in a normal one
let link = null, duel = null, friend = null;     // the line to a friend, the match over it, and who they are
let iPaused = false, theyPaused = false, again = null;
const view = { aspect: 1, sens: settings.sens };
const thumbs = new Thumbs(); thumbs.hand = settings.hand;
let touch = null;                    // true while playing with fingers, false with mouse and keys

const UP = { play: 'menu', pickle: 'play', ai: 'pickle', learn: 'pickle', friend: 'pickle', rival: 'ai', ladder: 'ai', practice: 'learn' };   // where Back leads

function go(cmd) {
  sound.unlock();
  if (cmd === 'match') { if (duel) rematch(); else if (foe === null) begin('match'); else meet(foe); }
  else if (cmd === 'play' || cmd === 'pickle' || cmd === 'learn') { if (ui.shown === 'friend') toMenu(); ui.panel(cmd); }
  else if (cmd === 'ai') { ui.climb(settings.beaten.length, RIVALS.length); ui.panel('ai'); }
  else if (cmd === 'locker') openLocker();
  else if (cmd === 'lockerDone') { drawMe(); toMenu(); }
  else if (cmd === 'friend') openFriend();
  else if (cmd === 'friendHost') hostFriend();
  else if (cmd === 'friendJoin') joinFriend();
  else if (cmd === 'friendShare') shareCode();
  else if (cmd === 'ladder') openLadder();
  else if (/^boss\d$/.test(cmd)) { if (canPlay(+cmd[4], settings.beaten)) meet(+cmd[4]); }
  else if (cmd === 'vsSkip') ui.vsEnd();
  else if (cmd === 'rival') { foe = null; ui.lengths(settings.length); ui.level(settings.level); ui.panel('rival'); }
  else if (Object.hasOwn(LEVELS, cmd)) { settings.level = cmd; save(); begin('match'); }
  else if (cmd === 'tutorial') begin('tutorial');
  else if (cmd === 'practice') ui.panel('practice');
  else if (cmd === 'padel') location.href = './padel.html';
  else if (cmd === 'startPractice') { practiceOpts = ui.practiceOptions(); begin('practice'); }
  else if (cmd === 'settings') { settingsFrom = ui.shown; ui.panel('settings'); }
  else if (cmd === 'back') { if (ui.shown === 'settings') ui.panel(settingsFrom); else go(UP[ui.shown] || 'menu'); }
  else if (cmd === 'pause') pause();
  else if (cmd === 'resume') resume();
  else if (cmd === 'restart') { if (!duel) begin(kind); }
  else if (cmd === 'skip') { if (replay && playing()) endReplay(); }
  else if (cmd === 'coachNext') { if (tutorial && playing()) tutorial.next(); }
  else if (cmd === 'news') ui.news(NEWS.slice(0, 3));
  else if (cmd === 'newsClose') { ui.news(null); markSeen(); }
  else if (cmd === 'menu') toMenu();
}
// ---------- Career: ten bosses in a row ----------
const YOU = '#1f66c9', THEM = '#c8452f', pic = name => `./img/${name}.webp`;
function openLadder() {
  toMenu(); drawMe();                                        // ready before the VS screen needs it
  ui.ladder(RIVALS.map(r => ({ ...r, pic: pic(r.id), beaten: settings.beaten.includes(r.id), prize: prizes(r).replace('the ', '') })), nextBoss(settings.beaten), face); ui.panel('ladder'); ui.boss();
}
function face(r) { const c = document.createElement('canvas'); c.width = 112; c.height = 144; drawFace(c.getContext('2d'), c.width, c.height, ...r.look.paddle); return c.toDataURL(); }
function meet(i) {
  const r = RIVALS[i]; foe = i; begin('match'); ui.panel('vs'); sound.whoosh();
  ui.vs({ you: { name: 'You', tag: 'Challenger', line: settings.beaten.length ? `${settings.beaten.length} of ${RIVALS.length} beaten` : 'First climb', pic: drawMe(), color: YOU },
    foe: { name: r.name, tag: `Boss ${i + 1} of ${RIVALS.length}`, line: r.title, pic: pic(r.id), color: r.color }, match: r.sets > 1 ? `Best of ${r.sets} sets` : 'One set to 11' },
  () => sound.slam(), () => { ui.panel(null); letGo(); mouse.jump = true; if (document.hidden) pause(); });
}
function ending(win) {
  if (duel) return { title: win ? `You beat ${friend.name}` : `${friend.name} wins`, go: 'match', label: 'Rematch' };
  if (foe === null) return { title: win ? `You beat the ${settings.level} rival` : `The ${settings.level} rival wins`, go: 'match', label: 'Play again' };
  const r = RIVALS[foe];
  if (!win) return { title: `${r.name} wins`, note: 'Have another go. Your place in Career is safe.', go: 'match', label: 'Try again', ladder: true };
  const fresh = !settings.beaten.includes(r.id); if (fresh) { settings.beaten = tidyBeaten([...settings.beaten, r.id]); save(); }
  const won = fresh ? `You won ${prizes(r)}. Put it on in Customize.` : '', i = nextBoss(settings.beaten), next = RIVALS[i];
  if (!next) return { title: fresh || foe === RIVALS.length - 1 ? 'You are the champion' : `You beat ${r.name}`, note: won || 'You have beaten every boss.', go: 'match', label: 'Play again', ladder: true };
  return { title: `You beat ${r.name}`, note: won, go: `boss${i}`, label: `Play ${next.name}`, ladder: true };
}
// ---------- Your player ----------
const outfit = () => settings.outfit || DEFAULT;
function wear() { const l = lookOf(outfit()); me.equip(l); body.fig.dress(l); }
wear();
// A picture for the VS screen. The usual look comes as a file, any other is drawn once and kept.
const drawn = new Map(), PICS = 'pickleball-madness-pic';
try { const [k, src] = JSON.parse(localStorage.getItem(PICS)); if (/^data:image\/(webp|png);/.test(src)) drawn.set(k, src); } catch { /* none kept yet */ }
function drawOf(o, hand, color) {
  if (color === YOU && sameOutfit(o, DEFAULT)) return pic(hand < 0 ? 'you-left' : 'you');
  const k = JSON.stringify([2, o, hand, color]);
  if (!drawn.has(k)) {
    try { drawn.set(k, portraits([{ look: lookOf(o), stance: 'you', color, hand }])[0]); } catch { return pic('you'); }
    if (color === YOU) try { localStorage.setItem(PICS, JSON.stringify([k, drawn.get(k)])); } catch { /* storage full or blocked */ }
  }
  return drawn.get(k);
}
const drawMe = () => drawOf(outfit(), settings.hand, YOU);
let spin = 0, sway = 0, held = null, faces = null, studio = null;
function openLocker() {
  toMenu(); rival.visible = false; body.visible = true; spin = sway = 0;
  studio ||= new Studio(); studio.scene.add(body.turn); studio.call(settings.name || 'You');
  if (!faces) {                                              // small pictures of the rackets
    faces = {}; const c = document.createElement('canvas'); c.width = 112; c.height = 144;
    for (const id in RACKETS) { drawFace(c.getContext('2d'), c.width, c.height, ...RACKETS[id].slice(1)); faces[id] = c.toDataURL(); }
  }
  const put = o => { settings.outfit = tidyOutfit(o, settings.beaten); wear(); studio.color(['blue', 'purple', 'teal', 'sky'].includes(settings.outfit.shirt) ? '#c2571f' : '#1b5fae'); };
  const kept = settings.outfit; put(outfit()); settings.outfit = kept;
  ui.locker(TABS, part => choices(part, settings.beaten).map(c => part === 'racket' ? { ...c, src: faces[c.id] } : c), outfit,
    o => { put(o); save(); sound.unlock(); sound.paddle(7, 0, 0, 0, false); }, () => surprise(settings.beaten));
  ui.panel('locker'); zoom();
}
// The player sways a little from side to side. Dragging turns them by hand.
function showPlayer(dt) {
  if (!held && !reduced) { sway += dt; studio.turn(dt); }
  const s = STANCES.shoulder; body.show(0, 0, spin + Math.sin(sway * 0.7) * 0.32, settings.hand, poseOf(s, settings.hand), s.off, dt);
  studio.frame(camera, ui.stage(), innerWidth, innerHeight);
}
{
  const shade = document.getElementById('shade');
  shade.addEventListener('pointerdown', e => { if (ui.shown === 'locker' && !e.target.closest('.sheet, button')) held = { id: e.pointerId, x: e.clientX }; });
  addEventListener('pointermove', e => { if (held && e.pointerId === held.id) { spin += (e.clientX - held.x) * 0.011; held.x = e.clientX; } });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { held = null; });
}
// ---------- Playing a friend ----------
const NET = 1;                                               // both sides need the same version of the game
function openFriend(text = '') {
  toMenu(); ui.lengths(settings.length); ui.friend('setup', text); ui.panel('friend');
  document.getElementById('myName').value = settings.name; new Image().src = pic('friend'); drawMe();
}
function hangUp() { if (link) link.close(); link = duel = friend = null; iPaused = theyPaused = false; again = null; pal.visible = false; ui.duel(false); }
function myName() { settings.name = tidyName(document.getElementById('myName').value); save(); return settings.name || 'Player'; }
function dial() {
  hangUp(); const l = link = new Link((type, d) => { if (l === link) onLink(type, d); }); return l;
}
function hostFriend() { myName(); const l = dial(); l.isHost = true; ui.friend('connecting', 'Getting a code…'); l.host(); }
function joinFriend() {
  const code = tidyCode(document.getElementById('joinCode').value); myName();
  if (!fullCode(code)) { ui.friend('setup', 'Type the 5 letters of the code first.'); return; }
  const l = dial(); ui.friend('joining', `Looking for game ${code}…`); l.join(code);
}
async function shareCode() {
  if (!link) return;
  const url = `${location.href.split('#')[0]}#join=${link.code}`, l = link, say = t => { if (l === link && !friend) ui.friend('hosting', t, l.code); };
  if (touch && navigator.share) { try { await navigator.share({ title: 'Pickleball Madness', text: `Play me at pickleball. The code is ${link.code}.`, url }); } catch { /* closed the sheet */ } return; }
  try { await navigator.clipboard.writeText(url); say('Link copied. Send it to your friend, and keep this page open.'); } catch { say(`Send your friend this code, and keep this page open.`); }
}
function onLink(type, d) {
  if (type === 'code') ui.friend('hosting', 'Send your friend this code or the link, and keep this page open.', d);
  else if (type === 'trying') ui.friend('joining', `Nobody is waiting with the code ${link.code} yet. Check the letters, or ask your friend to open their game. Still trying…`);
  else if (type === 'failed') {
    openFriend(d === 'blocked' ? 'Could not connect. One of your networks may be blocking direct connections. Try another Wi-Fi or mobile data.' : 'Could not reach the connection service. Check your internet and try again.');
  } else if (type === 'open') link.send({ t: 'hello', v: NET, name: settings.name || 'Player', hand: settings.hand, sets: LENGTHS[settings.length], look: settings.outfit, film: settings.replay });
  else if (type === 'lost') friendLeft();
  else if (type === 'message') onFriend(d);
}
function friendLeft() {
  const name = friend ? friend.name : 'Your friend';
  if (ui.shown === 'over') { ui.rematch('Rematch', `${name} left.`, true); link.close(); return; }
  openFriend(`${name} left the game.`);
}
function onFriend(m) {
  if (m.t === 'full') { openFriend('That game already has two players.'); return; }
  if (m.t === 'bye') { friendLeft(); return; }
  if (m.t === 'hello') {
    if (friend) return;
    if (m.v !== NET) { openFriend('You and your friend have different versions of the game. Reload the page on both devices.'); return; }
    friend = { name: tidyName(m.name) || 'Player', hand: m.hand === -1 ? -1 : 1, outfit: m.look ? tidyOutfit(m.look) : null, film: m.film === true };
    pal.fig.dress(friend.outfit ? lookOf(friend.outfit) : FRIEND_LOOK); friend.pic = friend.outfit ? drawOf(friend.outfit, friend.hand, THEM) : pic('friend');
    const sets = link.isHost ? LENGTHS[settings.length] : Object.values(LENGTHS).includes(m.sets) ? m.sets : 1, l = link;
    duel = new Duel(game, x => l.send(x), { host: !!link.isHost, sets }); meetFriend();
  } else if (!duel) return;
  else if (m.t === 'film') friend.film = m.on === true;
  else if (m.t === 'pause') { theyPaused = link.quiet = true; if (playing()) { ui.waiting(friend.name); ui.panel('waiting'); letGo(); } }
  else if (m.t === 'resume') { theyPaused = link.quiet = false; if (ui.shown === 'waiting') goOn(); }
  else if (m.t === 'again') { if (!again) again = { me: false }; again.they = true; if (again.me) meetFriend(); else if (ui.shown === 'over') ui.rematch('Rematch', `${friend.name} wants a rematch.`, false); }
  else { duel.rtt = Math.min(0.5, link.rtt + 0.03); duel.receive(m); }
}
function meetFriend() {
  again = null; foe = null; iPaused = theyPaused = link.quiet = false; ui.duel(true);
  begin('match'); ui.panel('vs'); sound.whoosh();
  ui.vs({ you: { name: settings.name || 'You', tag: 'You', line: duel.host ? 'Serves first' : 'Receives first', pic: drawMe(), color: YOU },
    foe: { name: friend.name, tag: 'Your friend', line: duel.host ? 'Receives first' : 'Serves first', pic: friend.pic, color: THEM }, match: duel.sets > 1 ? `Best of ${duel.sets} sets` : 'One set to 11' },
  () => sound.slam(), () => {
    if (!duel) return;
    ui.panel(null); letGo(); mouse.jump = true; duel.ready(); if (duel.waiting) ui.call(`Waiting for ${friend.name}`, '', '', 6);
    if (theyPaused) { ui.waiting(friend.name); ui.panel('waiting'); } else if (document.hidden) pause();
  });
}
function rematch() { if (!again) again = {}; again.me = true; link.send({ t: 'again' }); if (again.they) meetFriend(); else ui.rematch(`Waiting for ${friend.name}`, '', true); }
function toMenu() {
  const was = ui.shown; hangUp(); foe = null; ui.vsStop(); rival.dress(); body.visible = false; scene.add(body.turn);
  closeReplay(); kind = null; tutorial = null; game.stop(); game.ai.x = 0.4; game.ai.z = -4.4; game.ai.place(0.4, -4.4);
  rival.visible = true; machine.visible = false; me.visible = false; ui.mode(null); ui.panel('menu'); if (was === 'locker') zoom();
}
function begin(k) {
  if (k !== 'match') foe = null;
  closeReplay(); ui.vsStop(); kind = k; tutorial = null; lastSpeed = 0; resumeIn = 0; letGo(); mouse.jump = true;
  ui.mode(k); ui.panel(null); ballView.clear(); look.reset();
  rival.visible = k === 'match'; me.visible = true;
  if (k === 'match') { 
    const r = foe === null ? null : RIVALS[foe];
    rival.dress(r ? r.look : {}); ui.foe(duel ? friend.name : r ? r.name : 'Rival'); rival.visible = !duel; pal.visible = !!duel;
    if (duel) duel.begin();
    else { game.bot.level = r ? r.ai : LEVELS[settings.level]; game.startMatch('player', r ? r.sets : LENGTHS[settings.length]); } ui.score(game.match); }
  else if (k === 'practice') {
    if (practiceOpts.type === 'serve') game.startDrill('serve', { sx: 1, alternate: true }); else game.startDrill('feed', practiceOpts);
    ui.drill(game.stats, 0);
  } else { tutorial = new Tutorial(game, touch, { coach: (...a) => ui.coach(...a), cheer: () => { ui.call('Nice', '', 'good', 0.9); sound.chime(true); } }, toMenu); tutorial.next(); }
}
// The game stands still during a replay and goes on with the next point after it.
function startReplay() {
  replay = new Replay(tape); taped = 0; ballView.clear(); ballView.wipe(); ui.replay(true);
  const s = replay.at(0); body.update(s.player, settings.hand, 1, s.ball.p); if (duel) { pal.update(s.ai, friend.hand, 1, s.ball.p); duel.watch(true); } else rival.update(s.ai, 1, false, s.ball.p);
  body.visible = true; me.visible = false; zoom();
}
function closeReplay() {
  tape.clear(); if (!replay) return;
  replay = null; zoom(); body.visible = false; me.visible = true; ballView.clear(); ballView.wipe(); ui.replay(false);
}
function endReplay() {
  closeReplay(); letGo(); mouse.jump = true; acc = 0;
  if (duel) { duel.watch(false); if (duel.watching) ui.call(`Waiting for ${friend.name}`, 'Still watching the replay', '', 6); }
  game.next();
}
function pause() {
  if (!playing()) return;
  ui.panel('paused'); letGo();
  if (duel) { iPaused = true; link.send({ t: 'pause' }); }
}
function resume() {
  if (ui.shown !== 'paused') return;
  if (duel) { iPaused = false; link.send({ t: 'resume' }); if (theyPaused) { ui.waiting(friend.name); ui.panel('waiting'); return; } }
  goOn();
}
function goOn() {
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
    else if (playing()) pause(); else if (ui.shown === 'paused') resume(); else if (ui.shown === 'settings' || UP[ui.shown] && ui.shown !== 'friend') go('back'); else if (ui.shown === 'locker') go('lockerDone'); else if (ui.shown === 'friend') go(document.getElementById('friendBack').dataset.go); else if (ui.shown === 'vs') ui.vsEnd();
    return;
  }
  if (ui.shown === 'vs' && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); if (!e.repeat) ui.vsEnd(); return; }
  if (ui.shown === 'ladder' && !e.metaKey && !e.ctrlKey && !e.altKey) { const k = keyOf(e); if (k === 'a' || k === 'd') { e.preventDefault(); ui.boss(k === 'd' ? 1 : -1); } }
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
for (const t of ['contextmenu', 'gesturestart', 'dragstart', 'selectstart']) document.addEventListener(t, e => { if (!/^(INPUT|OUTPUT)$/.test(e.target.tagName)) e.preventDefault(); });
document.getElementById('joinCode').addEventListener('keydown', e => { if (e.key === 'Enter') { e.target.blur(); go('friendJoin'); } });
addEventListener('blur', () => { letGo(); pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

ui.bindSettings(settings, what => {
  if (what === 'sens') view.sens = settings.sens;
  if (what === 'volume') sound.setVolume(settings.volume);
  if (what === 'volumeDone') { sound.unlock(); sound.paddle(14, 0, 0, 0, false); }
  if (what === 'hand') { game.setHand(settings.hand); thumbs.hand = settings.hand; ui.controls(touch, settings.hand); }
  if (what === 'replay' && duel) link.send({ t: 'film', on: settings.replay });
  save();
});

// ---------- Game events ----------
const called = s => s === 'player' ? 'you' : duel ? friend.name : foe === null ? 'rival' : RIVALS[foe].name;
function onEvent(type, d) {
  if (replay && (type === 'setup' || type === 'matchEnd')) { closeReplay(); letGo(); mouse.jump = true; }      // a friend's device has moved on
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
    const theirs = foe === null && !duel ? 'Rival' : called('ai'), mp = m.matchPoint, sp = m.setPoint, s = m.score, fresh = m.best > 1 && !s.player && !s.ai;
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
    ui.call(winner ? (mine ? 'Winner!' : 'Bounced twice') : d.msg, winner ? what : `${mine ? `${foe === null && !duel ? 'Rival' : called('ai')}'s fault` : 'Your fault'}. ${what}`, mine ? 'good' : 'bad', 2.2);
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
  camera.fov = fovFor(view.aspect) * 180 / Math.PI * (replay ? 0.72 : 1);
  if (camera.view) camera.clearViewOffset();
  camera.updateProjectionMatrix();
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
      if (tape.ready && settings.replay && (!duel || friend.film) && game.phase === 'dead' && game.t > 1.3) { startReplay(); return; }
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
  if (ui.shown === 'ladder') return;                         // covers the whole screen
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
  } else if (ui.shown === 'locker') showPlayer(dt);
  else {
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
  if (duel && replay) { if (sdt) pal.update(was.ai, friend.hand, sdt, was.ball.p); }
  else if (duel && kind && ui.shown !== 'paused' && ui.shown !== 'waiting') pal.update(game.ai, friend.hand, dt, game.ballOn ? game.ball.p : camera.position);
  world.net.update(dt);
  if (replay) ballView.update(was.ball, true, camera, sdt);
  else ballView.update(game.ball, game.ballOn, camera, playing() && !(resumeIn > 0) ? dt : 0);
  renderer.render(ui.shown === 'locker' ? studio.scene : scene, camera);
}

useTouch(matchMedia('(hover: none) and (pointer: coarse)').matches);
toMenu();
// Opened from a friend's link: the code is filled in and one tap joins.
const invite = tidyCode((/#join=(\w+)/.exec(location.hash) || [])[1]);
if (fullCode(invite)) {
  history.replaceState(null, '', location.pathname + location.search); openFriend(); ui.friend('setup', 'Your friend is waiting. Check your name, then tap Join.', '', true);
  document.getElementById('joinCode').value = invite;
}
// Back from the padel court.
const fromPadel = location.hash === '#play'; if (fromPadel) { history.replaceState(null, '', location.pathname + location.search); ui.panel('play'); }
requestAnimationFrame(t => { last = t; frame(t); ui.booted(); if (!fullCode(invite) && !fromPadel) ui.news(unseen(lastSeen())); });
// Handy for automated browser tests.
window.pickleball = { game, ui, view, renderer, camera, look, thumbs, tape, get replay() { return replay; }, begin, get foe() { return foe; }, get link() { return link; }, get duel() { return duel; }, get mouse() { return mouse; }, get touch() { return touch; } };
