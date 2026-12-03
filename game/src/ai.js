// Rival drivers: each AI car steers for a look-ahead point on the racing line, brakes for the
// curvature it can see coming, picks a side to pass the car in front, and is gently rubber-
// banded toward the player so the field stays close for the whole race. The same controller,
// with a steady hand, is the autopilot that stages the screenshot scenes.

import { ROAD_HALF, pointAt } from './track.js';

/** Lateral grip limit the AI plans with: target speed through a curve of curvature c. */
const LATERAL_BUDGET = 1050;

/** Speed the car should carry through the sharpest curve visible ahead, pixels per second. */
function cornerSpeed(car, track, lookDist) {
  let sharpest = 0;
  for (let d = 0; d <= lookDist; d += 26) {
    const c = Math.abs(pointAt(track, car.totalProgress + d, 0).curve);
    if (c > sharpest) sharpest = c;
  }
  if (sharpest < 0.0004) return Infinity;
  return Math.sqrt(LATERAL_BUDGET / sharpest);
}

/**
 * The control a driver chooses this step. driver: {phase, aggression, line} per car, created
 * by makeDriver. rivals: every car in the race (for traffic awareness). playerProgress: the
 * human's total progress, the rubber band's anchor (pass the car's own to disable it).
 */
export function driverControl(driver, car, rivals, track, playerProgress) {
  const speed = car.forwardSpeed();
  const lookAhead = 46 + Math.abs(speed) * 0.62;
  const weave = Math.sin(car.totalProgress * 0.0016 + driver.phase) * ROAD_HALF * 0.34 * driver.line;
  let lateralTarget = weave;

  let ahead = null;
  let aheadGap = Infinity;
  for (const other of rivals) {
    if (other === car) continue;
    const gap = other.totalProgress - car.totalProgress;
    if (gap > 4 && gap < aheadGap && Math.abs(other.lateral - car.lateral) < 34) {
      ahead = other;
      aheadGap = gap;
    }
  }
  if (ahead !== null && aheadGap < 120) {
    const side = ahead.lateral > car.lateral ? -1 : 1;
    lateralTarget = ahead.lateral + side * 40;
    lateralTarget = Math.max(-ROAD_HALF * 0.62, Math.min(ROAD_HALF * 0.62, lateralTarget));
  }

  const target = pointAt(track, car.totalProgress + lookAhead, lateralTarget);
  const dx = target.x - car.x;
  const dy = target.y - car.y;
  const desired = Math.atan2(dy, dx);
  let diff = desired - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  const band = 1 + Math.max(-0.045, Math.min(0.075, (playerProgress - car.totalProgress) / 5200));
  const cruise = car.topSpeed * car.skill * band;
  const curveLimit = cornerSpeed(car, track, 90 + Math.abs(speed) * 0.75);
  const targetSpeed = Math.min(cruise, curveLimit);
  let throttle;
  if (speed < targetSpeed - 14) throttle = 1;
  else if (speed > targetSpeed + 34) throttle = -0.85;
  else if (speed > targetSpeed + 6) throttle = -0.25;
  else throttle = 0.35;
  const drift = Math.abs(diff) > 0.62 && Math.abs(speed) > 330 && curveLimit < Math.abs(speed) - 60;
  return { throttle, steer, drift };
}

/** A driver's lasting character: where its line weaves and how hard it pushes. */
export function makeDriver(seed) {
  return {
    phase: seed * 1.618,
    line: 0.55 + (seed % 5) * 0.11,
    aggression: 0.92 + (seed % 7) * 0.02,
  };
}

/** The player's autopilot for staged scenes: a clean, quick driver with no rubber band. */
export const AUTOPILOT = { phase: 0.7, line: 0.5, aggression: 1 };
