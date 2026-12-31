// Who you meet on the padel court. They are the bosses of Career, with their own way of playing padel.
import { RIVALS } from '../ladder.js';
import { LEVELS } from './bot.js';

const who = id => RIVALS.find(r => r.id === id);
// One rival for singles, a pair for doubles.
export const TEAMS = { easy: ['benny', 'skye'], medium: ['brick', 'dot'], hard: ['flash', 'frost'], pro: ['titan', 'ace'] };
const STAND_IN = ['rico', 'blaze'];
// Teammates are about as good as the rivals. Each is better at one thing.
export const MATES = {
  brick: ['Defense', L => ({ wall: 0, speed: L.speed + 0.3, net: L.net * 0.4 })], blaze: ['Smashes', L => ({ big: Math.max(0.5, L.big), pace: L.pace + 2, net: Math.max(0.6, L.net) })],
  skye: ['Lobs', () => ({ lob: 0.55 })], dot: ['Net play', L => ({ net: 1, react: L.react * 0.8 })], frost: ['Corners', L => ({ aim: 'corners', error: L.error * 0.75 })],
};
export const mateStyle = (id, level) => MATES[id][1](LEVELS[level]);
export function rivals(level, doubles, mate) {
  const pair = doubles ? TEAMS[level].map((id, i) => (id === mate ? STAND_IN[i] : id)) : TEAMS[level].slice(0, 1); return pair.map(who);
}
export const person = who;
// Pro opens once Hard has been beaten, alone or as a pair.
export const locked = (level, beaten) => level === 'pro' && !beaten.includes('hard');
