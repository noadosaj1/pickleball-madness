// Step-by-step lesson. Each step sets up a drill and counts progress.
export class Tutorial {
  constructor(game, touch, ui, done) { this.game = game; this.touch = touch; this.ui = ui; this.done = done; this.i = -1; }
  get steps() {
    const g = this.game, across = g.hand > 0 ? 'right' : 'left', other = g.hand > 0 ? 'left' : 'right', t = this.touch;
    return [
      { title: 'Move', text: t ? `Put your ${other} thumb on the ${other} side and push the joystick to walk. Try all four directions.` : 'Use W, A, S and D to walk around the court. Try all four.', goal: 4, start: () => { g.startDrill('free'); this.seen = new Set(); },
        tick: inp => { const m = inp.move; if (m.x < -0.4) this.seen.add('a'); if (m.x > 0.4) this.seen.add('d'); if (m.z < -0.4) this.seen.add('w'); if (m.z > 0.4) this.seen.add('s'); this.set(this.seen.size); } },
      { title: 'Swing', text: (t ? `Drag your ${across} thumb on the ${across} side to move the paddle. A quick swipe is a swing.` : 'The paddle follows your mouse, and moving the mouse is the swing. A swing is one quick swipe.') + '\nSwipe up to hit straight, or up and to a side to aim there. Faster swipes go deeper. Take five quick swings.', goal: 5, start: () => { g.startDrill('free'); this.fast = false; },
        tick: () => { const s = g.paddle.speed; if (!this.fast && s > 3) { this.fast = true; this.set(this.n + 1); } else if (s < 0.8) this.fast = false; } },
      { title: 'Serve', text: 'The ball floats in front of you. Hold the paddle below it, then swipe up through it.\nThe serve goes diagonally into the lit court. A quick, clean swipe is enough; a very soft one lands in the kitchen.', goal: 2, start: () => g.startDrill('serve', { sx: 1 }), result: r => r.winner === 'player' },
      { title: 'Serve from the left', text: 'With an odd score you serve from the left side. Swipe up through the ball again.', goal: 1, start: () => g.startDrill('serve', { sx: -1 }), result: r => r.winner === 'player' },
      { title: 'Return the ball', text: `Let the ball bounce once. The ring shows where: stand a step or two behind it, with the ball on your ${across}. Point your racket at the ball and swipe as it arrives.`, goal: 3, start: () => g.startDrill('feed', { type: 'forehand', pace: 0.85 }), result: r => r.winner === 'player' },
      { title: 'Dink', text: 'The kitchen is the lighter zone by the net. You may step in once the ball has bounced there. Use a slow, short swipe to drop it just over the net.', goal: 2, start: () => g.startDrill('feed', { type: 'dink' }), result: r => r.winner === 'player' },
      { title: 'Rules to remember', text: 'The serve must bounce, and so must the return. After that you may volley.\nNever volley while standing in the kitchen or on its line.\nOnly the server scores. A set is first to 11, win by 2.', goal: 0, start: () => g.startDrill('free') },
    ];
  }
  set(n) { if (n === this.n) return; this.n = n; this.show(); if (this.step.goal && n >= this.step.goal && !this.wait) { this.wait = 1.1; this.ui.cheer(); } }
  show() { const s = this.step; this.ui.coach(this.i, this.steps.length, s.title, s.text, s.goal ? `${Math.min(this.n, s.goal)} of ${s.goal}` : '', (s.goal ? 'Skip' : 'Finish') + (this.touch ? '' : ' (Space)')); }
  relabel() { this.step = { ...this.step, text: this.steps[this.i].text }; this.show(); }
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
