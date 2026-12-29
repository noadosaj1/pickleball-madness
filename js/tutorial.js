// Step-by-step lesson. Each step sets up a drill and counts progress.
export class Tutorial {
  constructor(game, ui, done) { this.game = game; this.ui = ui; this.done = done; this.i = -1; }
  get steps() {
    const g = this.game, across = g.hand > 0 ? 'right' : 'left';
    return [
      { title: 'Move', text: 'Use W, A, S and D to walk around the court. Try all four.', goal: 4, start: () => { g.startDrill('free'); this.seen = new Set(); },
        tick: inp => { const m = inp.move; if (m.x < 0) this.seen.add('a'); if (m.x > 0) this.seen.add('d'); if (m.z < 0) this.seen.add('w'); if (m.z > 0) this.seen.add('s'); this.set(this.seen.size); } },
      { title: 'Swing', text: 'The paddle follows your mouse, and moving the mouse is the swing. The faster you move, the harder you hit.\nSwing up to lift the ball, sideways to angle it. Take five quick swings.', goal: 5, start: () => { g.startDrill('free'); this.fast = false; },
        tick: () => { const s = g.paddle.speed; if (!this.fast && s > 3) { this.fast = true; this.set(this.n + 1); } else if (s < 0.8) this.fast = false; } },
      { title: 'Serve', text: 'The ball floats in front of you. Hold the paddle below it, then swipe up through it.\nServes go diagonally: swipe up and to the left, into the lit court past the kitchen.', goal: 2, start: () => g.startDrill('serve', { sx: 1 }), result: r => r.winner === 'player' },
      { title: 'Serve from the left', text: 'With an odd score you serve from the left side. Now swipe up and to the right.', goal: 1, start: () => g.startDrill('serve', { sx: -1 }), result: r => r.winner === 'player' },
      { title: 'Return the ball', text: `Let the ball bounce once. Move so it comes up on your ${across}, put the paddle just below it and swing up and forward through it. The ring on the court shows where the ball will bounce. Stand a step or two behind it.`, goal: 3, start: () => g.startDrill('feed', { type: 'forehand', pace: 0.85 }), result: r => r.winner === 'player' },
      { title: 'Dink', text: 'The kitchen is the lighter zone by the net. You may step in once the ball has bounced there. Use a slow, short lift to drop it just over the net.', goal: 2, start: () => g.startDrill('feed', { type: 'dink' }), result: r => r.winner === 'player' },
      { title: 'Rules to remember', text: 'The serve must bounce, and so must the return. After that you may volley.\nNever volley while standing in the kitchen or on its line.\nOnly the server scores. First to 11, win by 2.', goal: 0, start: () => g.startDrill('free') },
    ];
  }
  set(n) { if (n === this.n) return; this.n = n; this.show(); if (this.step.goal && n >= this.step.goal && !this.wait) { this.wait = 1.1; this.ui.cheer(); } }
  show() { const s = this.step; this.ui.coach(this.i, this.steps.length, s.title, s.text, s.goal ? `${Math.min(this.n, s.goal)} of ${s.goal}` : '', s.goal ? 'Skip (Space)' : 'Finish (Space)'); }
  next() {
    this.i++; this.wait = 0; this.n = 0;
    if (this.i >= this.steps.length) { this.done(); return; }
    this.step = this.steps[this.i]; this.show(); this.step.start();
  }
  restart() { this.i = -1; this.next(); }
  update(dt, input) {
    if (this.wait) { this.wait -= dt; if (this.wait <= 0) this.next(); return; }
    if (this.step.tick) this.step.tick(input);
  }
  onResult(r) { if (!this.wait && this.step.result && this.step.result(r)) this.set(this.n + 1); }
}
