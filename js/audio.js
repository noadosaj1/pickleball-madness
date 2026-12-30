// Every sound is synthesised, so there is nothing to download. Louder, brighter
// and shorter with a harder hit; duller when the ball is struck off centre.
export class Sound {
  constructor() { this.ctx = null; this.volume = 0.7; }
  // iPad Safari only allows audio to start from a tap, click or key press.
  unlock() {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    if (!this.ctx) {
      const c = this.ctx = new AC();
      this.out = c.createGain(); this.out.gain.value = this.volume ** 1.5;
      const lim = c.createDynamicsCompressor(); lim.threshold.value = -8; lim.ratio.value = 6; lim.attack.value = 0.001; lim.release.value = 0.08;
      this.out.connect(lim); lim.connect(c.destination);
      const n = this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate), d = n.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }
  setVolume(v) { this.volume = v; if (this.out) this.out.gain.value = v ** 1.5; }
  get ok() { return this.ctx && this.ctx.state === 'running' && this.volume > 0; }

  tone(f0, f1, dur, gain, pan, type = 'sine', delay = 0) {
    const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.0015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); this.send(g, pan); o.start(t); o.stop(t + dur + 0.02);
  }
  burst(freq, q, dur, gain, pan, type = 'bandpass', attack = 0.001) {
    const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); this.send(g, pan); s.start(t, Math.random() * 0.8); s.stop(t + dur + 0.02);
  }
  send(node, pan) {
    if (this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-0.8, Math.min(0.8, pan || 0)); node.connect(p); p.connect(this.out); } else node.connect(this.out);
  }
  paddle(speed, q, edge, pan, far) {
    if (!this.ok) return;
    const k = Math.min(1, speed / 24), a = (0.1 + 0.9 * k ** 1.15) * (far ? 0.42 : 1), dull = 1 - 0.35 * Math.min(1, q);
    if (edge) { this.burst(2600, 3, 0.03, a * 0.5, pan); this.tone(420, 300, 0.05, a * 0.5, pan, 'triangle'); return; }
    const f = (900 + 520 * k) * dull;
    this.tone(f, f * 0.82, 0.075 - 0.02 * k, a * 0.75, pan); this.tone(f * 2.31, f * 2, 0.03, a * 0.28 * dull, pan, 'triangle');
    this.burst(1500 + 3200 * k * dull, 1.1, 0.022 + 0.012 * k, a * 0.85, pan); this.tone(230, 150, 0.06, a * 0.4, pan);
  }
  bounce(speed, pan, far) {
    if (!this.ok) return;
    const k = Math.min(1, speed / 9), a = (0.05 + 0.42 * k) * (far ? 0.4 : 1);
    this.tone(560 + 170 * k, 400, 0.05, a, pan); this.burst(1300 + 900 * k, 0.9, 0.022, a * 0.8, pan);
  }
  net(speed, pan) { if (!this.ok) return; const k = Math.min(1, speed / 14); this.burst(900 + 500 * k, 0.6, 0.16, 0.08 + 0.3 * k, pan, 'bandpass', 0.006); this.tone(150, 80, 0.1, 0.12 + 0.25 * k, pan); }
  cord(speed, pan) { if (!this.ok) return; const k = Math.min(1, speed / 10); this.burst(2100, 1.6, 0.05, 0.12 + 0.3 * k, pan); this.tone(330, 210, 0.09, 0.15 + 0.25 * k, pan, 'triangle'); }
  machine() { if (!this.ok) return; this.burst(420, 1.2, 0.09, 0.22, 0, 'bandpass', 0.004); this.tone(170, 90, 0.09, 0.22, 0); }
  whoosh() { if (!this.ok) return; this.burst(700, 0.7, 0.42, 0.4, 0, 'bandpass', 0.24); }
  slam() { if (!this.ok) return; this.burst(260, 0.6, 0.5, 0.5, 0, 'lowpass', 0.002); this.tone(120, 38, 0.6, 0.5, 0); this.tone(660, 640, 0.5, 0.05, 0, 'triangle'); }
  chime(good) { if (!this.ok) return; (good ? [523, 784] : [392, 311]).forEach((f, i) => this.tone(f, f, 0.22, 0.09, 0, 'triangle', 0.12 + i * 0.09)); }
  fanfare(win) { if (!this.ok) return; (win ? [523, 659, 784, 1047] : [440, 392, 330, 262]).forEach((f, i) => this.tone(f, f, 0.4, 0.12, 0, 'triangle', i * 0.14)); }
}
