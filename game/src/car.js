// One racing car: an arcade physics body (velocity split into forward and lateral parts so
// grip and drift fall out naturally), its driver identity, and its race bookkeeping (progress
// along the lap, lap count, finish state). Rendering and steering live in other modules; this
// file only moves the car and remembers where it has been.

import { ROAD_HALF, trackStanding, wrapDist } from './track.js';

/** Car body size in pixels (length across the nose-to-tail axis, width across). */
export const CAR_LENGTH = 44;
export const CAR_WIDTH = 24;

/** Top speed on asphalt, pixels per second, before per-driver variation. */
const BASE_TOP_SPEED = 545;
/** Engine pull and brake strength, pixels per second squared. */
const ENGINE = 400;
const BRAKE = 680;
/** How hard the tyres hold the car sideways: high is grippy, low is a drift. */
const GRIP_NORMAL = 9.5;
const GRIP_DRIFT = 2.4;
/** Speed cap on the grass, pixels per second: running wide costs real time. */
const GRASS_TOP_SPEED = 175;

export class Car {
  /**
   * spec: {name, number, body, trim, topSpeedFactor, skill} — skill and topSpeedFactor are the
   * per-driver variation the AI uses; the player's car is driven by input instead.
   */
  constructor(spec) {
    this.name = spec.name;
    this.number = spec.number;
    this.body = spec.body;
    this.trim = spec.trim;
    this.topSpeed = BASE_TOP_SPEED * spec.topSpeedFactor;
    this.skill = spec.skill;
    this.reset();
  }

  /** Back to a stopped car at the origin; placeOnGrid positions it for a race. */
  reset() {
    this.x = 0;
    this.y = 0;
    this.angle = 0;
    this.vx = 0;
    this.vy = 0;
    this.steerVisual = 0;
    this.onGrass = false;
    this.drifting = false;
    this.sampleHint = -1;
    this.lateral = 0;
    this.sampleDist = 0;
    this.totalProgress = 0;
    this.lap = 1;
    this.finished = false;
    this.finishTime = null;
    this.lapStartTime = 0;
    this.lastLapTime = null;
    this.bestLapTime = null;
    this.skid = 0;
  }

  /** Put the car on a grid slot: a lap distance (negative = behind the line) and a lateral offset. */
  placeOnGrid(track, distBehind, lateral) {
    const wrapped = wrapDist(track, distBehind);
    const s = track.points.reduce((acc, p, i) => (Math.abs(p.dist - wrapped) < Math.abs(track.points[acc].dist - wrapped) ? i : acc), 0);
    const p = track.points[s];
    this.x = p.x + p.nx * lateral;
    this.y = p.y + p.ny * lateral;
    this.angle = Math.atan2(p.ty, p.tx);
    this.vx = 0;
    this.vy = 0;
    this.sampleHint = s;
    this.sampleDist = distBehind;
    this.totalProgress = distBehind;
    this.lateral = lateral;
    this.lap = 1;
  }

  /** Speed along the nose, pixels per second (negative when reversing). */
  forwardSpeed() {
    return this.vx * Math.cos(this.angle) + this.vy * Math.sin(this.angle);
  }

  /** Total speed in pixels per second. */
  speed() {
    return Math.hypot(this.vx, this.vy);
  }

  /** Display speed: the speedometer's kilometres per hour. */
  kmh() {
    return Math.round(this.speed() * 0.42);
  }

  /**
   * Advance the car one step. control: {throttle: -1..1, steer: -1..1, drift: boolean}.
   * Steering bites in proportion to speed; the handbrake (drift) trades lateral grip for a
   * faster turn, and grass caps the speed hard.
   */
  step(track, dt, control) {
    const cos = Math.cos(this.angle);
    const sin = Math.sin(this.angle);
    let forward = this.vx * cos + this.vy * sin;
    let lateralV = -this.vx * sin + this.vy * cos;

    const speedRatio = Math.min(1, Math.abs(forward) / 130);
    const turnRate = 2.9 * speedRatio * (control.drift ? 1.35 : 1);
    this.angle += control.steer * turnRate * dt * (forward < 0 ? -1 : 1);
    this.steerVisual += (control.steer - this.steerVisual) * Math.min(1, dt * 10);

    const topSpeed = this.onGrass ? Math.min(this.topSpeed, GRASS_TOP_SPEED) : this.topSpeed;
    if (control.throttle > 0) {
      forward += ENGINE * control.throttle * dt * Math.max(0, 1 - forward / (topSpeed * 1.12));
      if (forward > topSpeed) forward = Math.max(topSpeed, forward - BRAKE * 0.6 * dt);
    } else if (control.throttle < 0) {
      if (forward > 12) forward -= BRAKE * dt;
      else forward = Math.max(-130, forward + ENGINE * 0.55 * control.throttle * dt);
    }
    forward -= forward * 0.32 * dt;
    const grip = control.drift && Math.abs(forward) > 130 ? GRIP_DRIFT : GRIP_NORMAL;
    lateralV -= lateralV * Math.min(1, grip * dt);
    this.drifting = grip === GRIP_DRIFT && Math.abs(lateralV) > 55;
    this.skid = this.drifting || Math.abs(lateralV) > 120 ? Math.min(1, this.skid + dt * 6) : Math.max(0, this.skid - dt * 4);

    const ncos = Math.cos(this.angle);
    const nsin = Math.sin(this.angle);
    this.vx = ncos * forward - nsin * lateralV;
    this.vy = nsin * forward + ncos * lateralV;
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    const standing = trackStanding(track, this.x, this.y, this.sampleHint);
    this.sampleHint = standing.index;
    this.lateral = standing.lateral;
    this.onGrass = Math.abs(standing.lateral) > ROAD_HALF - 8;
    const sampleDist = standing.dist + standing.along;
    let delta = sampleDist - this.sampleDist;
    if (delta > track.length / 2) delta -= track.length;
    if (delta < -track.length / 2) delta += track.length;
    this.sampleDist = sampleDist;
    this.totalProgress += delta;
    this.lap = Math.max(1, Math.floor(this.totalProgress / track.length) + 1);
  }
}

/** Push two cars apart when their bodies overlap; both lose a little speed in the scrape. */
export function resolveCarCollision(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const minDist = 30;
  if (dist === 0 || dist >= minDist) return false;
  const push = (minDist - dist) / 2;
  const ux = dx / dist;
  const uy = dy / dist;
  a.x -= ux * push;
  a.y -= uy * push;
  b.x += ux * push;
  b.y += uy * push;
  const damp = 0.94;
  a.vx *= damp;
  a.vy *= damp;
  b.vx *= damp;
  b.vy *= damp;
  return true;
}
