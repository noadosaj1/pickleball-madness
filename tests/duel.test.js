import test from 'node:test';
import assert from 'node:assert/strict';
import { mulberry } from '../js/vec.js';
import { PHYS } from '../js/constants.js';
import { Game } from '../js/game.js';
import { Duel } from '../js/duel.js';
import { Recorder, Replay } from '../js/replay.js';
import { Follower } from './bot.js';

// Two devices with a delayed line between them. delay and jitter in seconds, one way.
function pair(seed, { delay = 0.04, jitter = 0.02, sets = 1, minutes = 20 } = {}) {
  const line = [], rng = mulberry(seed), P = PHYS.dt; let now = 0, last = [0, 0];
  const sides = [0, 1].map(i => {
    const s = { log: [], over: null, jumps: 0 };
    s.game = new Game((t, d) => { if (t === 'result') s.log.push(d); if (t === 'matchEnd') s.over = d; }, mulberry(seed + i));
    s.duel = new Duel(s.game, m => { const at = last[i] = Math.max(last[i], now + delay + rng() * jitter); line.push({ at, to: 1 - i, m: JSON.stringify(m) }); }, { host: i === 0, sets });
    s.duel.rtt = delay * 2 + jitter; s.bot = new Follower(mulberry(seed * 9 + i), { timing: 0.08, angle: 0.4 }); s.duel.begin(); return s;
  });
  sides[1].duel.ready(); let begun = false;
  for (; now < minutes * 60 && !(sides[0].over && sides[1].over); now += P) {
    if (!begun && now > 0.5) { begun = true; sides[0].duel.ready(); }
    for (let k = 0; k < line.length;) if (line[k].at <= now) { const [x] = line.splice(k, 1); sides[x.to].duel.receive(JSON.parse(x.m)); } else k++;
    for (const s of sides) s.game.step(s.bot.update(P, s.game));
  }
  return sides;
}
const swap = s => ({ player: s.ai, ai: s.player });

for (const [name, o] of [['on a fast line', { delay: 0.01, jitter: 0.004 }], ['on a slow line', { delay: 0.09, jitter: 0.05 }], ['best of three', { sets: 3, minutes: 45 }]]) {
  test(`two devices agree on every point ${name}`, () => {
    let rallies = 0, hits = 0;
    for (const seed of [1, 2]) {
      const [a, b] = pair(seed, o); assert.ok(a.over && b.over, `match ends, ${a.log.length} ${b.log.length} ${a.game.phase} ${b.game.phase}`);
      assert.equal(a.log.length, b.log.length);
      a.log.forEach((r, i) => { const q = b.log[i]; assert.deepEqual([r.winner, r.code, r.outcome, r.score], [q.loser, q.code, q.outcome, swap(q.score)]); rallies++; hits += r.hits; });
      assert.deepEqual(a.over.sets, swap(b.over.sets)); assert.notEqual(a.over.winner, b.over.winner);
    }
    assert.ok(hits / rallies > 2.5, `real rallies: ${hits / rallies} hits`);
  });
}
test('nonsense from the other device is ignored', () => {
  const g = new Game(), d = new Duel(g, () => {}, { host: true, sets: 1 }); d.begin(); d.ready();
  for (const m of [{ t: 'ready' }, { t: 's', p: [NaN, 1, 2] }, { t: 's' }, { t: 'hit', n: 1, p: 'x' }, { t: 'hit', n: 1, p: [1e9, 0, 0], v: [0, 0, 0], w: [0, 0, 0] }, { t: 'claim', n: 1, r: { winner: 'me' } }, { t: 'next', n: 9 }, { t: 'huh' }]) d.receive(m);
  for (let i = 0; i < 500; i++) g.step({ move: { x: 0, z: 0 }, target: { x: 0.3, y: 0.9 } });
  assert.equal(d.n, 1); assert.deepEqual(g.match.score, { player: 0, ai: 0 }); assert.ok(Number.isFinite(g.ball.p.x + g.ai.x));
});
test('both devices replay a winning shot, and the next point waits for the slower one', () => {
  for (const delay of [0.02, 0.09]) {
    const line = [], P = PHYS.dt, last = [0, 0]; let now = 0, shown = 0;
    const sides = [0, 1].map(i => {
      const s = { tape: new Recorder(), film: null, over: null, n: 0, cut: 0, slow: i ? 1 : 3 };
      s.game = new Game((t, d) => { if (t === 'setup' && s.film) s.cut++; s.tape.event(t, d); if (t === 'matchEnd') s.over = d; }, mulberry(5 + i));
      s.duel = new Duel(s.game, m => { last[i] = Math.max(last[i], now + delay); line.push({ at: last[i], to: 1 - i, m: JSON.stringify(m) }); }, { host: i === 0, sets: 1 });
      s.duel.rtt = delay * 2; s.bot = new Follower(mulberry(45 + i), { timing: 0.05, angle: 0.3 }); s.duel.begin(); return s;
    });
    sides[0].duel.ready(); sides[1].duel.ready();
    for (; now < 1500 && !(sides[0].over && sides[1].over); now += P) {
      while (line.length && line[0].at <= now) { const [x] = line.splice(0, 1); sides[x.to].duel.receive(JSON.parse(x.m)); line.sort((a, b) => a.at - b.at); }
      for (const s of sides) {
        if (s.film) {                                       // the side with slow = 1 looks three times as long
          s.film.advance(P * s.slow); assert.equal(sides[0].duel.n - sides[1].duel.n <= 1 && s.duel.n, s.n, 'nobody moves on during a replay');
          if (s.film.done) { s.film = null; s.duel.watch(false); s.game.next(); }
          continue;
        }
        s.game.step(s.bot.update(P, s.game)); s.tape.step(s.game);
        if (s.tape.ready && s.game.phase === 'dead' && s.game.t > 1.3 && s.n !== s.duel.n) {
          s.film = new Replay(s.tape); s.n = s.duel.n; s.duel.watch(true); shown++; const f = s.film.frames;
          for (let k = 1; k < f.length; k++) assert.ok(Math.hypot(f[k].ball.p.x - f[k - 1].ball.p.x, f[k].ball.p.y - f[k - 1].ball.p.y, f[k].ball.p.z - f[k - 1].ball.p.z) < 0.14, 'the ball never jumps');
          assert.equal(s.film.events.filter(e => e.type === 'bounce' && e.at <= s.tape.end).length, 2);
        }
      }
    }
    assert.ok(sides[0].over && sides[1].over && shown > 10 && shown % 2 === 0, `${shown} replays`); assert.equal(sides[0].cut + sides[1].cut, 0);
  }
});
