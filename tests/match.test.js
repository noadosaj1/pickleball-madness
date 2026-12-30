import test from 'node:test';
import assert from 'node:assert/strict';
import { COURT, PHYS } from '../js/constants.js';
import { clamp, mulberry } from '../js/vec.js';
import { Game } from '../js/game.js';
import { LEVELS } from '../js/ai.js';
import { Bot, Follower } from './bot.js';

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
      assert.ok(Math.hypot(g.ai.vx, g.ai.vz) < 3.6, 'opponent runs at human speed');
      if (g.phase === 'serve') {
        assert.ok(g.player.z > COURT.halfL && g.player.x * g.sx > 0 && Math.abs(g.player.x) < COURT.halfW);
        assert.equal(g.sx, g.match.score.player % 2 ? -1 : 1);
      }
    });
    assert.ok(over, 'match ended');
    const a = Math.max(over.score.player, over.score.ai), b = Math.min(over.score.player, over.score.ai);
    assert.ok(a >= 11 && a - b >= 2 && (a === 11 || a - b === 2));
    for (const [t, d] of log) if (t === 'result') assert.equal(d.outcome === 'sideout', d.winner !== d.server);
    assert.ok(log.some(([t, d]) => t === 'result' && d.hits > 5), 'there are real rallies');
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

// Feed one ball and swipe with the mouse. late: seconds after the ball arrives,
// wide: how far from the ball the racket is held, ang: 0 = straight up, + = right.
function swipe({ late = 0, wide = 0, ang = 0, speed = 4.5, windup = false, seed = 4, type = 'forehand' }) {
  let hit = null, landed = null, cross = null;
  for (const live of [false, true]) {
    const g = new Game((t, d) => {
      if (!live) return;
      if (t === 'hit' && d.who === 'player') hit = { ...d, from: d.p }; else if (t === 'bounce' && hit && !landed) landed = d.p;
    }, mulberry(seed));
    g.startDrill('feed', { type, pace: 0.85 });
    const dx = Math.sin(ang), dy = Math.cos(ang);
    for (let i = 0; i < 240 * 6 && !landed; i++) {
      const t = i / 240; let target = { x: 1.3, y: 2.2 };
      if (live) {
        const s = t - cross.t - late; let d = Math.max(-0.3, Math.min(0.4, s * speed));
        if (windup && s < -0.12) d = clamp(0.1 - (s + 0.3) * 4, -0.3, 0.1);
        target = { x: cross.x + wide + dx * d, y: cross.y + dy * d };
      }
      g.step({ move: { x: 0, z: 0 }, target });
      if (!live && g.phase === 'rally' && g.rally.bounces === 1 && g.ball.p.z >= g.player.z - 1) { cross = { t, x: g.ball.p.x - g.player.x, y: g.ball.p.y }; break; }
    }
  }
  return { hit, landed };
}
const good = p => p && p.z < 0 && p.z > -COURT.halfL && Math.abs(p.x) < COURT.halfW;

test('a swipe hits and lands in, even early, late, badly placed or after a backswing', () => {
  for (const late of [-0.15, -0.08, 0, 0.06]) for (const wide of [-0.35, 0, 0.35]) for (const windup of [false, true]) {
    const { hit, landed } = swipe({ late, wide, windup });
    assert.ok(hit && hit.swing, `no hit at ${late}s ${wide}m ${windup}`); assert.ok(good(landed), `not in at ${late}s ${wide}m ${windup}: ${JSON.stringify(landed)}`);
  }
});
test('the ball goes where the swipe points: 120 shaky swipes left, straight and right', () => {
  const rng = mulberry(7); let ok = 0, n = 0;
  for (let i = 0; i < 40; i++) for (const way of [-1, 0, 1]) {
    const { hit, landed } = swipe({ ang: way * 0.95 + (rng() - 0.5) * 0.3, late: (rng() - 0.5) * 0.12, wide: (rng() - 0.5) * 0.4, speed: 3 + rng() * 5, seed: 1 + i });
    n++; if (hit && landed && good(landed) && (way ? landed.x * way > 0.6 : Math.abs(landed.x) < 1.3)) ok++;
  }
  assert.ok(ok / n >= 0.95, `${ok} of ${n}`);
});
test('swipe speed sets depth and power, and a wild one can still go long', () => {
  const soft = swipe({ speed: 1.8 }), mid = swipe({ speed: 4 }), hard = swipe({ speed: 9 });
  assert.ok(soft.landed.z > mid.landed.z + 0.8 && mid.landed.z > hard.landed.z + 0.3);
  assert.ok(-hard.hit.out.z > -mid.hit.out.z + 2);
});
test('the help never makes the racket jump, and it still meets the ball', () => {
  let v = 0, a = 0, hits = 0, off = 0, last = null;
  for (const seed of [1, 2]) {
    const rng = mulberry(seed), bot = new Follower(rng, { timing: 0.09, angle: 0.4 }); let over = false;
    const g = new Game((t, d) => {
      if (t === 'matchEnd') over = true;
      if (t !== 'hit' || d.who !== 'player' || !d.swing || d.again || g.rally.hits < 2) return;
      hits++; if (Math.hypot(d.p.x - g.paddle.pose.p.x, d.p.y - g.paddle.pose.p.y) > 0.3) off++;
    }, rng);
    g.startMatch('player'); last = null;
    for (let i = 0; !over && i < 240 * 900; i++) {
      g.step(bot.update(PHYS.dt, g));
      const o = [g.paddle.ox, g.paddle.oy, g.paddle.oz], w = last && o.map((c, k) => (c - last.o[k]) / PHYS.dt);
      if (w && g.phase === 'rally') { v = Math.max(v, Math.hypot(...w)); if (last.w) a = Math.max(a, Math.hypot(...w.map((c, k) => c - last.w[k])) / PHYS.dt); }
      last = { o, w };
    }
  }
  assert.ok(hits > 60, `${hits} hits`);
  assert.ok(v < 10, `help moves at ${v} m/s`); assert.ok(a < 400, `and speeds up at ${a} m/s2`);
  assert.ok(off / hits < 0.05, `${off} of ${hits} hits away from the racket`);
});
test('following the ball with the mouse still hits it, high balls too, and the feet stop after the hit', () => {
  for (const type of ['lob', 'forehand', 'drive']) for (const walk of [true, false]) {
    let feeds = 0, hits = 0, bumps = 0, from = null, drift = 0;
    for (const seed of [1, 2, 3]) {
      const rng = mulberry(seed), bot = new Follower(rng, { walk });
      const g = new Game((t, d) => {
        if (t === 'feed') { feeds++; from = null; }
        if (t === 'hit' && d.who === 'player' && !d.again) { if (d.swing) hits++; else bumps++; from = { x: g.player.x, z: g.player.z }; }
        if (t === 'result' && from) { drift = Math.max(drift, Math.hypot(g.player.x - from.x, g.player.z - from.z)); from = null; }
      }, rng);
      g.startDrill('feed', { type, pace: 0.85 });
      for (let i = 0; i < 240 * 60; i++) g.step(bot.update(PHYS.dt, g));
    }
    // Drives out of reach are up to the player's own feet.
    if (type !== 'drive' || walk) assert.ok(hits / feeds > (walk ? 0.8 : 0.5), `${type} ${walk}: ${hits} of ${feeds}`);
    assert.ok(bumps / feeds < 0.08, `${type} ${walk}: ${bumps} bumps`); assert.ok(drift < 0.8, `${type} ${walk}: walked on ${drift} m`);
  }
});
test('in a match too, a mouse that follows the ball swings at it instead of bumping it', () => {
  let shots = 0, swings = 0, bumps = 0;
  for (const seed of [1, 2, 3]) {
    const rng = mulberry(seed), bot = new Follower(rng, { timing: 0.08, angle: 0.4 }); let over = null;
    const g = new Game((t, d) => {
      if (t === 'matchEnd') over = d;
      if (t === 'hit' && !d.again) { if (d.who === 'ai') shots++; else if (!d.swing) bumps++; else if (g.rally.hits > 1) swings++; }
    }, rng);
    g.startMatch('player');
    for (let i = 0; !over && i < 240 * 900; i++) g.step(bot.update(PHYS.dt, g));
    assert.ok(over);
  }
  assert.ok(swings / shots > 0.78, `${swings} of ${shots}`); assert.ok(bumps / shots < 0.04, `${bumps} bumps in ${shots}`);
});
test('the player only moves when the keys say so', () => {
  const rng = mulberry(1), bot = new Follower(rng, { walk: false }), g = new Game(() => {}, rng); let at = null;
  g.startDrill('feed', { type: 'drive', pace: 0.85 });
  for (let i = 0; i < 240 * 40; i++) {
    g.step(bot.update(PHYS.dt, g));
    if (g.phase === 'setup') at = null;
    else if (!at) at = { x: g.player.x, z: g.player.z }; else assert.ok(Math.hypot(g.player.x - at.x, g.player.z - at.z) < 1e-9);
  }
});
test('a racket that points away from the ball is left alone, near the ball it is helped', () => {
  for (const side of [-1, 1]) {
    let pull = 0, hits = 0, feeds = 0; const g = new Game((t, d) => { if (t === 'feed') feeds++; if (t === 'hit' && d.who === 'player') hits++; }, mulberry(3));
    g.setHand(side); g.startDrill('feed', { type: 'forehand', pace: 0.85 });
    for (let i = 0; i < 240 * 20; i++) {
      const eta = g.phase === 'rally' && g.rally.last === 'ai' && g.rally.bounces ? g.eta() : 1;   // pointing to the other side, and swinging there
      g.step({ move: { x: 0, z: 0 }, target: { x: -0.6 * side, y: 0.5 + clamp((0.08 - eta) * 4.5, 0, 0.6) } });
      pull = Math.max(pull, Math.hypot(g.paddle.ox, g.paddle.oy));
    }
    assert.ok(feeds > 4); assert.equal(hits, 0); assert.ok(pull < 0.12, `pulled ${pull} m`);
  }
  for (const wide of [-0.5, 0.5]) assert.ok(swipe({ wide }).hit?.swing, `no hit from ${wide} m`);
});
test('a ball much too far away is an honest miss', () => {
  for (const wide of [-2.2, -1.3, 1.3, 2.2]) assert.ok(!swipe({ wide }).hit, `hit from ${wide} m`);
});
test('not swinging, or swinging far too early or late, is a miss', () => {
  assert.ok(!swipe({ late: 5 }).hit?.swing); assert.ok(!swipe({ late: 0.6 }).hit?.swing); assert.ok(!swipe({ late: -0.8 }).hit?.swing);
});
test('a serve goes into the right court for any reasonable upward swipe', () => {
  for (const sx of [1, -1]) for (const ang of [-0.5, 0, 0.5]) for (const speed of [2.5, 5, 9]) for (const wide of [-0.3, 0, 0.3]) {
    let code = null; const g = new Game((t, d) => { if (t === 'result') code = d.code; }, mulberry(3));
    g.startDrill('serve', { sx });
    for (let i = 0; i < 240 * 4 && !code; i++) {
      const d = Math.max(-0.35, Math.min(0.45, (i / 240 - 1) * speed));
      g.step({ move: { x: 0, z: 0 }, target: { x: 0.3 + wide + Math.sin(ang) * d, y: 0.8 + Math.cos(ang) * d } });
    }
    assert.equal(code, 'in', `sx ${sx} angle ${ang} speed ${speed} wide ${wide}`);
  }
});

test('the three rivals are clearly easier and harder than each other', () => {
  const share = level => {
    let mine = 0, all = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const rng = mulberry(seed), bot = new Follower(rng, { timing: 0.08, angle: 0.4 }); let over = null;
      const g = new Game((t, d) => { if (t === 'matchEnd') over = d; }, rng); g.ai.level = LEVELS[level]; g.startMatch('player');
      for (let i = 0; !over && i < 240 * 900; i++) { g.step(bot.update(PHYS.dt, g)); assert.ok(Math.hypot(g.ai.vx, g.ai.vz) < 4.3, 'human speed'); }
      mine += g.match.score.player; all += g.match.score.player + g.match.score.ai;
    }
    return mine / all;
  };
  const e = share('easy'), m = share('medium'), h = share('hard');
  assert.ok(e > m + 0.15 && m > h + 0.08, `easy ${e}, medium ${m}, hard ${h}`); assert.ok(e > 0.7);
});
