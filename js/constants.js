// All distances in metres, times in seconds, masses in kilograms.
// World axes: x to the player's right, y up, z towards the player. Net at z = 0.
const FT = 0.3048, IN = 0.0254;

export const COURT = {
  halfW: 10 * FT,          // 20 ft wide
  halfL: 22 * FT,          // 44 ft long
  kitchen: 7 * FT,         // non-volley zone depth, line included
  line: 2 * IN,
};

export const NET = {
  centerH: 34 * IN,
  sideH: 36 * IN,
  postX: 11 * FT,          // posts stand one foot outside each sideline
  cordR: 0.02,
  postR: 0.04,
};
export function netHeight(x) {
  return NET.centerH + (NET.sideH - NET.centerH) * Math.min(1, Math.abs(x) / COURT.halfW);
}

export const BALL = { r: 0.0372, m: 0.0252 };

export const PADDLE = {
  halfLen: 0.135,          // hitting face, along the handle axis
  halfWid: 0.105,          // hitting face, across
  thick: 0.014,
  handle: 0.13,
};

export const PHYS = {
  dt: 1 / 240,
  g: 9.81,
  drag: 0.5 * 1.2 * 0.36 * Math.PI * BALL.r ** 2 / BALL.m,
  lift: 0.5 * 1.2 * Math.PI * BALL.r ** 2 / BALL.m,
  spinDecay: 0.12,
};
