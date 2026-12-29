# Pickleball Madness

First-person 3D pickleball singles against an easy AI, in the browser. Static files, no build step.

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

A ring on the court shows where the ball will bounce. Swings that are slightly early, late or wide still hit the ball.

To serve, swipe the paddle up through the floating ball, diagonally towards the lit court. The aim is never corrected: each shot depends on paddle angle, swing direction, swing speed and contact point.

## Code

- `js/physics.js`: ball flight, spin, bounce, net, net cord, swept paddle collision (240 steps per second)
- `js/paddle.js`: mouse position to paddle position, swing and face angle
- `js/rules.js`: faults, serving and scoring
- `js/ai.js`: the opponent, which swings a paddle through the same physics
- `js/game.js`: the simulation, with no browser code
- `js/world.js`, `js/actors.js`, `js/audio.js`, `js/ui.js`, `js/tutorial.js`, `js/main.js`: graphics, sound, menus and input
- `lib/`: Three.js r188 (MIT)

## Tests

`npm test` (Node 20 or newer, nothing to install). It covers the physics, the rules and full simulated matches.
