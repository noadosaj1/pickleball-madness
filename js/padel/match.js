// A padel match against the computer, singles or doubles. It adds serving, rules, score and the
// other players to the test court in game.js. No browser code.
import { COURT, PHYS, setCourt } from './court.js';
import { outside, solveShotOver, stepBall } from './physics.js';
import { PadelGame } from './game.js';
import { Rally, Score, other } from './rules.js';
import { Bot, LEVELS } from './bot.js';
import { PLANE } from '../paddle.js';
import { SWING, sideways } from '../swing.js';
import { V, clamp, copy, len, lerp, smooth } from '../vec.js';

const SERVE_Y = 0.8, SERVE = [[1, 3.2], [2, 4.4], [4, 5.4], [8, 6], [13, 6.6], [17, 7.6]];
const curve = x => { let [a, b] = SERVE[0]; for (const [c, d] of SERVE) { if (x <= c) return c === a ? d : lerp(b, d, clamp((x - a) / (c - a), 0, 1)); a = c; b = d; } return b; };
// An underhand serve across the net into the box on the other side. Harder swipes go deeper, and too hard is too long.
export function planServe(p, swing, sx) {
  const s = Math.min(swing.peak, 17), t = sideways(swing.dir), W = COURT.halfW, tx = -sx * W * 0.5 + t * (W * 0.5 - 0.35), tz = -curve(s), d = Math.hypot(tx - p.x, tz - p.z), w = V((tz - p.z) / d * 12, 0, 0);
  return { ...solveShotOver(p, tx, tz, 0.25, d / (8.5 + 0.55 * s), w), w };
}

export class PadelMatch extends PadelGame {
  // mate: extra strengths of the teammate, see MATES in cast.js. auto: a Bot level that plays for the player, for tests.
  startMatch({ doubles = false, level = 'easy', length = 'blitz', mate = {}, auto = null } = {}) {
    setCourt(doubles ? 'doubles' : 'singles'); const L = LEVELS[level]; this.doubles = doubles; this.level = level;
    this.a = new Bot('a', 'far', L, this.rng); this.b = doubles ? new Bot('b', 'far', L, this.rng) : null;
    this.mate = doubles ? new Bot('mate', 'near', { ...L, wall: Math.min(L.wall, 0.15), miss: Math.min(L.miss, 0.05), net: Math.max(0.3, L.net), ...mate }, this.rng) : null;
    this.auto = auto && new Bot('player', 'near', LEVELS[auto] || auto, this.rng);
    this.bots = [this.a, this.b, this.mate, this.auto].filter(Boolean); this.score = new Score(length, doubles ? ['player', 'a', 'mate', 'b'] : ['player', 'a']);
    this.stats = { rallies: 0, longest: 0, top: 0, walls: 0, smashes: 0 }; this.second = false; this.mustBounce = false; this.beginPoint(true);
  }
  bot(id) { return this.bots.find(b => b.id === id); }
  team(id) { return id === 'player' || id === 'mate' ? 'near' : 'far'; }
  me() { return this.auto || this.player; }
  foesOf(team) { return team === 'far' ? [this.me(), this.mate].filter(Boolean) : [this.a, this.b].filter(Boolean); }

  beginPoint(first) {
    this.phase = 'setup'; this.t = 0; this.ballOn = false; this.shot = null; this.clearPlan(); this.r = null; this.mine = true;
    const s = this.score, sx = s.sx, near = s.serverTeam === 'near', box = -sx, W = COURT.halfW, p = this.player, H = this.hand; let to;
    // Each player always receives on the same side: the right for a right-hander, so that forehands meet in the middle for the pair.
    this.server = s.server; this.receiver = !this.doubles ? (near ? 'a' : 'player') : near ? (box < 0 ? 'a' : 'b') : box * H > 0 ? 'player' : 'mate';
    if (near) to = this.server === 'player' ? { x: sx * W * 0.45, z: 7.7 } : { x: -sx * W * 0.5, z: 3 };
    else to = this.receiver === 'player' ? { x: box * W * 0.5 - (this.doubles ? 0 : 0.3 * H), z: 8.9 } : { x: H * W * 0.5, z: 6 };
    if (this.auto) this.auto.place(-to.x, -to.z, first);
    this.glide = { fx: first ? to.x : p.x, fz: first ? to.z : p.z, tx: to.x, tz: to.z, dur: first ? 0.4 : 0.9 }; p.vx = p.vz = 0;
    if (this.mate) {
      const m = -Math.sign(to.x); this.mateSide = m; this.mate.half = -m;                // world side, and the same in its own view
      const z = this.server === 'mate' ? 7.7 : near ? 3 : this.receiver === 'mate' ? 8.9 : 6; this.mate.place(-m * W * 0.5, -z, first);
    }
    // The far team, in its own view, which is the same as the court's
    if (near) { const f = this.bot(this.receiver); if (this.doubles) { this.a.half = -1; this.b.half = 1; this.a.place(-W * 0.5, -6, first); this.b.place(W * 0.5, -6, first); } f.place(box * W * 0.5, -8.9, first); } else { const f = this.bot(this.server); f.half = this.doubles ? sx : 0; f.place(sx * W * 0.45, -7.7, first); if (this.doubles) { const o = f === this.a ? this.b : this.a; o.half = -sx; o.place(-sx * W * 0.5, -3, first); } }
    this.out('setup', {});
  }
  readyToServe() {
    this.t = 0; this.r = new Rally(this.score.serverTeam, this.score.sx); this.ballOn = true; this.ball.v = V(); this.ball.w = V(); const b = this.bot(this.server);
    if (b) { this.phase = 'botServe'; b.serve(b.team === 'near' ? -this.score.sx : this.score.sx, this.second); this.ball.p = b.held(); } else { this.phase = 'serve'; this.armed = false; this.pending = 0; this.serveY = undefined; this.floatBall(); }
    this.out('serve', { who: this.server, second: this.second });
  }
  floatBall() { const p = this.player; this.ball.p = V(p.x + 0.3 * this.hand, SERVE_Y + 0.015 * Math.sin(this.t * 2.6), p.z - PLANE - 0.07); }
  // As in ../game.js: an upward swipe through the floating ball serves it.
  tryServe() {
    const pd = this.paddle, b = this.ball, s = this.swing.cur, y = pd.y, was = this.serveY; this.serveY = y; if (y < b.p.y - 0.03) this.armed = true; if (!this.armed || was === undefined) return;
    if (!this.pending) {
      if (!(was <= b.p.y && y >= b.p.y) || pd.vy < SWING.start * 0.8 || !s || !s.dir) return;
      if (Math.abs(b.p.x - this.player.x - pd.x) > 0.55) { this.armed = false; return; } this.pending = this.clock;
    }
    if (this.swing.rising && this.clock - this.pending < 0.04) return;
    this.pending = 0; s.used = true; this.launch('player', planServe(b.p, s, this.score.sx));
  }
  // Any hit that is not a swipe in a rally: every serve and every hit of a computer player.
  launch(who, shot) {
    const b = this.ball, speed = len(shot.v) * 0.72; b.v = copy(shot.v); b.w = copy(shot.w); this.phase = 'rally'; this.shot = null; this.sinceHit = 0; this.clearPlan(); this.struck(who, shot);
    this.out('hit', { who, smash: !!shot.smash, serve: this.r.hits === 1, p: copy(b.p), speed, q: 0, out: copy(b.v), n: null, timing: 0 });
  }

  // Someone hit the ball: count it, then everyone on the other side decides who takes it.
  struck(who, shot) {
    const r = this.r, team = this.team(who), z = Math.abs(this.ball.p.z), b = this.bot(who); if (who === 'player' && r.wall) this.stats.walls++; if (who === 'player' && shot.smash) this.stats.smashes++;
    if (who === 'player') this.stats.top = Math.max(this.stats.top, len(shot.v));
    r.hit(who, team); this.look(); this.mustBounce = r.hits === 1; const land = this.plan.bounces[0], deep = land && Math.abs(land.z) > 6.4;
    // A good deep ball is the moment to take the net together, less often when alone, with nobody to cover the back. After hitting from the back otherwise, stay there.
    const mates = team === 'near' ? [this.mate, this.auto] : [this.a, this.b]; for (const m of mates) if (m) { m.drop(); m.up = z < 5.2 || (r.hits > 1 && deep && this.rng() < m.level.net * (this.doubles ? 1 : 0.5)) || (r.hits === 1 && m.level.net > 0.6 && this.doubles); }
    if (this.mate && team === 'near') this.mate.up ||= this.player.z < 4.8;
    if (b) b.up = z < 5.2 || (b.up && b.level.net > 0); this.assign(other(team));
  }
  assign(team) {
    const serve = this.r.hits === 1, now = this.clock, foes = team === 'far' ? [this.a, this.b].filter(Boolean) : [this.mate, this.auto].filter(Boolean), offers = foes.map(f => ({ f, plan: f.choose(this.plan, serve, now) }));
    if (team === 'near') this.mine = !this.mate || this.yours(offers.find(o => o.f === this.mate)?.plan, serve);
    let pick;
    if (serve) pick = offers.find(o => o.f.id === this.receiver); else if (team === 'near') pick = offers.find(o => o.f === (this.mine ? this.auto : this.mate));
    else pick = offers.reduce((a, b) => (this.value(b) > this.value(a) ? b : a));
    for (const o of offers) o.f.take(o === pick ? o.plan : null, now);
    if (this.mate && team === 'near') this.out('call', { mine: this.mine });
  }
  value({ f, plan }) { return plan ? plan.value + (plan.p.x * f.half > -0.3 ? 0.8 : 0) : -99; }
  // Doubles: is this ball for the player? The one whose half it comes to, unless only the other can get there.
  yours(plan, serve) {
    if (serve) return this.receiver === 'player'; const s = this.spot; if (!s) return !plan || plan.slack < -0.3;
    const me = this.me(), left = s.t - this.clock - 0.3 - Math.max(0, Math.hypot(this.stand.x - me.x, this.stand.z - me.z) - 0.4) / 4, on = s.x * -this.mateSide > -0.15;
    return on ? left > -0.45 || !plan || plan.slack < -0.1 : !!plan && plan.slack < -0.5 && left > 0.1;
  }

  get playable() { return this.live && !(this.r.hits === 1 && (!this.r.n || this.receiver !== 'player')); }
  event(type, d) {
    const r = this.r; if (!r) return; if (type === 'bounce') { r.bounce(d.p); if (r.team === 'far') this.landing = null; } else if (type === 'wall') r.touch(d.kind, d.p); else { r.net = true; this.recheck = true; }
    this.out(type, d);
  }
  settle() {
    const r = this.r, x = r.result; this.phase = 'dead'; this.t = 0; const d = { ...x, hits: r.hits };
    if (x.let) d.outcome = 'let'; else if (x.fault && !this.second) { d.outcome = 'fault'; this.second = true; } else {
      if (x.fault) { d.winner = other(r.team); d.msg = 'Double fault'; }
      this.second = false; this.stats.rallies++; this.stats.longest = Math.max(this.stats.longest, r.hits); d.outcome = this.score.award(d.winner);
    }
    this.last = d; this.out('result', d);
  }

  movePlayer(dt, move) {
    const p = this.player;
    if (this.auto) { p.x = this.auto.x; p.z = this.auto.z; return; }
    if (this.phase === 'setup') { const g = this.glide, k = smooth(0, g.dur, this.t); p.x = lerp(g.fx, g.tx, k); p.z = lerp(g.fz, g.tz, k); p.vx = p.vz = 0; return; }
    super.movePlayer(dt, move);
    if (this.phase === 'serve') { const s = this.score.sx, x = clamp(p.x * s, 0.2, COURT.halfW - 0.5); if (x !== p.x * s) { p.x = x * s; p.vx = 0; } const z = clamp(p.z, COURT.service + 0.2, 9); if (z !== p.z) { p.z = z; p.vz = 0; } }
  }
  step(input) {
    if (!this.score || this.mode === 'practice') { super.step(input); return; }
    if (this.phase === 'idle' || this.phase === 'over') return;
    const dt = PHYS.dt, pd = this.paddle; this.t += dt; this.clock += dt;
    this.moveArm(dt); this.movePlayer(dt, input.move); pd.holdDepth = this.phase === 'serve' || this.phase === 'setup';
    pd.step(dt, input.target, this.player, V(this.player.vx, 0, this.player.vz)); this.swing.update(this.clock, pd.x, pd.y, pd.vx, pd.vy, this.eta());
    // The teammate covers the half that the player leaves free.
    if (this.mate && this.phase === 'rally' && this.me().x * this.mateSide > 0.8) { this.mateSide = -this.mateSide; this.mate.half = -this.mateSide; }
    for (const b of this.bots) { const h = b.update(dt, this); if (h && (this.phase === 'botServe' || (this.phase === 'rally' && !this.r.result && this.r.team !== b.team))) this.launch(b.id, h); }
    if (this.phase === 'setup') { if (this.t >= this.glide.dur && (this.t > 2.2 || this.bots.every(b => Math.hypot(b.goal.x - b.at.x, b.goal.z - b.at.z) < 0.25))) this.readyToServe(); return; }
    if (this.phase === 'serve') { this.floatBall(); this.tryServe(); return; }
    if (this.phase === 'botServe') { const b = this.bot(this.server); this.ball.p = b.held(); return; }
    if (this.phase === 'rally') this.swingHit();
    stepBall(this.ball, dt, this.onBall); const r = this.r; if (this.recheck) { this.recheck = false; if (this.phase === 'rally' && !r.result) { this.look(); this.assign(other(r.team)); } }
    this.sinceHit += dt; if (outside(this.ball.p)) { if (!r.gone) this.out('gone', { p: copy(this.ball.p) }); r.leave(); }
    if (this.sinceHit > 7 && !r.result) r.bad(r.net ? 'Into the net' : 'Too short');
    if (this.phase === 'rally' && r.result) this.settle();
    else if (this.phase === 'dead' && this.t > (this.last.outcome === 'fault' || this.last.outcome === 'let' ? 1.2 : 2)) { if (this.score.winner) { this.phase = 'over'; this.ballOn = false; this.out('matchEnd', { winner: this.score.winner, score: this.score, stats: this.stats }); } else this.beginPoint(); }
  }
}
