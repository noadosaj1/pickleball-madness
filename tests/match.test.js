import test from 'node:test';
import assert from 'node:assert/strict';
import { COURT, PHYS } from '../js/constants.js';
import { mulberry } from '../js/vec.js';
import { Game } from '../js/game.js';
import { Bot } from './bot.js';

function play(seed, check = () => {}) {
  const rng = mulberry(seed), log = []; let over = null;
  const g = new Game((t, d) => { log.push([t, d]); if (t === 'matchEnd') over = d; }, rng), bot = new Bot(rng);
  g.startMatch(seed % 2 ? 'player' : 'ai');
  for (let i = 0; !over && i < 240 * 60 * 30; i++) { g.step(bot.update(PHYS.dt, g)); check(g); }
  return { over, log, g };
}

test('full matches finish with legal scores and legal serve positions', () => {
  for (const seed of [1, 2, 3]) {
    const { over, log } = play(seed, g => {
      assert.ok(Number.isFinite(g.ball.p.x + g.ball.p.y + g.ball.p.z));
      assert.ok(Math.hypot(g.ai.vx, g.ai.vz) < 2.8, 'opponent runs at human speed');
      if (g.phase === 'serve') {
        assert.ok(g.player.z > COURT.halfL && g.player.x * g.sx > 0 && Math.abs(g.player.x) < COURT.halfW);
        assert.equal(g.sx, g.match.score.player % 2 ? -1 : 1);
      }
    });
    assert.ok(over, 'match ended');
    const a = Math.max(over.score.player, over.score.ai), b = Math.min(over.score.player, over.score.ai);
    assert.ok(a >= 11 && a - b >= 2 && (a === 11 || a - b === 2));
    for (const [t, d] of log) if (t === 'result') assert.equal(d.outcome === 'sideout', d.winner !== d.server);
    assert.ok(log.some(([t, d]) => t === 'result' && d.hits > 6), 'there are real rallies');
    assert.ok(log.some(([t, d]) => t === 'result' && d.loser === 'ai'), 'the opponent makes mistakes');
  }
});

const still = { move: { x: 0, z: 0 }, target: { x: 0.3, y: 0.4 } };
function serveReady(hand = 1) {
  const ev = [], g = new Game((t, d) => ev.push([t, d]), mulberry(1)); g.setHand(hand); g.startDrill('serve');
  for (let i = 0; i < 200; i++) g.step(still);
  assert.equal(g.phase, 'serve'); return { g, ev };
}
test('the serve ball floats with the player and movement is limited', () => {
  const { g } = serveReady();
  const dx = g.ball.p.x - g.player.x;
  for (let i = 0; i < 700; i++) g.step({ ...still, move: { x: 1, z: -1 } });
  assert.ok(Math.abs(g.ball.p.x - g.player.x - dx) < 1e-9);
  assert.ok(g.player.x < COURT.halfW && g.player.z > COURT.halfL);
  for (let i = 0; i < 900; i++) g.step({ ...still, move: { x: -1, z: 1 } });
  assert.ok(g.player.x > 0);
});
test('only an upward swipe through the ball serves, for either hand', () => {
  for (const hand of [1, -1]) {
    const { g, ev } = serveReady(hand), x = 0.3 * hand;
    const drag = (x0, y0, x1, y1, n) => { for (let i = 1; i <= n && g.phase === 'serve'; i++) g.step({ move: { x: 0, z: 0 }, target: { x: x0 + (x1 - x0) * i / n, y: y0 + (y1 - y0) * i / n } }); };
    drag(x, 0.4, x + 0.6, 0.4, 60); drag(x + 0.6, 0.4, x + 0.6, 1.3, 60);
    drag(x + 0.6, 1.3, x, 1.3, 60); drag(x, 1.3, x, 0.3, 40);          // down through the ball
    assert.equal(g.phase, 'serve');
    drag(x, 0.3, x, 0.3, 30); drag(x, 0.3, x, 1.3, 48);
    assert.equal(g.phase, 'rally');
    assert.equal(ev.filter(e => e[0] === 'hit').length, 1);
  }
});
test('the ball machine feeds every type into play', () => {
  for (const type of ['drive', 'forehand', 'backhand', 'dink', 'volley', 'lob']) {
    const land = [], g = new Game((t, d) => { if (t === 'bounce' && g.rally.hits === 4 && g.rally.bounces === 1 && !g.rally.result) land.push(d.p); }, mulberry(2));
    g.startDrill('feed', { type });
    for (let i = 0; i < 240 * 20; i++) g.step({ ...still, target: { x: 1.3, y: 2.2 } });
    assert.ok(land.length >= 3, type); for (const p of land) assert.ok(p.z > 0 && p.z < COURT.halfL && Math.abs(p.x) < COURT.halfW, type);
  }
});
