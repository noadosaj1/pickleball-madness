import test from 'node:test';
import assert from 'node:assert/strict';
import { COURT } from '../js/constants.js';
import { Match, LENGTHS, Rally, serveX } from '../js/rules.js';

const P = (x, z) => ({ x, y: 0, z });
const K = COURT.kitchen, L = COURT.halfL, W = COURT.halfW;
// A legal serve and return by the given server.
function opened(server = 'player') {
  const s = server === 'player' ? -1 : 1, sx = serveX(server, 0), r = new Rally(server, sx);
  r.hit(server); r.bounce(P(-sx * 1.5, s * 5)); r.hit(server === 'player' ? 'ai' : 'player'); r.bounce(P(0, -s * 5));
  assert.equal(r.result, null); return r;
}
const serve = (x, z, sx = 1) => { const r = new Rally('player', sx); r.hit('player'); r.bounce(P(x, z)); return r.result && r.result.code; };

test('serve side: right on even, left on odd, mirrored for the opponent', () => {
  assert.deepEqual([serveX('player', 0), serveX('player', 1), serveX('ai', 0), serveX('ai', 1)], [1, -1, -1, 1]);
});
test('serve must land diagonally past the kitchen, kitchen line is a fault', () => {
  assert.equal(serve(-1.5, -5), null); assert.equal(serve(1.5, -5, -1), null);
  assert.equal(serve(1.5, -5), 'serve-box'); assert.equal(serve(-1.5, -5, -1), 'serve-box');
  assert.equal(serve(-1.5, -K), 'serve-kitchen'); assert.equal(serve(-1.5, -1), 'serve-kitchen');
  assert.equal(serve(-1.5, -(K + 0.02)), null);
  assert.equal(serve(-1.5, -L), null, 'baseline is in'); assert.equal(serve(-W, -5), null, 'sideline is in'); assert.equal(serve(0, -5), null, 'centre line is in');
  assert.equal(serve(-1.5, -L - 0.1), 'serve-out'); assert.equal(serve(-W - 0.1, -5), 'serve-out');
  assert.equal(serve(0, 2), 'net');
});
test('two-bounce rule for serve and return', () => {
  let r = new Rally('player', 1); r.hit('player'); assert.equal(r.hit('ai').code, 'two-bounce'); assert.equal(r.result.winner, 'player');
  r = new Rally('player', 1); r.hit('player'); r.bounce(P(-1, -5)); r.hit('ai'); assert.equal(r.hit('player').code, 'two-bounce'); assert.equal(r.result.winner, 'ai');
});
test('kitchen volley is a fault, a bounced ball there is not', () => {
  let r = opened(); r.hit('player'); assert.equal(r.hit('ai', true).code, 'kitchen-volley');
  r = opened(); r.hit('player'); r.bounce(P(0, -1)); assert.equal(r.hit('ai', true), null);
  r = opened(); r.hit('player'); assert.equal(r.hit('ai', false), null); assert.equal(r.lastVolley, 'ai');
  assert.equal(r.kitchenMomentum('ai').loser, 'ai');
});
test('out, net, double bounce, and lines are in', () => {
  let r = opened(); r.hit('player'); assert.equal(r.bounce(P(0, -L - 0.2)).winner, 'ai');
  r = opened(); r.hit('player'); assert.equal(r.bounce(P(W + 0.2, -3)).code, 'out');
  r = opened(); r.hit('player'); assert.equal(r.bounce(P(W, -L)), null);
  r = opened(); r.hit('player'); r.net(); assert.equal(r.bounce(P(0, 1)).msg, 'Into the net');
  r = opened(); r.hit('player'); r.bounce(P(0, -3)); assert.equal(r.bounce(P(0, -6)).winner, 'player');
});
test('only the server scores; side out otherwise', () => {
  const m = new Match('player');
  assert.equal(m.award('ai'), 'sideout'); assert.deepEqual(m.score, { player: 0, ai: 0 }); assert.equal(m.server, 'ai');
  assert.equal(m.award('ai'), 'point'); assert.deepEqual(m.score, { player: 0, ai: 1 }); assert.equal(m.serveX, 1);
});
test('first to 11, win by 2', () => {
  const m = new Match('player'); m.score = { player: 10, ai: 10 };
  assert.equal(m.matchPoint, null);
  assert.equal(m.award('player'), 'point'); assert.equal(m.matchPoint, 'player'); assert.equal(m.winner, null);
  assert.equal(m.award('player'), 'match'); assert.equal(m.winner, 'player');
  const n = new Match('ai'); n.score = { player: 9, ai: 10 }; assert.equal(n.award('ai'), 'match');
});
test('a longer match is won by the side with most of the sets', () => {
  const win = (m, who) => { let o; do o = m.award(who); while (o !== 'set' && o !== 'match'); return o; };
  const m = new Match('player', 11, LENGTHS.classic);
  assert.equal(win(m, 'player'), 'set'); assert.deepEqual([m.score, m.sets, m.server], [{ player: 0, ai: 0 }, { player: 1, ai: 0 }, 'ai']);
  assert.equal(win(m, 'ai'), 'set'); assert.equal(m.server, 'player'); assert.equal(m.winner, null);
  m.score.player = 10; assert.equal(m.setPoint, 'player'); assert.equal(m.matchPoint, 'player');
  assert.equal(m.award('player'), 'match'); assert.equal(m.winner, 'player'); assert.equal(m.past.length, 3); assert.equal(m.award('ai'), 'over');
  const l = new Match('player', 11, LENGTHS.marathon); l.score.player = 10; assert.equal(l.setPoint, 'player'); assert.equal(l.matchPoint, null);
  win(l, 'player'); win(l, 'player'); assert.equal(l.winner, null); assert.equal(win(l, 'player'), 'match'); assert.deepEqual(l.sets, { player: 3, ai: 0 });
  assert.equal(win(new Match('player', 11, LENGTHS.blitz), 'ai'), 'match');
});
