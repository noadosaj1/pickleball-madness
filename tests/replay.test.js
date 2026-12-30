import test from 'node:test';
import assert from 'node:assert/strict';
import { mulberry } from '../js/vec.js';
import { PHYS } from '../js/constants.js';
import { Game } from '../js/game.js';
import { LEVELS } from '../js/ai.js';
import { Recorder, Replay, shotCam } from '../js/replay.js';
import { Follower } from './bot.js';

test('every winning shot can be shown again, and only those', () => {
  const by = { player: 0, ai: 0 }; let others = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const rng = mulberry(seed), bot = new Follower(rng, seed % 2 ? { timing: 0.05, angle: 0.3 } : { quick: 4, sloppy: 0.25 }), tape = new Recorder(); let over = false, res = null;
    const g = new Game((t, d) => { tape.event(t, d); if (t === 'result') res = d; if (t === 'matchEnd') over = true; }, rng);
    g.ai.level = LEVELS[seed % 2 ? 'easy' : 'medium']; g.startMatch('player');
    for (let i = 0; !over && i < 240 * 900; i++) {
      g.step(bot.update(PHYS.dt, g)); tape.step(g);
      if (!res || g.phase !== 'dead' || g.t < 1.1) continue;
      assert.equal(tape.ready, res.code === 'double-bounce');
      if (!tape.ready) { others++; res = null; continue; }
      const r = new Replay(tape); by[r.by]++; assert.equal(r.by, res.winner); res = null;
      let secs = 0, seen = []; const dt = 1 / 60;
      while (!r.done) {
        seen.push(...r.advance(dt).map(e => e.type)); secs += dt; const s = r.at(r.t), c = shotCam(r, r.t);
        for (const v of [s.ball.p, s.player.pose.p, s.ai.pose.p, c.eye, c.look]) assert.ok(Number.isFinite(v.x + v.y + v.z));
        assert.ok(Math.hypot(s.ball.p.x - c.eye.x, s.ball.p.y - c.eye.y, s.ball.p.z - c.eye.z) > 0.8, 'the ball keeps clear of the camera');
        assert.ok(Math.abs(c.eye.x) < 7 && Math.abs(c.eye.z) < 12.5, 'inside the fence');
      }
      assert.ok(seen.includes('hit') && seen.filter(t => t === 'bounce').length >= 2, seen.join());
      assert.ok(secs > 1.5 && secs < 5.8, `${secs} s`);
    }
  }
  assert.ok(by.player > 5 && by.ai > 5 && others > 5, JSON.stringify({ by, others }));
});
