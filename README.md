# Pickleball Madness

First-person 3D pickleball singles against an easy, medium or hard AI, in the browser. Static files, no build step.

## Play

Serve the folder with any web server and open it:

```
python3 -m http.server 8080
```

Then go to `http://localhost:8080`. Opening `index.html` straight from disk does not work, because browsers block JavaScript modules there.

For GitHub Pages: Settings > Pages > Deploy from a branch > `main`, folder `/ (root)`.

| Control | Action |
| --- | --- |
| W A S D | Move |
| Mouse | Moves the paddle, and moving it is the swing |
| Esc | Pause |

A match is one set (Blitz), best of three (Classic) or best of five (Marathon). Sets go to 11, win by 2. After a winning shot a slow-motion replay plays. Skip it with the button or Space, or turn replays off in Settings. Playing a friend, both of you see it, and the next point waits until you are both done.

**Career** is ten bosses in a row, each with their own style. Beating one unlocks the next, and the browser remembers who you beat.

**Customize** is where you choose your shirt, racket, hat, hair, face, shorts, shoes, glasses and wristbands. Looks never change how the game plays. Each boss you beat gives you their racket.

**Play online** connects two devices directly with a five-letter code or a link. There are no accounts, no chat and no strangers. Pausing pauses both sides.

On a phone or tablet without a mouse, one thumb walks with a joystick and the other drags the paddle and swipes. The sides swap with the paddle hand in Settings. It plays in both directions, but sideways shows more of the court.

**Padel** (`padel.html`, under Play) is the second sport, with its own ball, court and bounces. Play singles on a 6 m court or doubles with a computer teammate on a 10 m one, at four levels (Pro opens after beating Hard). Points go 15, 30, 40, with one golden point at 40 all. A serve gets two tries. Practice feeds balls off the glass and the fence.

## How a swing works

Any quick swipe is a swing. No clicks.

- **Direction:** up hits straight, up and to a side aims there.
- **Speed:** faster swipes hit harder and deeper. A slow, short one is a dink.
- **Slope:** swiping up adds height and topspin, swiping down gives a flat slice.
- **Timing and placement:** early pulls the ball across, late pushes it wide, and a racket far from the ball gives a weaker shot.

The game helps with what a flat screen hides: a racket that points near the incoming ball drifts towards it, and a swing that is a little early or late bends into the ball. A racket that points somewhere else gets no help. The help speeds up and slows down like an arm and never jumps, and walking is up to you, so a ball that is much too far away is missed. The ball then flies with real gravity, drag and spin. A ring on the court shows where it will bounce. To serve, swipe up through the floating ball.

## Code

- `js/physics.js`: ball flight, spin, bounce, net, net cord, swept paddle collision (240 steps per second)
- `js/paddle.js`: mouse position to paddle position
- `js/touch.js`: joystick and paddle thumb for touch screens
- `js/look.js`: where the player's head turns
- `js/swing.js`: reads the swipe and plans the shot
- `js/rules.js`: faults, serving and scoring
- `js/replay.js`: remembers the last shot and plays a winner back in slow motion
- `js/ai.js`: the opponent and its three levels, which swings a paddle through the same physics
- `js/ladder.js`: the ten bosses of Career: how they play, look and stand
- `img/`: their pictures for Career and the VS screen, drawn by `tools/portraits.html`
- `js/duel.js`: keeps a match between two devices in step. No network code
- `js/online.js`: the connection to a friend, by code (PeerJS)
- `js/wardrobe.js`: everything a player can wear, what unlocks it, and the tabs of Customize
- `js/headwear.js`: hair, hats, glasses and beards
- `js/studio.js`: the backdrop of Customize
- `js/paint.js`: draws racket faces and shirt patterns
- `js/portraits.js`: draws a player's picture for the VS screen
- `js/game.js`: the simulation, with no browser code
- `js/world.js`, `js/actors.js`, `js/audio.js`, `js/ui.js`, `js/tutorial.js`, `js/main.js`: graphics, sound, menus and input
- `js/news.js`: the "What's new" popup. Add an entry here with every update players can notice
- `js/padel/`: padel. `court.js` has the sizes, `physics.js` the turf, glass, fence and net, `game.js` the ball machine and the hitting, `match.js` serving, turns and doubles, `rules.js` faults and score, `bot.js` the rivals and the teammate, `cast.js` who they are, `look.js` the turning view, `world.js` the court and racket, `main.js` the page. Flight, spin, swipes and touch controls are shared with pickleball
- `lib/`: Three.js r188 (MIT), PeerJS 1.5.5 (MIT)

## Tests

`npm test` (Node 20 or newer, nothing to install). It covers the physics, the rules and full simulated matches.
