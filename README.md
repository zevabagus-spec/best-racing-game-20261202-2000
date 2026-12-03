# best-racing-game-20261202-2000

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/zevabagus-spec/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/zevabagus-spec/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Sunspire Grand Prix — a top-down circuit racer in plain JavaScript and canvas, built
for the [make.fun Best Racing Game bounty](https://make.fun/bounty/best-racing-game-20261202-2000).
No build step, no network requests, everything under `game/` runs offline in desktop
Chrome.

Six cars, three laps, one very bendy circuit: a spline-built track with hairpins, a
pond in the infield and a grandstand at the line. Brake early for the corners, use the
handbrake to slide, stay off the grass (it is slow), and beat five rival drivers who
brake for the same corners, pick passing lines and are rubber-banded to keep the field
close all race.

## Run it

```sh
node serve.ts        # then open the local address it prints
```

Or open `game/index.html` through any static file server.

Controls: Arrow keys or WASD to drive, Space for the handbrake, Enter to start and to
restart, P to pause.

## Layout

- `game/index.html` — the page.
- `game/src/track.js` — the circuit: control points, Catmull-Rom centreline, curvature.
- `game/src/car.js` — car physics (grip, drift, grass) and race bookkeeping per car.
- `game/src/ai.js` — the rival drivers and the screenshot autopilot.
- `game/src/race.js` — the race: grid, start lights, laps, positions, results.
- `game/src/render.js` — scenery, cars, HUD, minimap, title and results screens.
- `game/src/audio.js` — synthesised engine, beeps and chimes (WebAudio, no files).
- `game/src/input.js` — keyboard state.
- `game/src/shots.js` — the deterministic `?shot=` scenes used for the screenshots.
- `game/src/main.js` — boot and the frame loop.
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the output
  directory and writes `dossier.json` with the vendored library in `vendor/`.

## Screenshots

`screenshots/` holds real renders of the game, one per scene in `shots.json`:
the grid on the title screen, mid-race on lap 2, a lap-3 chase, and the results.

---

<sub>Entered on [make.fun](https://make.fun/?ref=pkrtjm47&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
