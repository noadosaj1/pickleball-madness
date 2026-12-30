import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mulberry } from '../js/vec.js';
import { PHYS } from '../js/constants.js';
import { Game } from '../js/game.js';
import { RIVALS } from '../js/ladder.js';
import { Follower } from './bot.js';

const play = (r, seeds) => {
  const m = { mine: 0, all: 0, fast: 0, hits: 0, net: 0, wild: 0 };
  for (let seed = 1; seed <= seeds; seed++) {
    const rng = mulberry(seed), bot = new Follower(rng, { timing: 0.08, angle: 0.4 }); let over = null;
    const g = new Game((t, d) => {
      if (t === 'matchEnd') over = d;
      if (t === 'hit' && d.who === 'ai') { m.hits++; m.fast += Math.hypot(d.out.x, d.out.z); if (g.ai.z > -3.6) m.net++; }
      if (t === 'result') { m.all++; if (d.winner === 'player') { m.mine++; if (d.code !== 'double-bounce') m.wild++; } }
    }, rng);
    g.ai.level = r.ai; g.startMatch('player');
    for (let i = 0; !over && i < 240 * 1500; i++) { g.step(bot.update(PHYS.dt, g)); assert.ok(Math.hypot(g.ai.vx, g.ai.vz) < 4.3, 'human speed'); }
    assert.ok(over, `${r.name} can finish a match`);
  }
  return { won: m.mine / m.all, speed: m.fast / m.hits, net: m.net / m.hits, wild: m.wild / m.all };
};

test('every rival has a picture', () => {
  for (const r of [...RIVALS.map(r => r.id), 'you', 'you-left']) assert.ok(existsSync(new URL(`../img/${r}.webp`, import.meta.url)), r);
});
test('the ladder gets harder, and every rival plays in their own way', () => {
  const [benny, blaze, dot, brick, ace] = RIVALS.map(r => play(r, 8)), log = JSON.stringify([benny, blaze, dot, brick, ace]);
  assert.ok(benny.won > 0.6 && blaze.won > dot.won && dot.won > brick.won - 0.02, log);
  assert.ok(Math.max(brick.won, ace.won) < 0.6 && Math.min(brick.won, ace.won) > 0.4, log);
  assert.ok(blaze.speed > 2 + Math.max(benny.speed, dot.speed, brick.speed, ace.speed), 'Blaze hits hardest ' + log);
  assert.ok(dot.net > 1.5 * Math.max(benny.net, blaze.net), 'Dot comes to the net ' + log);
  assert.ok(brick.speed < Math.min(benny.speed, blaze.speed, ace.speed), 'Brick takes the pace off ' + log);
  RIVALS.forEach((r, i) => assert.ok(!i || r.sets >= RIVALS[i - 1].sets)); assert.equal(RIVALS.at(-1).sets, 5);
});
