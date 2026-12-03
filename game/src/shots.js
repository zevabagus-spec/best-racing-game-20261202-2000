// The screenshot scenes behind ?shot=grid|race|chase|finish. Each stages the real race and
// steps it forward with the autopilot driving the player's car until the player reaches a
// set point of the race, so every frame is a genuine moment of play — the same run always
// gives the same frame. main.js renders the staged race and then lets it run live.

import { AUTOPILOT, driverControl } from './ai.js';
import { COUNTDOWN_SECONDS, RACE_LAPS } from './race.js';

const STEP = 1 / 60;

/** Step the whole field with every car AI-driven (the player's car uses the autopilot). */
function stepField(race, dt) {
  const control = driverControl(AUTOPILOT, race.player, race.cars, race.track, race.player.totalProgress);
  race.step(dt, control, () => {});
}

/** Run the countdown out so the staged race starts from a real GO. */
function startRace(race) {
  race.beginCountdown();
  for (let t = 0; t < COUNTDOWN_SECONDS + 0.1; t += STEP) race.step(STEP, { throttle: 0, steer: 0, drift: false }, () => {});
}

/** Step until the player's total progress passes `dist`, with a hard cap on steps. */
function runUntil(race, dist) {
  let guard = 0;
  while (race.player.totalProgress < dist && guard < 60 * 240) {
    stepField(race, STEP);
    guard += 1;
  }
}

/**
 * Stage the named scene on `race` and return the camera mode main.js should use:
 * 'overview' for the grid and finish scenes, 'follow' for the in-race scenes.
 */
export function stageShot(name, race) {
  race.resetGrid();
  if (name === 'race' || name === 'chase') {
    startRace(race);
    const laps = name === 'race' ? 1.18 : 2.25;
    runUntil(race, race.track.length * laps);
    return 'follow';
  }
  if (name === 'finish') {
    startRace(race);
    runUntil(race, race.track.length * RACE_LAPS + 1);
    for (let t = 0; t < 2.6; t += STEP) stepField(race, STEP);
    race.state = 'finished';
    if (race.winner === null) race.winner = race.standings()[0];
    return 'overview';
  }
  return 'overview';
}
