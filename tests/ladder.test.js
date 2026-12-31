import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mulberry } from '../js/vec.js';
import { PHYS } from '../js/constants.js';
import { Game } from '../js/game.js';
import { RIVALS, canPlay, nextBoss, tidyBeaten } from '../js/ladder.js';
import { Follower } from './bot.js';

const play = (r, seeds) => {
  const m = { mine: 0, all: 0, fast: 0, hits: 0, net: 0, wild: 0, high: 0, wide: 0, falls: 0 };
  for (let seed = 1; seed <= seeds; seed++) {
    const rng = mulberry(seed), bot = new Follower(rng, { timing: 0.08, angle: 0.4 }); let over = null;
    const g = new Game((t, d) => {
      if (t === 'matchEnd') over = d;
      if (t === 'hit' && d.who === 'ai') { m.hits++; m.fast += Math.hypot(d.out.x, d.out.z); if (g.ai.z > -3.6) m.net++; if (d.out.y > 8.5) m.high++; }
      if (t === 'bounce' && d.p.z > 0) { m.falls++; if (Math.abs(d.p.x) > 1.6) m.wide++; }
      if (t === 'result') { m.all++; if (d.winner === 'player') { m.mine++; if (d.code !== 'double-bounce') m.wild++; } }
    }, rng);
    g.ai.level = r.ai; g.startMatch('player');
    for (let i = 0; !over && i < 240 * 1500; i++) { g.step(bot.update(PHYS.dt, g)); assert.ok(Math.hypot(g.ai.vx, g.ai.vz) < 4.3, 'human speed'); }
    assert.ok(over, `${r.name} can finish a match`);
  }
  return { won: m.mine / m.all, speed: m.fast / m.hits, net: m.net / m.hits, wild: m.wild / m.all, high: m.high / m.hits, wide: m.wide / m.falls };
};

test('every rival has a picture', () => {
  for (const r of [...RIVALS.map(r => r.id), 'you', 'you-left']) assert.ok(existsSync(new URL(`../img/${r}.webp`, import.meta.url)), r);
});
test('the ladder gets harder, and every boss plays in their own way', () => {
  const b = Object.fromEntries(RIVALS.map(r => [r.id, play(r, 8)])), log = JSON.stringify(b), best = (k, id) => Object.keys(b).every(x => x === id || b[id][k] >= b[x][k]);
  const mean = (...ids) => ids.reduce((s, id) => s + b[id].won, 0) / ids.length;
  assert.ok(b.benny.won > 0.6 && mean('benny', 'skye', 'blaze') > mean('dot', 'rico', 'brick') + 0.05 && mean('dot', 'rico', 'brick') > mean('frost', 'titan', 'ace'), 'harder and harder ' + log);
  for (const id of ['brick', 'flash', 'frost', 'titan', 'ace']) assert.ok(b[id].won < 0.6 && b[id].won > 0.4, id + ' can be beaten, and is no pushover ' + log);
  const easy = Math.max(b.benny.speed, b.dot.speed, b.brick.speed, b.ace.speed, b.frost.speed);
  assert.ok(Math.min(b.blaze.speed, b.titan.speed) > 1.5 + easy && b.titan.wild < b.blaze.wild, 'Blaze and Titan hit hardest, Titan with fewer mistakes ' + log);
  assert.ok(best('high', 'skye'), 'Skye lobs most ' + log); assert.ok(best('wide', 'frost'), 'Frost aims for the lines ' + log);
  assert.ok(Math.min(b.dot.net, b.flash.net) > 1.5 * Math.max(b.benny.net, b.blaze.net, b.titan.net), 'Dot and Flash come to the net ' + log);
  RIVALS.forEach((r, i) => assert.ok(!i || r.sets >= RIVALS[i - 1].sets)); assert.equal(RIVALS.at(-1).sets, 5);
});
test('Rico never plays the same kind of shot twice', () => {
  const g = new Game(() => {}, mulberry(3)); g.ai.level = RIVALS.find(r => r.id === 'rico').ai; let last = -1;
  for (let i = 0; i < 60; i++) { g.ai.wild = 0; g.ai.chooseShot({ ball: { p: { x: 0.4, y: 0.8, z: -5 } } }, { x: 0, z: 6 }); assert.notEqual(g.ai.trick, last); last = g.ai.trick; }
});
test('beaten bosses stay beaten, also from when there were five', () => {
  assert.deepEqual(tidyBeaten(undefined, 0), []); assert.deepEqual(tidyBeaten(undefined, 3), ['benny', 'blaze', 'dot']); assert.deepEqual(tidyBeaten(undefined, 5).at(-1), 'ace');
  assert.deepEqual(tidyBeaten(['ace', 'x', 'benny', 'benny'], 5), ['benny', 'ace']); assert.deepEqual(tidyBeaten('ace'), []);
  const old = tidyBeaten(undefined, 3); assert.equal(RIVALS[nextBoss(old)].id, 'skye');
  assert.deepEqual(RIVALS.map((r, i) => canPlay(i, old) ? r.id : '').filter(Boolean), ['benny', 'skye', 'blaze', 'dot']);
  assert.equal(nextBoss(RIVALS.map(r => r.id)), RIVALS.length); assert.ok(!canPlay(RIVALS.length, []) && canPlay(0, []) && !canPlay(1, []));
});
