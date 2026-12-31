// The rules of padel. Two teams: 'near' is the player's, 'far' the rivals'.
import { COURT } from './court.js';

export const other = t => (t === 'near' ? 'far' : 'near');
export const sideOf = z => (z > 0 ? 'near' : 'far');
const EPS = 0.03;

// One rally. Feed it hits, bounces and walls; it answers with a result once decided:
// { winner, msg } with smash for a ball knocked out of the court, or { fault, msg } or { let } after a serve.
export class Rally {
  // sx: the side the server stands on, 1 or -1 along x. The serve must land in the box across from it.
  constructor(team, sx) { this.server = team; this.sx = sx; this.hits = 0; this.team = this.last = null; this.n = this.w = 0; this.net = false; this.wall = null; this.result = null; this.gone = false; }
  win(team, msg, more) { this.result ||= { winner: team, msg, ...more }; }
  bad(msg) { if (this.hits === 1) this.result ||= { fault: true, msg }; else this.win(other(this.team), msg); }
  // who: 'player', 'mate' or a rival. A serve may not be hit before it bounces.
  hit(who, team) { this.hits++; this.last = who; this.team = team; this.n = this.w = 0; this.net = false; this.wall = null; }
  bounce(p) {
    if (this.result) return;
    const s = sideOf(p.z);
    if (this.n) { this.win(this.team, s === this.team ? 'Back over the net' : 'Bounced twice', { smash: s === this.team }); return; }
    if (s === this.team) { this.bad(this.net ? 'Into the net' : 'Too short'); return; }
    if (this.hits === 1) {
      if (Math.abs(p.z) > COURT.service + EPS) { this.bad('Serve too long'); return; }
      if (p.x * -this.sx < -EPS) { this.bad('Serve in the wrong box'); return; }
      if (this.net) { this.result = { let: true, msg: 'Let, serve again' }; return; }
    }
    this.n = 1;
  }
  touch(kind, p) {
    if (this.result) return;
    const own = sideOf(p.z) === this.team; this.w++; this.wall = kind;
    // Your own glass may help the ball over the net. Every other wall needs a bounce first.
    if (!this.n) { if (!own || kind === 'fence') this.bad(kind === 'glass' ? 'Hit the glass first' : 'Hit the fence first'); } else if (this.hits === 1 && kind === 'fence') this.bad('Serve hit the fence');
  }
  leave() { if (this.gone) return; this.gone = true; if (!this.n) this.bad('Out of the court'); else this.win(this.team, 'Smashed out of the court', { smash: true }); }
}

// games: how many win a set. clear: two games clear, with a tie-break at 6 all. sets: best of.
export const LENGTHS = { blitz: { games: 3, clear: false, sets: 1 }, classic: { games: 6, clear: true, sets: 1 }, marathon: { games: 6, clear: true, sets: 3 } };
const CALLS = ['0', '15', '30', '40'];

// 15, 30, 40, game. At 40 all, one golden point decides. order: who serves, game after game.
export class Score {
  constructor(length = 'blitz', order = ['player', 'a']) {
    this.rule = LENGTHS[length]; this.order = order; this.points = { near: 0, far: 0 }; this.games = { near: 0, far: 0 }; this.sets = { near: 0, far: 0 }; this.past = []; this.played = 0; this.winner = null;
  }
  get total() { return this.points.near + this.points.far; }
  get tiebreak() { return this.rule.clear && this.games.near === 6 && this.games.far === 6; }
  get server() { return this.order[(this.played + (this.tiebreak ? Math.floor((this.total + 1) / 2) : 0)) % this.order.length]; }
  get serverTeam() { return this.server === 'player' || this.server === 'mate' ? 'near' : 'far'; }
  // From the server's right first, then the left. Seen from above the far side is turned around.
  get sx() { return (this.total % 2 ? -1 : 1) * (this.serverTeam === 'near' ? 1 : -1); }
  show(team) { return this.tiebreak ? String(this.points[team]) : CALLS[this.points[team]]; }
  get golden() { return !this.tiebreak && this.points.near === 3 && this.points.far === 3; }

  wins(team, what) {                                        // would the next point win the game, the set or the match?
    const o = other(team), p = this.points[team] + 1; if (this.winner || (this.tiebreak ? p < 7 || p - this.points[o] < 2 : p < 4)) return false; if (what === 'game') return true;
    const g = this.games[team] + 1; if (!this.tiebreak && (g < this.rule.games || (this.rule.clear && g - this.games[o] < 2 && g < 7))) return false;
    return what === 'set' || this.sets[team] + 1 > this.rule.sets / 2;
  }
  award(team) {
    const game = this.wins(team, 'game'), set = this.wins(team, 'set'), match = this.wins(team, 'match');
    if (!game) { this.points[team]++; return 'point'; }
    this.games[team]++; this.points = { near: 0, far: 0 }; this.played++; if (!set) return 'game';
    this.past.push({ ...this.games }); this.sets[team]++; if (match) { this.winner = team; return 'match'; }
    this.games = { near: 0, far: 0 }; return 'set';
  }
}
