// The race itself: the six-car field, the start lights, lap and time bookkeeping, live
// positions, and the state machine title -> countdown -> racing -> finished. The loop in
// main.js feeds it player controls and a frame step; everything about who is winning is
// answered here.

import { AUTOPILOT, driverControl, makeDriver } from './ai.js';
import { Car, resolveCarCollision } from './car.js';
import { buildTrack } from './track.js';

/** Laps in a grand prix. */
export const RACE_LAPS = 3;
/** Seconds the start lights take: three reds, then green. */
export const COUNTDOWN_SECONDS = 3.2;

/** The field: name, number, paint and pace for the player (first) and five rivals. */
const FIELD = [
  { name: 'YOU', number: 7, body: '#f5b81d', trim: '#20242c', topSpeedFactor: 1.0, skill: 1.0 },
  { name: 'VEX', number: 3, body: '#d63b2f', trim: '#f3ede2', topSpeedFactor: 0.995, skill: 0.985 },
  { name: 'MIRA', number: 11, body: '#2f6fd6', trim: '#f3ede2', topSpeedFactor: 0.99, skill: 0.978 },
  { name: 'OTTO', number: 5, body: '#37a24b', trim: '#20242c', topSpeedFactor: 1.0, skill: 0.972 },
  { name: 'SOL', number: 21, body: '#e8e4da', trim: '#d63b2f', topSpeedFactor: 0.985, skill: 0.966 },
  { name: 'KOBALT', number: 9, body: '#6a4fd0', trim: '#f3ede2', topSpeedFactor: 0.99, skill: 0.958 },
];

/** Grid slots: distance behind the line and lateral offset, pole first; the player starts last. */
const GRID = [
  { back: 46, side: -30 }, { back: 46, side: 30 }, { back: 84, side: 30 },
  { back: 84, side: -30 }, { back: 122, side: -30 }, { back: 122, side: 30 },
];

export class Race {
  constructor() {
    this.track = buildTrack();
    this.cars = FIELD.map((spec) => new Car(spec));
    this.player = this.cars[0];
    this.drivers = this.cars.map((_, i) => (i === 0 ? AUTOPILOT : makeDriver(i * 3 + 1)));
    this.state = 'title';
    this.time = 0;
    this.countdown = 0;
    this.lightsShown = 0;
    this.banner = null;
    this.bannerTime = 0;
    this.winner = null;
    this.resetGrid();
  }

  /** Every car back on its grid slot, clocks cleared, state back to the title screen. */
  resetGrid() {
    const order = [1, 2, 3, 4, 5, 0];
    order.forEach((carIndex, slot) => {
      const car = this.cars[carIndex];
      car.reset();
      car.placeOnGrid(this.track, -GRID[slot].back, GRID[slot].side);
    });
    this.time = 0;
    this.countdown = 0;
    this.lightsShown = 0;
    this.banner = null;
    this.winner = null;
  }

  /** Title -> countdown. Called on the start signal. */
  beginCountdown() {
    this.resetGrid();
    this.state = 'countdown';
    this.countdown = 0;
    this.lightsShown = 0;
  }

  /** Cars ranked by progress, first place first. Returns a fresh array each call. */
  standings() {
    return [...this.cars].sort((a, b) => b.totalProgress - a.totalProgress);
  }

  /** The player's live position, 1-based. */
  playerPosition() {
    return this.standings().indexOf(this.player) + 1;
  }

  /** True once every car has finished or the player has and the field is settled. */
  fieldSettled() {
    return this.cars.every((car) => car.finished);
  }

  /**
   * Advance the race by dt. playerControl drives the player's car while racing; during the
   * countdown every car is held on its brake. onEvent(name) reports 'light', 'go', 'lap',
   * 'final-lap' and 'finish' so main.js can play sounds.
   */
  step(dt, playerControl, onEvent) {
    if (this.state === 'countdown') {
      this.countdown += dt;
      const lit = Math.min(3, Math.floor(this.countdown / (COUNTDOWN_SECONDS / 3.6)) + 1);
      if (this.countdown < COUNTDOWN_SECONDS && lit > this.lightsShown) {
        this.lightsShown = lit;
        onEvent('light');
      }
      if (this.countdown >= COUNTDOWN_SECONDS) {
        this.state = 'racing';
        this.time = 0;
        for (const car of this.cars) car.lapStartTime = 0;
        onEvent('go');
      }
      return;
    }
    if (this.state !== 'racing') return;
    this.time += dt;
    if (this.bannerTime > 0) this.bannerTime -= dt;

    for (let i = 0; i < this.cars.length; i += 1) {
      const car = this.cars[i];
      if (car.finished) {
        car.step(this.track, dt, driverControl(this.drivers[i], car, this.cars, this.track, car.totalProgress));
        continue;
      }
      const control = i === 0 ? playerControl : driverControl(this.drivers[i], car, this.cars, this.track, this.player.totalProgress);
      const lapBefore = car.lap;
      car.step(this.track, dt, control);
      if (car.totalProgress >= this.track.length * RACE_LAPS) {
        car.finished = true;
        car.finishTime = this.time;
        if (this.winner === null) this.winner = car;
        if (car === this.player) onEvent('finish');
      } else if (car.lap > lapBefore) {
        car.lastLapTime = this.time - car.lapStartTime;
        car.lapStartTime = this.time;
        if (car.bestLapTime === null || car.lastLapTime < car.bestLapTime) car.bestLapTime = car.lastLapTime;
        if (car === this.player) {
          onEvent(car.lap === RACE_LAPS ? 'final-lap' : 'lap');
          this.banner = car.lap === RACE_LAPS ? 'FINAL LAP' : `LAP ${car.lap}`;
          this.bannerTime = 2.2;
        }
      }
    }
    for (let i = 0; i < this.cars.length; i += 1) {
      for (let j = i + 1; j < this.cars.length; j += 1) resolveCarCollision(this.cars[i], this.cars[j]);
    }
    if (this.player.finished && this.bannerTime <= 0) {
      this.state = 'finished';
      this.banner = null;
    }
  }
}

/** Race clock as m:ss.t — used by the HUD and the results table alike. */
export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
}
