// Career: ten bosses, each harder than the one before, who all play differently.
// ai: see LEVELS in ai.js. sets: length of the match. color: the background behind them. stats: power, speed and control out of 5.
// racket: the name of theirs, which you win by beating them. look: what they wear, see Opponent.dress in actors.js. stance: how they stand in their portrait.
export const RIVALS = [
  { id: 'benny', racket: 'Sunrise', name: 'Benny', title: 'The Beginner', style: 'Friendly, slow, and hits it right to you', sets: 1, color: '#e8792b', stats: [2, 2, 1],
    ai: { speed: 2.5, react: 0.28, error: 1.2, miss: 0.08, spray: 0.34, wild: 2.8, aim: 'near' },
    look: { shirt: 0xe8792b, shorts: 0x2b3a55, hair: 0x7a4a24, brow: -0.25, smile: 1, paddle: ['#ffb27a', '#22262c', 'sun'] }, stance: 'wave' },
  { id: 'skye', racket: 'Sky', name: 'Skye', title: 'The Sky Shot', style: 'Lobs the ball high over your head', sets: 1, color: '#2f9be0', stats: [2, 3, 2],
    ai: { speed: 2.4, react: 0.3, error: 1.3, miss: 0.1, spray: 0.36, wild: 2.7, aim: 'near', lob: 0.5, sky: 1.2 },
    look: { shirt: 0x2f9be0, pattern: 'twotone', shorts: 0xf3f5f7, skin: 0xe6b795, hair: 0xe3bd62, style: 'long', hat: 'visor', cap: 0xffffff, wrist: 0xffffff, brow: -0.15, smile: 0.9, paddle: ['#a8dcff', '#14436e', 'waves'] }, stance: 'lift' },
  { id: 'blaze', racket: 'Claws', name: 'Blaze', title: 'The Big Hitter', style: 'Hits very hard, and very often out', sets: 1, color: '#e02b43', stats: [5, 3, 2],
    ai: { speed: 2.7, react: 0.24, error: 1.15, miss: 0.05, spray: 0.26, wild: 2.8, aim: 'anywhere', pace: 11.5, lift: 0.6, dink: 0.05 },
    look: { shirt: 0xc21f35, shorts: 0x16181d, skin: 0xb9805a, hair: 0x15110f, hat: 'band', cap: 0xffc52e, beard: 'beard', brow: 0.45, paddle: ['#ff3b2f', '#2a0d10', 'claws'] }, stance: 'point' },
  { id: 'dot', racket: 'Polka', name: 'Dot', title: 'The Net Player', style: 'Drops it short, then waits at the net', sets: 1, color: '#8f49dd', stats: [2, 3, 3],
    ai: { speed: 2.7, react: 0.26, error: 1.15, miss: 0.06, spray: 0.26, wild: 2.6, aim: 'near', dink: 0.7, drop: 0.3, rush: 3 },
    look: { shirt: 0x7a3cc4, shorts: 0xf1eef6, skin: 0x8d5a3b, hair: 0x20140f, style: 'tail', hat: 'visor', cap: 0xf4e9ff, brow: 0.05, smile: 0.6, paddle: ['#c79bff', '#241436', 'dots'] }, stance: 'ready' },
  { id: 'rico', racket: 'Party', name: 'Rico', title: 'The Trickster', style: 'Never plays the same shot twice', sets: 1, color: '#e2478f', stats: [3, 3, 3],
    ai: { speed: 2.8, react: 0.25, error: 1.05, miss: 0.055, spray: 0.24, wild: 2.6, aim: 'anywhere', mix: true },
    look: { shirt: 0xe2478f, trim: 0x2a1440, pattern: 'stripes', shorts: 0x2a1440, skin: 0xb87a52, hair: 0x1b120e, hat: 'bucket', cap: 0x2a1440, beard: 'moustache', glasses: 'round', wrist: 0xffd84a, brow: 0.1, smile: 1, paddle: ['#ff8ac4', '#2a1440', 'checks'] }, stance: 'hip' },
  { id: 'brick', racket: 'Brick', name: 'Brick', title: 'The Wall', style: 'Gets everything back and never hurries', sets: 3, color: '#1f9a6b', stats: [2, 3, 5],
    ai: { speed: 2.8, react: 0.25, error: 0.9, miss: 0.045, spray: 0.26, wild: 2.7, aim: 'near', pace: 6.8, lob: 0.18 },
    look: { shirt: 0x1d7d58, shorts: 0x20262f, skin: 0xe0b08c, hair: 0x9a9a98, hat: 'none', beard: 'beard', brow: 0.2, paddle: ['#57e0a6', '#12241d', 'bricks'] }, stance: 'arms' },
  { id: 'flash', racket: 'Bolt', name: 'Flash', title: 'The Sprinter', style: 'Runs down every ball and rushes you', sets: 3, color: '#12a79a', stats: [3, 5, 3],
    ai: { speed: 3.7, react: 0.17, error: 1.1, miss: 0.06, spray: 0.32, wild: 2.6, aim: 'anywhere', pace: 9.2, lift: 0.8, dink: 0.3, rush: 2 },
    look: { shirt: 0x12a79a, trim: 0xf6ff5a, pattern: 'twotone', shorts: 0x11242b, skin: 0x7a4a30, hair: 0xf6ff5a, style: 'mohawk', hat: 'none', glasses: 'sport', wrist: 0xf6ff5a, brow: 0.3, smile: 0.5, paddle: ['#f6ff5a', '#0c3a3a', 'neon'] }, stance: 'point' },
  { id: 'frost', racket: 'Ice', name: 'Frost', title: 'The Sniper', style: 'Stays cool and always aims for the lines', sets: 3, color: '#5b83c4', stats: [3, 4, 5],
    ai: { speed: 3.1, react: 0.2, error: 0.46, miss: 0.035, spray: 0.05, wild: 1.6, aim: 'lines', pace: 8 },
    look: { shirt: 0xdfeaf5, trim: 0x5b83c4, pattern: 'stripes', shorts: 0x25364f, skin: 0xf0cdb6, hair: 0xf4f7fb, hat: 'beanie', cap: 0x5b83c4, wrist: 0x5b83c4, brow: 0.5, paddle: ['#bfe4ff', '#1c3557', 'claws'] }, stance: 'ready' },
  { id: 'titan', racket: 'Lava', name: 'Titan', title: 'The Giant', style: 'Hits harder than anyone, and rarely misses', sets: 3, color: '#c2501f', stats: [5, 3, 4],
    ai: { speed: 2.8, react: 0.23, error: 0.9, miss: 0.03, spray: 0.16, wild: 2.3, aim: 'anywhere', pace: 13, lift: 0.55, dink: 0.05, hold: 0.48 },
    look: { shirt: 0x2a2624, trim: 0xff6a1c, pattern: 'twotone', shorts: 0x17130f, skin: 0xc48a66, hair: 0x6b2a12, style: 'bald', hat: 'none', beard: 'long', wrist: 0xff6a1c, brow: 0.55, paddle: ['#ff6a1c', '#1f0d06', 'flames'] }, stance: 'hero', big: true },
  { id: 'ace', racket: 'Gold', name: 'Ace', title: 'The Champion', style: 'Quick, precise, and has no weak side', sets: 5, color: '#d9a41c', stats: [4, 5, 5],
    ai: { speed: 3.55, react: 0.17, error: 0.75, miss: 0.02, spray: 0.09, wild: 2.2, aim: 'away', pace: 8.6, dink: 0.5 },
    look: { shirt: 0x17191f, shorts: 0x17191f, skin: 0xc68d6a, hair: 0xe9e2cf, style: 'tail', hat: 'crown', cap: 0xf0bf38, brow: 0.35, paddle: ['#f0bf38', '#0e0f12', 'crown'] }, stance: 'shoulder' },
];
// Progress is the list of beaten bosses, by id. The one to play now is the first who is not on it.
export const nextBoss = beaten => { const i = RIVALS.findIndex(r => !beaten.includes(r.id)); return i < 0 ? RIVALS.length : i; };
export const canPlay = (i, beaten) => !!RIVALS[i] && (i === nextBoss(beaten) || beaten.includes(RIVALS[i].id));
// Until the ladder had ten bosses, progress was saved as how many of these five were beaten.
const FIRST_FIVE = ['benny', 'blaze', 'dot', 'brick', 'ace'];
export const tidyBeaten = (list, count) => Array.isArray(list) ? RIVALS.map(r => r.id).filter(id => list.includes(id)) : Number.isInteger(count) ? FIRST_FIVE.slice(0, Math.max(0, count)) : [];
