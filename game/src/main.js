// Boot and the frame loop: build the race and its scenery, wire input and sound, run the
// simulation in fixed steps, and pick the camera (overview on the title and results
// screens, following the player in the race). A ?shot=grid|race|chase|finish parameter
// stages a screenshot scene instead of the title screen.

import { SoundBank } from './audio.js';
import { AUTOPILOT, driverControl } from './ai.js';
import { attachInput, controlFromInput, createInput } from './input.js';
import { Race } from './race.js';
import { Smoke, buildScenery, drawFrame, followCamera, overviewCamera } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

const race = new Race();
const scenery = buildScenery(race.track);
const smoke = new Smoke();
const input = attachInput(createInput());
const sound = new SoundBank();

let view = { width: 1280, height: 800 };
let paused = false;
let wasPauseDown = false;
let cameraMode = 'overview';
let shotName = null;

/** Keep the canvas filling the window at the device's pixel ratio (capped for speed). */
function resize() {
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  view = { width: window.innerWidth, height: window.innerHeight };
  canvas.width = Math.round(view.width * ratio);
  canvas.height = Math.round(view.height * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
}
window.addEventListener('resize', resize);
resize();

const params = new URLSearchParams(window.location.search);
if (params.has('shot')) {
  shotName = params.get('shot');
  cameraMode = stageShot(shotName, race);
  if (shotName === 'grid') race.state = 'title';
}

/** Sound and banner side effects of race events. */
function onRaceEvent(name) {
  if (name === 'light') sound.beep(false);
  else if (name === 'go') sound.beep(true);
  else if (name === 'lap' || name === 'final-lap') sound.lapChime();
  else if (name === 'finish') sound.lapChime();
}

const STEP = 1 / 120;
let last = performance.now();
let accumulator = 0;

/** One frame: step the simulation, choose the camera, draw, update the status line. */
function frame(now) {
  requestAnimationFrame(frame);
  let elapsed = (now - last) / 1000;
  last = now;
  if (elapsed > 0.25) elapsed = 0.25;
  accumulator += elapsed;

  if (input.pause && !wasPauseDown && race.state === 'racing') paused = !paused;
  wasPauseDown = input.pause;

  if (input.confirm) {
    sound.unlock();
    if (race.state === 'title') race.beginCountdown();
    else if (race.state === 'finished') {
      race.beginCountdown();
    }
    input.confirm = false;
  }

  const liveControl = controlFromInput(input);
  const control = shotName !== null && race.state === 'racing'
    ? driverControl(AUTOPILOT, race.player, race.cars, race.track, race.player.totalProgress)
    : liveControl;
  while (accumulator >= STEP) {
    if (!paused) {
      race.step(STEP, control, onRaceEvent);
      if (race.state === 'racing') smoke.spawn(race.cars);
    }
    accumulator -= STEP;
  }

  cameraMode = race.state === 'title' || race.state === 'finished' ? 'overview' : 'follow';
  const camera = cameraMode === 'overview' ? overviewCamera(view) : followCamera(race.player, view);
  const blink = Math.floor(now / 550) % 2 === 0;
  drawFrame(ctx, race, scenery, smoke, camera, view, blink, Math.min(elapsed, 0.05));
  if (race.state === 'racing' || race.state === 'countdown') sound.update(race.player, race.state === 'racing');
  else sound.idle();

  if (paused) {
    ctx.fillStyle = 'rgba(10,13,17,0.5)';
    ctx.fillRect(0, 0, view.width, view.height);
    ctx.fillStyle = '#f3ede2';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', view.width / 2, view.height / 2);
  }
  status.textContent = race.state === 'racing'
    ? `Lap ${Math.min(3, race.player.lap)} of 3, position ${race.playerPosition()} of 6, ${race.player.kmh()} kilometres per hour.`
    : `Sunspire Grand Prix: ${race.state}.`;
}
requestAnimationFrame(frame);
