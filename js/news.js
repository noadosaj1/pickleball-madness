// What players read in the "What's new" popup. For each update that players can notice,
// add one entry at the top with the next id. The popup shows once per new id.
export const NEWS = [
  { id: 16, date: '31 December 2026', items: [
    ['Padel matches', 'Play singles, or doubles with a teammate, on the glass court. Four levels, with 15, 30, 40 scoring.'],
    ['Two sports under Play', 'Tap Play, then choose Pickleball or Padel.'],
  ] },
  { id: 15, date: '31 December 2026', items: [
    ['Padel test court', 'A first try at a new sport. Let the ball come off the glass, then hit it back. Find it under Play.'],
  ] },
  { id: 14, date: '31 December 2026', items: [
    ['Replays with friends', 'Winning shots now play again in slow motion in online matches too. Skip it, or turn it off in Settings.'],
  ] },
  { id: 13, date: '31 December 2026', items: [
    ['Ten bosses in Career', 'Meet Skye, Rico, Flash, Frost and Titan. Everyone you beat before stays beaten.'],
    ['Make your player yours', 'Hair, beards, glasses, hats, shorts, shoes and more in Customize. Or tap Surprise me.'],
  ] },
  { id: 12, date: '31 December 2026', items: [
    ['A simpler menu', 'Just Play, Customize and Settings. Matches, friends and the tutorial are all under Play.'],
    ['New names', 'The boss ladder is now Career, and Your player is now Customize.'],
  ] },
  { id: 11, date: '30 December 2026', items: [
    ['Your player', 'Choose your shirt, racket and hat. Friends see your look across the net.'],
    ['Win rackets', 'Every boss you beat gives you their racket. Beat Ace for the gold one and the crown.'],
  ] },
  { id: 10, date: '30 December 2026', items: [
    ['Play a friend', 'Start a game, send your friend the code or the link, and play a match against each other.'],
  ] },
  { id: 9, date: '30 December 2026', items: [
    ['Boss ladder', 'Climb past five rivals who all look and play differently. Beat one to unlock the next.'],
    ['VS screen', 'Meet your rival before every ladder match. Tap, click or press Space to skip it.'],
  ] },
  { id: 8, date: '30 December 2026', items: [
    ['Pick your match length', 'Blitz is one set. Classic is best of three and Marathon is best of five.'],
    ['Slow-motion replays', 'Watch the winning shot again, or skip it. You can turn replays off in Settings.'],
  ] },
  { id: 7, date: '30 December 2026', items: [
    ['Choose your rival', 'Play against an easy, medium or hard rival. Medium is the one you know. Easy is new, and a good place to start.'],
  ] },
  { id: 6, date: '30 December 2026', items: [
    ['A little more help', 'Your racket now gets help from slightly further away when you point it near the ball.'],
  ] },
  { id: 5, date: '30 December 2026', items: [
    ['Play on your phone', 'Walk with a joystick under one thumb. Drag and swipe with the other to move the paddle and swing.'],
    ['Made to fit', 'Menus and scores now fit a phone. Hold it sideways for the widest view of the court.'],
  ] },
  { id: 4, date: '30 December 2026', items: [
    ['Aim closer', 'Your racket now has to point closer to the ball before it gets any help.'],
  ] },
  { id: 3, date: '30 December 2026', items: [
    ['Point at the ball', 'Your racket only gets help when you point it near the ball. Point somewhere else and it stays there.'],
  ] },
  { id: 2, date: '30 December 2026', items: [
    ['You do the walking', 'Your player only moves when you press W, A, S or D. No more steps on its own.'],
    ['Your view follows the paddle', 'It no longer looks up after the ball. You can still choose the ball, or both, in Settings.'],
  ] },
  { id: 1, date: '30 December 2026', items: [
    ['Smoother racket', 'It glides to the ball and your swing curves into it, with no more jumps when you hit.'],
    ['Swipe to swing', 'Swipe the mouse up as the ball arrives. Tilt your swipe left or right to aim.'],
  ] },
];

// Entries newer than the last one seen, at most three so that the popup stays short.
// Someone here for the first time only gets the latest.
export const unseen = (seen, news = NEWS) => seen > 0 ? news.filter(n => n.id > seen).slice(0, 3) : news.slice(0, 1);

const KEY = 'pickleball-madness-news';
export function lastSeen() { try { return Number(localStorage.getItem(KEY)) || 0; } catch { return 0; } }
export function markSeen() { try { localStorage.setItem(KEY, NEWS[0].id); } catch { /* storage blocked: it shows again next time */ } }
