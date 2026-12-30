// The boss ladder: five rivals, each harder than the one before, who all play differently.
// ai: see LEVELS in ai.js. sets: length of the match. color: their side of the VS screen.
// racket: the name of theirs, which you win by beating them. look: what they wear, see Opponent.dress in actors.js. stance: how they stand in their portrait.
export const RIVALS = [
  { id: 'benny', racket: 'Sunrise', name: 'Benny', title: 'The Beginner', style: 'Friendly, slow, and hits it right to you', sets: 1, color: '#e8792b',
    ai: { speed: 2.5, react: 0.28, error: 1.2, miss: 0.08, spray: 0.34, wild: 2.8, aim: 'near' },
    look: { shirt: 0xe8792b, shorts: 0x2b3a55, hair: 0x7a4a24, hat: 'cap', cap: 0xf3f3ee, brow: -0.25, smile: 1, paddle: ['#ffb27a', '#22262c', 'sun'] }, stance: 'wave' },
  { id: 'blaze', racket: 'Claws', name: 'Blaze', title: 'The Big Hitter', style: 'Hits very hard, and very often out', sets: 1, color: '#d8283f',
    ai: { speed: 2.7, react: 0.24, error: 1.15, miss: 0.05, spray: 0.26, wild: 2.8, aim: 'anywhere', pace: 11.5, lift: 0.6, dink: 0.05 },
    look: { shirt: 0xc21f35, shorts: 0x16181d, skin: 0xb9805a, hair: 0x15110f, hat: 'band', cap: 0xffc52e, beard: true, brow: 0.45, paddle: ['#ff3b2f', '#2a0d10', 'claws'] }, stance: 'point' },
  { id: 'dot', racket: 'Polka', name: 'Dot', title: 'The Net Player', style: 'Drops it short, then waits at the net', sets: 1, color: '#8a45d6',
    ai: { speed: 2.7, react: 0.26, error: 1.15, miss: 0.06, spray: 0.26, wild: 2.6, aim: 'near', dink: 0.7, drop: 0.3, rush: 3 },
    look: { shirt: 0x7a3cc4, shorts: 0xf1eef6, skin: 0x8d5a3b, hair: 0x20140f, hat: 'visor', cap: 0xf4e9ff, tail: true, brow: 0.05, smile: 0.6, paddle: ['#c79bff', '#241436', 'dots'] }, stance: 'ready' },
  { id: 'brick', racket: 'Brick', name: 'Brick', title: 'The Wall', style: 'Gets everything back and never hurries', sets: 3, color: '#1f9a6b',
    ai: { speed: 2.8, react: 0.25, error: 0.9, miss: 0.045, spray: 0.26, wild: 2.7, aim: 'near', pace: 6.8, lob: 0.18 },
    look: { shirt: 0x1d7d58, shorts: 0x20262f, skin: 0xe0b08c, hair: 0x9a9a98, hat: 'none', cap: 0xffffff, beard: true, brow: 0.2, paddle: ['#57e0a6', '#12241d', 'bricks'] }, stance: 'arms' },
  { id: 'ace', racket: 'Gold', name: 'Ace', title: 'The Champion', style: 'Quick, precise, and has no weak side', sets: 5, color: '#d9a41c',
    ai: { speed: 3.55, react: 0.17, error: 0.8, miss: 0.02, spray: 0.11, wild: 2.2, aim: 'away', pace: 8.6, dink: 0.5 },
    look: { shirt: 0x17191f, shorts: 0x17191f, skin: 0xc68d6a, hair: 0xe9e2cf, hat: 'crown', cap: 0xf0bf38, tail: true, brow: 0.35, paddle: ['#f0bf38', '#0e0f12', 'crown'] }, stance: 'shoulder' },
];
