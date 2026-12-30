import { COURT } from './constants.js';

export const other = s => (s === 'player' ? 'ai' : 'player');
export const sideOf = z => (z >= 0 ? 'player' : 'ai');

// +1 / -1: the x sign of the court a server stands in. Right on even, left on odd.
export function serveX(server, score) {
  const right = score % 2 === 0 ? 1 : -1;
  return server === 'player' ? right : -right;
}

const EPS = 0.004;
export const inCourt = p => Math.abs(p.x) <= COURT.halfW + EPS && Math.abs(p.z) <= COURT.halfL + EPS;

// One rally. Feed it hits and bounces; it answers with a result once decided:
// { winner, loser, code, msg }.
export class Rally {
  constructor(server, sx) {
    this.server = server; this.sx = sx;
    this.hits = 0; this.last = null; this.bounces = 0; this.touchedNet = false;
    this.result = null; this.lastVolley = null;
  }
  fault(loser, code, msg) {
    if (!this.result) this.result = { loser, winner: other(loser), code, msg };
    return this.result;
  }
  // inKitchen: is any part of the hitter's feet on the kitchen or its line?
  hit(who, inKitchen) {
    if (this.result) return this.result;
    const volley = this.hits > 0 && this.bounces === 0;
    if (volley && this.hits <= 2) {
      return this.fault(who, 'two-bounce', this.hits === 1 ? 'Two-bounce rule: let the serve bounce' : 'Two-bounce rule: let the return bounce');
    }
    if (volley && inKitchen) return this.fault(who, 'kitchen-volley', 'Volley in the kitchen');
    this.lastVolley = volley ? who : null;
    this.hits++; this.last = who; this.bounces = 0; this.touchedNet = false;
    return null;
  }
  net() { this.touchedNet = true; }
  kitchenMomentum(who) { return this.result || this.fault(who, 'kitchen-momentum', 'Momentum carried into the kitchen'); }

  bounce(p) {
    if (this.result) return this.result;
    const hitter = this.last, recv = other(hitter);
    if (this.bounces >= 1) return this.fault(recv, 'double-bounce', 'Ball bounced twice');
    if (sideOf(p.z) === hitter) {
      return this.fault(hitter, 'net', this.touchedNet ? 'Into the net' : 'Short of the net');
    }
    if (this.hits === 1) {
      const az = Math.abs(p.z), tx = -this.sx;     // diagonal court
      if (!inCourt(p)) return this.fault(hitter, 'serve-out', az > COURT.halfL + EPS ? 'Serve long' : 'Serve wide');
      if (az <= COURT.kitchen + EPS) return this.fault(hitter, 'serve-kitchen', 'Serve landed in the kitchen');
      if (p.x * tx < -COURT.line / 2 - EPS) return this.fault(hitter, 'serve-box', 'Serve to the wrong court');
    } else if (!inCourt(p)) {
      return this.fault(hitter, 'out', Math.abs(p.z) > COURT.halfL + EPS ? 'Out: long' : 'Out: wide');
    }
    this.bounces = 1;
    return null;
  }
}

// Match lengths. A match of n sets ends when one side has won more than half of them.
export const LENGTHS = { blitz: 1, classic: 3, marathon: 5 };

// Score keeping: only the server scores, sets to 11, win by 2. The first serve of each set alternates.
export class Match {
  constructor(first = 'player', target = 11, best = 1) {
    this.score = { player: 0, ai: 0 }; this.server = this.first = first; this.target = target; this.winner = null;
    this.best = best; this.sets = { player: 0, ai: 0 }; this.past = [];        // past: the score of each finished set
  }
  get serveX() { return serveX(this.server, this.score[this.server]); }
  award(winner) {
    if (this.winner) return 'over';
    if (winner !== this.server) { this.server = winner; return 'sideout'; }
    const a = ++this.score[winner], b = this.score[other(winner)];
    if (a < this.target || a - b < 2) return 'point';
    this.past.push({ ...this.score });
    if (++this.sets[winner] > this.best / 2) { this.winner = winner; return 'match'; }
    this.score = { player: 0, ai: 0 }; this.server = this.first = other(this.first);
    return 'set';
  }
  // Who would win the set, or the match, by winning the next rally, if anyone.
  get setPoint() {
    const a = this.score[this.server] + 1, b = this.score[other(this.server)];
    return !this.winner && a >= this.target && a - b >= 2 ? this.server : null;
  }
  get matchPoint() { const s = this.setPoint; return s && this.sets[s] + 1 > this.best / 2 ? s : null; }
}
