import test from 'node:test';
import assert from 'node:assert/strict';
import { COURT } from '../js/padel/court.js';
import { Rally, Score } from '../js/padel/rules.js';
import { PadelMatch } from '../js/padel/match.js';
import { LEVELS } from '../js/padel/bot.js';
import { MATES, locked, mateStyle, rivals } from '../js/padel/cast.js';
import { planShot } from '../js/padel/game.js';
import { V, clamp, mulberry } from '../js/vec.js';

const play = (s, teams) => teams.map(t => s.award(t)).at(-1), many = (t, n) => Array(n).fill(t);
test('15, 30, 40, game, with one golden point', () => {
  const s = new Score('blitz'); assert.equal(s.show('near'), '0'); s.award('near'); assert.equal(s.show('near'), '15'); s.award('near'); s.award('near'); assert.equal(s.show('near'), '40');
  play(s, many('far', 3)); assert.ok(s.golden); assert.equal(s.award('far'), 'game'); assert.deepEqual(s.games, { near: 0, far: 1 }); assert.equal(s.server, 'a');
  assert.equal(play(s, many('near', 4)), 'game'); assert.equal(play(s, many('near', 4)), 'game'); assert.ok(!s.wins('near', 'match')); play(s, many('near', 3)); assert.ok(s.wins('near', 'match')); assert.equal(s.award('near'), 'match'); assert.equal(s.winner, 'near');
});
test('a set needs two clear games, or a tie-break at 6 all', () => {
  const s = new Score('classic', ['player', 'a', 'mate', 'b']); for (let i = 0; i < 5; i++) { play(s, many('near', 4)); play(s, many('far', 4)); } assert.equal(play(s, many('near', 4)), 'game'); assert.equal(play(s, many('far', 4)), 'game'); assert.ok(s.tiebreak);
  const served = []; for (let i = 0; i < 6; i++) { served.push(s.server); s.award(i % 2 ? 'far' : 'near'); } assert.deepEqual(served, ['player', 'a', 'a', 'mate', 'mate', 'b']);
  play(s, many('near', 3)); assert.ok(!s.winner); assert.equal(s.show('near'), '6'); assert.equal(s.award('near'), 'match'); assert.deepEqual(s.past, [{ near: 7, far: 6 }]);
  const m = new Score('marathon'); play(m, many('far', 24)); assert.deepEqual(m.sets, { near: 0, far: 1 }); play(m, many('near', 24)); assert.equal(play(m, many('far', 24)), 'match'); assert.equal(m.past.length, 3);
});
test('the rules of a rally', () => {
  const at = (x, z) => V(x, 0, z), serve = f => { const r = new Rally('near', 1); r.hit('player', 'near'); f(r); return r.result; }, rally = f => { const r = new Rally('near', 1); r.hit('player', 'near'); r.bounce(at(-1, -5)); r.hit('a', 'far'); f(r); return r.result; };
  assert.equal(serve(r => r.bounce(at(-1, -5))), null); assert.ok(serve(r => r.bounce(at(1, -5))).fault); assert.ok(serve(r => r.bounce(at(-1, -7.5))).fault); assert.ok(serve(r => r.touch('glass', at(-1, -10))).fault);
  assert.ok(serve(r => { r.net = true; r.bounce(at(-1, -5)); }).let); assert.ok(serve(r => { r.bounce(at(-1, -5)); r.touch('fence', at(-3, -5)); }).fault); assert.equal(serve(r => { r.bounce(at(-1, -5)); r.touch('glass', at(0, -10)); }), null);
  assert.equal(rally(r => { r.bounce(at(0, 5)); r.touch('glass', at(0, 10)); r.touch('fence', at(3, 4)); }), null); assert.equal(rally(r => { r.bounce(at(0, 5)); r.bounce(at(0, 7)); }).winner, 'far');
  assert.equal(rally(r => r.touch('glass', at(0, 10))).winner, 'near'); assert.equal(rally(r => r.touch('glass', at(0, -10))), null); assert.equal(rally(r => r.touch('fence', at(3, -4))).winner, 'near'); assert.equal(rally(r => r.bounce(at(0, -3))).winner, 'near');
  assert.equal(rally(r => r.leave()).winner, 'near'); const out = rally(r => { r.bounce(at(0, 5)); r.leave(); }); assert.ok(out.winner === 'far' && out.smash); assert.equal(rally(r => { r.bounce(at(0, 5)); r.bounce(at(0, -2)); }).winner, 'far');
});

function match(opts, seed) {
  const ev = [], g = new PadelMatch((t, d) => ev.push({ t, d, hits: g?.r?.hits, bounced: g?.r?.n }), mulberry(seed)); g.startMatch(opts); const input = { move: { x: 0, z: 0 }, target: { x: 0.3, y: 0.7 } };
  for (let i = 0; i < 240 * 900 && g.phase !== 'over'; i++) g.step(input); return { g, ev, points: ev.filter(e => e.t === 'result' && e.d.winner) };
}
const share = (opts, n) => { let a = 0, b = 0; for (let i = 0; i < n; i++) { const { points } = match(opts, 20 + i); b += points.length; a += points.filter(p => p.d.winner === 'near').length; } return a / b; };
for (const doubles of [false, true]) test(`whole ${doubles ? 'doubles' : 'singles'} matches finish, and each level is harder than the one before`, () => {
  const { g, points } = match({ doubles, level: 'medium', auto: 'medium' }, 3); assert.equal(g.phase, 'over'); assert.ok(points.length >= 12); assert.equal(COURT.halfW, doubles ? 5 : 3); assert.ok(points.some(p => p.d.hits > 4));
  const s = Object.keys(LEVELS).map(level => share({ doubles, level, auto: 'medium' }, 5)); assert.ok(s[0] > s[1] && s[1] > s[2] && s[2] > s[3], s.join()); assert.ok(s[0] > 0.55 && s[3] < 0.35, s.join());
});
test('in doubles everyone serves in turn, and the teammate calls and hits its share', () => {
  const { ev } = match({ doubles: true, level: 'easy', length: 'classic', auto: 'easy', mate: mateStyle('brick', 'easy') }, 6), serves = [...new Set(ev.filter(e => e.t === 'serve').map(e => e.d.who))]; assert.deepEqual(serves.sort(), ['a', 'b', 'mate', 'player']);
  const by = who => ev.filter(e => e.t === 'hit' && !e.d.serve && e.d.who === who).length, calls = ev.filter(e => e.t === 'call'), mine = calls.filter(c => c.d.mine).length / calls.length; assert.ok(by('mate') > 10 && by('player') > 10); assert.ok(mine > 0.3 && mine < 0.75, `player takes ${mine}`);
});
test('pro rivals smash the ball out of the court or back over the net', () => { let n = 0; for (let i = 0; i < 4; i++) n += match({ level: 'pro', auto: 'medium' }, i).points.filter(p => p.d.smash && p.d.winner === 'far').length; assert.ok(n > 3, `${n}`); });
test('a high ball near the net and a fast swipe make a smash', () => { const swing = { dir: { x: 0.3, y: -0.9 }, peak: 11, eta: 0.05 }, s = planShot({ p: V(0, 2.2, 3), swing }); assert.ok(s.smash && Math.hypot(s.v.x, s.v.y, s.v.z) > 22); assert.ok(!planShot({ p: V(0, 1, 3), swing }).smash); });
test('a teammate is never also a rival, and Pro opens after Hard', () => { for (const l in LEVELS) for (const m in MATES) { const t = rivals(l, true, m).map(r => r.id); assert.ok(!t.includes(m) && t[0] !== t[1]); } assert.ok(locked('pro', ['easy']) && !locked('pro', ['hard']) && !locked('hard', [])); });

// A person with a mouse: walks where the arrow points and swipes up, sometimes a little early, late or not at all.
export function person(opts, seed, whiff = 0.12) {
  const r = mulberry(seed), why = {}; let served = 0, faults = 0, returns = 0, balls = 0, y = 0.5, off = 0, skip = false;
  const g = new PadelMatch((t, d) => {
    if (t === 'hit' && d.who === 'player') { if (d.serve) served++; else returns++; } if (t === 'hit' && d.who !== 'player' && d.who !== 'mate') { balls += g.mine ? 1 : 0; off = r() * 0.1 - 0.02; skip = r() < whiff; }
    if (t === 'result') { if (d.outcome === 'fault' && g.r.team === 'near') faults++; if (d.winner) { const k = (d.winner === 'near' ? '+' : '-') + d.msg; why[k] = (why[k] || 0) + 1; } }
  }, r);
  g.startMatch(opts); const input = { move: { x: 0, z: 0 }, target: { x: 0.3, y: 0.7 } }; let up = 0, sx = 0;
  for (let i = 0; i < 240 * 900 && g.phase !== 'over'; i++) {
    const p = g.player, s = g.live && g.mine && g.spot ? g.stand : null; input.move.x = s ? clamp((s.x - p.x) * 4, -1, 1) : 0; input.move.z = s ? clamp((s.z - p.z) * 4, -1, 1) : 0; const c = g.playable && g.mine ? g.crossing() : null;
    if (g.phase === 'serve') { if (g.t < 0.6) { y += (0.45 - y) * 0.03; sx = r() * 0.6 - 0.3; input.target.x += (0.3 - input.target.x) * 0.03; } else { y = Math.min(1.7, y + (2.5 + (i % 7) * 0.3) / 240); input.target.x += sx * 3 / 240; } } else {
      if (c) input.target.x += (c.x - p.x - input.target.x) * 0.03; const go = c && !skip && g.eta() < 0.05 + off && g.lead() > -0.3 && c.t - g.clock < 0.2; if (go) up = 0.25;
      if (up > 0) { up -= 1 / 240; y = Math.min(2.2, y + 4.5 / 240); } else y += ((c ? Math.max(0.3, c.y - 0.35) : 0.6) - y) * 0.015;
    }
    input.target.y = y; g.step(input);
  }
  return { won: g.score.winner, served, faults, returns, balls, why, points: Object.values(why).reduce((a, b) => a + b, 0), good: Object.entries(why).filter(([k]) => k[0] === '+').reduce((a, [, v]) => a + v, 0) };
}
for (const doubles of [false, true]) test(`someone playing with the mouse can serve, return and beat Easy at ${doubles ? 'doubles' : 'singles'}`, () => {
  let served = 0, faults = 0, returns = 0, balls = 0, good = 0, points = 0; for (let i = 0; i < 4; i++) { const m = person({ doubles, level: 'easy' }, 40 + i); served += m.served; faults += m.faults; returns += m.returns; balls += m.balls; good += m.good; points += m.points; }
  assert.ok(faults / served < 0.25, `${faults} faults in ${served}`); assert.ok(returns / balls > 0.55, `${returns} of ${balls}`); assert.ok(good / points > 0.5, `${good} of ${points}`);
});
