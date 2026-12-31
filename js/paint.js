// Pictures drawn in code: the face of a racket and the cloth of a shirt.
const FONT = '"Avenir Next","Helvetica Neue",Arial,sans-serif';
// Each design draws over the base colour, under the weave and the name.
const ART = {
  bands(c, w, h, a) { c.translate(w / 2, h / 2); c.rotate(-0.42); c.fillRect(-w, 74, w * 2, 13); c.globalAlpha = 0.55; c.fillRect(-w, 95, w * 2, 5); },
  flames(c, w, h, a) {
    [[a, 1], ['#ff9d1f', 0.72], ['#ffe76a', 0.42]].forEach(([col, k]) => {
      c.fillStyle = col; c.beginPath(); c.moveTo(-20, h + 5);
      for (let i = 0; i <= 6; i++) { const x = i * w / 6, top = h - k * h * (i % 2 ? 0.34 : 0.62) * (1 - 0.18 * Math.abs(i - 3)); c.quadraticCurveTo(x - w / 7, h - k * h * 0.3, x, top); c.quadraticCurveTo(x + 4, h - k * h * 0.22, x + w / 12, h - k * h * 0.2); }
      c.lineTo(w + 20, h + 5); c.fill();
    });
  },
  waves(c, w, h, a) {
    for (let k = 0; k < 4; k++) { c.globalAlpha = 0.35 + k * 0.2; c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 4) c.lineTo(x, h * (0.55 + k * 0.115) + Math.sin(x / w * Math.PI * 2.4 + k * 1.3) * 15); c.lineTo(w, h); c.fill(); }
  },
  checks(c, w, h, a) { const s = w / 8; for (let y = 0; y * s < h; y++) for (let x = 0; x < 8; x++) if ((x + y) % 2 && y * s > h * 0.48) c.fillRect(x * s, y * s, s, s); c.fillRect(0, h * 0.475, w, 4); },
  neon(c, w, h, a) {
    c.shadowColor = a; c.shadowBlur = 16; c.lineWidth = 6; c.strokeStyle = a; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(w * 0.6, h * 0.48); c.lineTo(w * 0.36, h * 0.72); c.lineTo(w * 0.53, h * 0.72); c.lineTo(w * 0.4, h * 0.94); c.lineTo(w * 0.68, h * 0.64); c.lineTo(w * 0.51, h * 0.64); c.closePath(); c.stroke(); c.stroke();
    c.lineWidth = 3; c.strokeRect(17, 17, w - 34, h - 34);
  },
  sun(c, w, h, a) { const y = h * 0.98; for (let i = 0; i < 9; i++) { c.save(); c.translate(w / 2, y); c.rotate((i - 4) * 0.36); c.beginPath(); c.moveTo(-9, -74); c.lineTo(9, -74); c.lineTo(20, -h); c.lineTo(-20, -h); c.globalAlpha = 0.4; c.fill(); c.restore(); } c.beginPath(); c.arc(w / 2, y, 64, 0, 7); c.fill(); },
  claws(c, w, h, a) { for (let i = 0; i < 4; i++) { const x = w * (0.18 + i * 0.2); c.beginPath(); c.moveTo(x + 58, h * 0.46); c.quadraticCurveTo(x + 22, h * 0.7, x - 22, h * 0.97); c.quadraticCurveTo(x + 40, h * 0.74, x + 58, h * 0.46); c.fill(); } },
  dots(c, w, h, a) { for (let y = 0; y < 6; y++) for (let x = 0; x < 7; x++) { c.beginPath(); c.arc((x + (y % 2) / 2) * w / 6, h * 0.53 + y * 27, 4 + y * 1.3, 0, 7); c.fill(); } },
  bricks(c, w, h, a) { const bh = 24, bw = 58; for (let y = 0; y < 7; y++) for (let x = -1; x < 5; x++) { c.globalAlpha = 0.55 + ((x * 7 + y * 5) % 4 + 4) % 4 * 0.13; c.fillRect(x * bw + (y % 2 ? bw / 2 : 0) + 2, h * 0.48 + y * bh + 2, bw - 4, bh - 4); } },
  crown(c, w, h, a) {
    const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#fff0b0'); g.addColorStop(0.35, a); g.addColorStop(0.6, '#9a6a10'); g.addColorStop(0.8, a); g.addColorStop(1, '#ffe99a'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = '#17130a'; c.beginPath(); c.moveTo(w * 0.27, h * 0.78); c.lineTo(w * 0.22, h * 0.54); c.lineTo(w * 0.37, h * 0.65); c.lineTo(w * 0.5, h * 0.5); c.lineTo(w * 0.63, h * 0.65); c.lineTo(w * 0.78, h * 0.54); c.lineTo(w * 0.73, h * 0.78); c.fill(); c.fillRect(w * 0.27, h * 0.8, w * 0.46, 9);
  },
};
export function drawFace(c, w, h, accent, base, art = 'bands') {
  c.fillStyle = base; c.fillRect(0, 0, w, h);
  c.save(); c.scale(w / 256, h / 330); w = 256; h = 330;
  const under = art === 'bands', weave = () => { for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) { c.fillStyle = (x + y) / 4 % 2 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.16)'; c.fillRect(x, y, 4, 4); } };
  if (under) weave();
  c.save(); c.fillStyle = accent; (ART[art] || ART.bands)(c, w, h, accent); c.restore();
  const gold = art === 'crown';
  c.fillStyle = gold ? '#17130a' : '#f3f4ee'; c.font = `italic 800 34px ${FONT}`; c.textAlign = 'center'; c.fillText('MADNESS', w / 2, h * 0.36);
  c.fillStyle = gold ? '#17130a' : accent; c.font = '700 12px "Helvetica Neue",Arial,sans-serif'; c.fillText('CARBON 16', w / 2, h * 0.43);
  c.restore();
}
// The bottom of the picture is the hem. Sleeves use the same cloth from shoulder to cuff.
export function drawShirt(c, w, h, color, trim, pattern) {
  c.fillStyle = color; c.fillRect(0, 0, w, h); c.fillStyle = trim;
  if (pattern === 'stripes') for (let y = 0; y < 5; y++) c.fillRect(0, h * (0.09 + y * 0.2), w, h * 0.075);
  if (pattern === 'hoops') c.fillRect(0, h * 0.34, w, h * 0.2);
  if (pattern === 'checks') { const k = h / 8; for (let y = 0; y < 8; y++) for (let x = 0; x * k < w; x++) if ((x + y) % 2) c.fillRect(x * k, y * k, k, k); }
  if (pattern === 'sash') for (const x of [-w, 0, w]) { c.beginPath(); c.moveTo(x - w * 0.137, 0); c.lineTo(x - w * 0.049, 0); c.lineTo(x + w * 0.215, h); c.lineTo(x + w * 0.078, h); c.fill(); }
  if (pattern === 'twotone') { c.fillRect(0, 0, w, h * 0.4); c.fillRect(0, h * 0.44, w, h * 0.025); }
}
