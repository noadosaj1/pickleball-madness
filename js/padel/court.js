// Padel's own sizes, from the FIP Rules of Padel (padelfip.com). Metres, seconds, kilograms.
// Same axes as pickleball: x to the player's right, y up, z towards the player, net at z = 0.
export const WIDTH = { singles: 3, doubles: 5 };             // from the middle to the side: 6 m or 10 m wide
export const COURT = {
  halfW: WIDTH.singles,    // the court in play, changed by setCourt
  halfL: 10,               // 20 m long, glass to glass
  service: 6.95,           // service line, from the net
  line: 0.05,
};
export const setCourt = size => { COURT.halfW = WIDTH[size]; };
export const NET = { centerH: 0.88, sideH: 0.92, cordR: 0.02 };
export const netHeight = x => NET.centerH + (NET.sideH - NET.centerH) * Math.min(1, Math.abs(x) / COURT.halfW);

export const BALL = { r: 0.0328, m: 0.0577 };              // 6.35 to 6.77 cm across, 56 to 59.4 g
export const RACKET = { halfLen: 0.14, halfWid: 0.125, thick: 0.038, hole: 0.0055 };   // at most 26 cm wide and 38 mm thick, holes 9 to 13 mm
const AIR = 0.5 * 1.2 * Math.PI * BALL.r ** 2 / BALL.m;
export const PHYS = { dt: 1 / 240, g: 9.81, drag: AIR * 0.55, lift: AIR, spinDecay: 0.12 };   // the felt drags more than plastic

// What stands at this height: 'glass', 'fence', or null where a ball flies out over the top.
export const backWall = y => y < 3 ? 'glass' : y < 4 ? 'fence' : null;
export function sideWall(z, y) {
  const a = Math.abs(z);
  if (a >= 8) return y < 3 ? 'glass' : y < 4 ? 'fence' : null;
  if (a >= 6) return y < 2 ? 'glass' : y < 3 ? 'fence' : null;
  return y < 3 ? 'fence' : null;
}
