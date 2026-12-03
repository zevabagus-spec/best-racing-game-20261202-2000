// All drawing: the pre-rendered circuit (grass, asphalt, kerbs, start line, trees, pond and
// grandstand baked once into an offscreen canvas), the cars with their shadows and drift
// smoke, and the screen-space HUD — lap counter, speed readout, position, race clock,
// minimap, start lights and the title and results screens. Nothing here changes the game;
// it only reads the race.

import { CAR_LENGTH, CAR_WIDTH } from './car.js';
import { COUNTDOWN_SECONDS, RACE_LAPS, formatTime } from './race.js';
import { ROAD_HALF, WORLD, pointAt } from './track.js';

/** Deterministic little random generator so the scenery is the same on every load. */
function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** Stroke the centreline path onto a context, optionally offset sideways. */
function tracePath(ctx, track, lateral) {
  const pts = track.points;
  ctx.beginPath();
  for (let i = 0; i <= pts.length; i += 1) {
    const p = pts[i % pts.length];
    const x = p.x + p.nx * lateral;
    const y = p.y + p.ny * lateral;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
}

/** The checkered start/finish band across the road at the line. */
function drawStartLine(ctx, track) {
  const s = pointAt(track, 0, 0);
  const rows = 3;
  const cols = 10;
  const cellW = (ROAD_HALF * 2) / cols;
  const cellL = 13;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const along = -cellL / 2 + (r * cellL) / rows;
      const side = -ROAD_HALF + c * cellW;
      const cx = s.x + s.tx * along + s.nx * (side + cellW / 2);
      const cy = s.y + s.ty * along + s.ny * (side + cellW / 2);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.atan2(s.ty, s.tx));
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f2f2ee' : '#191c20';
      ctx.fillRect(-cellW / 2, -cellL / rows / 2, cellW, cellL / rows);
      ctx.restore();
    }
  }
}

/** Bake the whole circuit into an offscreen canvas once; frames then just blit it. */
export function buildScenery(track) {
  const canvas = document.createElement('canvas');
  canvas.width = WORLD.width;
  canvas.height = WORLD.height;
  const ctx = canvas.getContext('2d');
  const rand = seededRandom(20261202);

  ctx.fillStyle = '#4a7c3f';
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  for (let i = 0; i < 46; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.05)';
    const w = 90 + rand() * 200;
    ctx.fillRect(rand() * WORLD.width, 0, w, WORLD.height);
  }
  ctx.fillStyle = '#5d8a48';
  for (let i = 0; i < 260; i += 1) {
    ctx.beginPath();
    ctx.arc(rand() * WORLD.width, rand() * WORLD.height, 14 + rand() * 42, 0, Math.PI * 2);
    ctx.fill();
  }

  const pond = pointAt(track, track.length * 0.52, 330);
  ctx.fillStyle = '#3f6d8e';
  ctx.beginPath();
  ctx.ellipse(pond.x, pond.y, 190, 110, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath();
  ctx.ellipse(pond.x - 40, pond.y - 26, 90, 42, 0.4, 0, Math.PI * 2);
  ctx.fill();

  tracePath(ctx, track, 0);
  ctx.strokeStyle = '#7a6248';
  ctx.lineWidth = ROAD_HALF * 2 + 26;
  ctx.lineJoin = 'round';
  ctx.stroke();
  tracePath(ctx, track, 0);
  ctx.strokeStyle = '#3a3f46';
  ctx.lineWidth = ROAD_HALF * 2;
  ctx.stroke();

  for (const side of [-1, 1]) {
    const pts = track.points;
    for (let i = 0; i < pts.length; i += 6) {
      const p = pts[i];
      if (Math.abs(p.curve) < 0.0016) continue;
      ctx.fillStyle = Math.floor(i / 6) % 2 === 0 ? '#c93b31' : '#e9e6dd';
      const cx = p.x + p.nx * side * (ROAD_HALF + 5);
      const cy = p.y + p.ny * side * (ROAD_HALF + 5);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.atan2(p.ty, p.tx));
      ctx.fillRect(-13, -6, 26, 12);
      ctx.restore();
    }
  }
  for (const side of [-1, 1]) {
    tracePath(ctx, track, side * (ROAD_HALF - 4));
    ctx.strokeStyle = '#e9e6dd';
    ctx.lineWidth = 5;
    ctx.stroke();
  }
  tracePath(ctx, track, 0);
  ctx.strokeStyle = 'rgba(233,230,221,0.35)';
  ctx.lineWidth = 4;
  ctx.setLineDash([34, 30]);
  ctx.stroke();
  ctx.setLineDash([]);
  drawStartLine(ctx, track);

  const stand = pointAt(track, track.length * 0.985, -(ROAD_HALF + 120));
  ctx.save();
  ctx.translate(stand.x, stand.y);
  ctx.rotate(Math.atan2(stand.ty, stand.tx));
  ctx.fillStyle = '#8b93a0';
  ctx.fillRect(-170, -34, 340, 68);
  ctx.fillStyle = '#5d646f';
  ctx.fillRect(-170, -34, 340, 12);
  const crowd = ['#d63b2f', '#f5b81d', '#2f6fd6', '#e8e4da', '#37a24b'];
  for (let i = 0; i < 210; i += 1) {
    ctx.fillStyle = crowd[i % crowd.length];
    ctx.fillRect(-162 + rand() * 318, -18 + rand() * 44, 5, 5);
  }
  ctx.restore();

  for (let i = 0; i < 170; i += 1) {
    const x = 60 + rand() * (WORLD.width - 120);
    const y = 60 + rand() * (WORLD.height - 120);
    let near = false;
    for (let k = 0; k < track.points.length; k += 14) {
      const p = track.points[k];
      if (Math.hypot(p.x - x, p.y - y) < ROAD_HALF + 66) { near = true; break; }
    }
    if (near) continue;
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.arc(x + 5, y + 7, 17 + rand() * 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = i % 3 === 0 ? '#2e5d27' : '#38692f';
    ctx.beginPath();
    ctx.arc(x, y, 16 + rand() * 11, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvas;
}

/** One car: soft shadow, angled body, cockpit, stripe and number, front wheels turned. */
function drawCar(ctx, car, isPlayer) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(4, 6, CAR_LENGTH * 0.58, CAR_WIDTH * 0.72, car.angle, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(car.angle);
  ctx.fillStyle = '#14161a';
  for (const [wx, wy] of [[13, -13], [13, 13], [-13, -13], [-13, 13]]) {
    ctx.save();
    ctx.translate(wx, wy);
    if (wx > 0) ctx.rotate(car.steerVisual * 0.42);
    ctx.fillRect(-5, -2.6, 10, 5.2);
    ctx.restore();
  }
  ctx.fillStyle = car.body;
  ctx.beginPath();
  ctx.roundRect(-CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 7);
  ctx.fill();
  ctx.fillStyle = car.trim;
  ctx.fillRect(-CAR_LENGTH / 2 + 4, -3.4, CAR_LENGTH - 8, 6.8);
  ctx.beginPath();
  ctx.roundRect(1, -CAR_WIDTH / 2 + 4.5, 13, CAR_WIDTH - 9, 4);
  ctx.fillStyle = '#1d2733';
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(-CAR_LENGTH / 2 + 2.5, -CAR_WIDTH / 2 + 2, 6, CAR_WIDTH - 4, 3);
  ctx.fillStyle = car.trim;
  ctx.fill();
  ctx.fillStyle = '#f3ede2';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.number), -8, 0.5);
  ctx.restore();
  if (isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y - 34);
    ctx.fillStyle = '#f5b81d';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-7, -10);
    ctx.lineTo(7, -10);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

/** Drift smoke: soft grey puffs spawned at the rear wheels while a car slides. */
export class Smoke {
  constructor() {
    this.puffs = [];
  }

  /** Spawn puffs for every car that is sliding hard this frame. */
  spawn(cars) {
    for (const car of cars) {
      if (!car.drifting && car.skid < 0.55) continue;
      const back = car.angle + Math.PI;
      this.puffs.push({
        x: car.x + Math.cos(back) * 18 + (Math.random() - 0.5) * 10,
        y: car.y + Math.sin(back) * 18 + (Math.random() - 0.5) * 10,
        r: 6 + Math.random() * 6,
        life: 0.55,
      });
    }
    if (this.puffs.length > 260) this.puffs.splice(0, this.puffs.length - 260);
  }

  /** Age and draw the puffs in world space. */
  draw(ctx, dt) {
    this.puffs = this.puffs.filter((p) => (p.life -= dt) > 0);
    for (const p of this.puffs) {
      p.r += dt * 26;
      ctx.fillStyle = `rgba(225,225,220,${(p.life * 0.4).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** A rounded panel in screen space. */
function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(13,16,20,0.66)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
}

/** The corner minimap: the whole circuit as a line, cars as coloured dots, player ringed. */
function drawMinimap(ctx, race, x, y, w, h) {
  panel(ctx, x, y, w, h);
  const scale = Math.min((w - 18) / WORLD.width, (h - 18) / WORLD.height);
  const ox = x + (w - WORLD.width * scale) / 2;
  const oy = y + (h - WORLD.height * scale) / 2;
  ctx.strokeStyle = 'rgba(240,238,230,0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  const pts = race.track.points;
  for (let i = 0; i <= pts.length; i += 4) {
    const p = pts[i % pts.length];
    const px = ox + p.x * scale;
    const py = oy + p.y * scale;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
  for (const car of race.cars) {
    ctx.fillStyle = car.body;
    ctx.beginPath();
    ctx.arc(ox + car.x * scale, oy + car.y * scale, car === race.player ? 4.4 : 3.2, 0, Math.PI * 2);
    ctx.fill();
    if (car === race.player) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }
}

/** Everything the driver needs, drawn over the world in screen space. */
function drawHud(ctx, race, view) {
  const player = race.player;
  const lap = Math.min(RACE_LAPS, player.lap);
  panel(ctx, 16, 16, 218, 96);
  ctx.fillStyle = '#f3ede2';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`LAP ${lap}/${RACE_LAPS}`, 30, 54);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(243,237,226,0.8)';
  ctx.fillText(`TIME ${formatTime(race.time)}`, 30, 80);
  ctx.fillText(`BEST ${formatTime(player.bestLapTime)}`, 30, 100);

  const pos = race.playerPosition();
  panel(ctx, view.width - 150, 16, 134, 96);
  ctx.fillStyle = '#f5b81d';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`P${pos}`, view.width - 83, 62);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(243,237,226,0.8)';
  ctx.fillText(`of ${race.cars.length} cars`, view.width - 83, 88);

  panel(ctx, view.width - 196, view.height - 118, 180, 102);
  ctx.fillStyle = '#f3ede2';
  ctx.font = 'bold 46px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(player.kmh()), view.width - 106, view.height - 58);
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(243,237,226,0.75)';
  ctx.fillText('km/h', view.width - 106, view.height - 32);
  const barRatio = Math.min(1, player.speed() / player.topSpeed);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(view.width - 178, view.height - 108, 144, 7);
  ctx.fillStyle = player.onGrass ? '#c93b31' : '#37a24b';
  ctx.fillRect(view.width - 178, view.height - 108, 144 * barRatio, 7);

  drawMinimap(ctx, race, 16, view.height - 150, 208, 134);
  if (player.onGrass && race.state === 'racing') {
    ctx.fillStyle = '#e2574c';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('OFF TRACK', view.width / 2, view.height - 26);
  }
}

/** The three-reds-then-green start lights, centre screen. */
function drawLights(ctx, race, view) {
  const lit = race.state === 'countdown' ? race.lightsShown : 3;
  const cx = view.width / 2;
  const cy = view.height * 0.3;
  panel(ctx, cx - 118, cy - 44, 236, 88);
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.arc(cx - 62 + i * 62, cy, 25, 0, Math.PI * 2);
    ctx.fillStyle = race.state === 'racing' || i < lit ? (race.state === 'racing' ? '#37d05a' : '#e23b30') : '#3a3f46';
    ctx.fill();
  }
  ctx.fillStyle = '#f3ede2';
  ctx.font = 'bold 21px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(race.state === 'racing' ? 'GO!' : 'ON THE GRID', cx, cy + 68);
}

/** Centre-screen announcements: FINAL LAP, LAP 2, WRONG WAY never happens here. */
function drawBanner(ctx, race, view) {
  if (race.banner === null || race.bannerTime <= 0) return;
  ctx.fillStyle = 'rgba(13,16,20,0.55)';
  ctx.fillRect(0, view.height * 0.2, view.width, 74);
  ctx.fillStyle = '#f5b81d';
  ctx.font = 'bold 42px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(race.banner, view.width / 2, view.height * 0.2 + 52);
}

/** The title screen: name, the whole circuit behind it, controls and the start prompt. */
function drawTitle(ctx, race, view, blink) {
  ctx.fillStyle = 'rgba(10,13,17,0.45)';
  ctx.fillRect(0, 0, view.width, view.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f5b81d';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('SUNSPIRE', view.width / 2, 104);
  ctx.fillStyle = '#f3ede2';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText('GRAND PRIX', view.width / 2, 148);
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(243,237,226,0.9)';
  ctx.fillText(`${RACE_LAPS} laps · 6 cars · one very bendy circuit`, view.width / 2, 182);
  panel(ctx, view.width / 2 - 250, view.height - 158, 500, 92);
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = '#f3ede2';
  ctx.fillText('Arrows / WASD drive · Space handbrake · P pause', view.width / 2, view.height - 122);
  ctx.fillStyle = 'rgba(243,237,226,0.75)';
  ctx.fillText('Brake early for the hairpins. The grass is slow. The rivals are not.', view.width / 2, view.height - 94);
  if (blink) {
    ctx.fillStyle = '#f5b81d';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('PRESS ENTER TO RACE', view.width / 2, view.height - 34);
  }
}

/** The results screen: final order, times and gaps, over the circuit view. */
function drawResults(ctx, race, view, blink) {
  ctx.fillStyle = 'rgba(10,13,17,0.52)';
  ctx.fillRect(0, 0, view.width, view.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f5b81d';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText(race.winner === race.player ? 'YOU WIN THE SUNSPIRE GP!' : `${race.winner.name} WINS THE SUNSPIRE GP`, view.width / 2, 84);
  const rows = race.standings();
  const top = 116;
  panel(ctx, view.width / 2 - 264, top, 528, rows.length * 37 + 22);
  ctx.font = '18px system-ui, sans-serif';
  rows.forEach((car, i) => {
    const y = top + 40 + i * 37;
    ctx.textAlign = 'left';
    ctx.fillStyle = car === race.player ? '#f5b81d' : '#f3ede2';
    ctx.fillText(`${i + 1}.  #${car.number} ${car.name}`, view.width / 2 - 240, y);
    ctx.textAlign = 'right';
    const detail = car.finishTime !== null ? formatTime(car.finishTime) : car === race.winner ? '' : `lap ${Math.min(RACE_LAPS, car.lap)}`;
    ctx.fillText(detail, view.width / 2 + 240, y);
  });
  ctx.textAlign = 'center';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(243,237,226,0.85)';
  ctx.fillText(`Your best lap: ${formatTime(race.player.bestLapTime)}`, view.width / 2, top + rows.length * 37 + 52);
  if (blink) {
    ctx.fillStyle = '#f5b81d';
    ctx.font = 'bold 21px system-ui, sans-serif';
    ctx.fillText('PRESS ENTER TO RACE AGAIN', view.width / 2, view.height - 36);
  }
}

/**
 * Draw one frame. camera: {x, y, zoom} in world space; view: {width, height} in pixels.
 * `scenery` is the canvas from buildScenery; `smoke` a Smoke instance stepped by main.js.
 */
export function drawFrame(ctx, race, scenery, smoke, camera, view, blink, dt) {
  ctx.fillStyle = '#4a7c3f';
  ctx.fillRect(0, 0, view.width, view.height);
  ctx.save();
  ctx.translate(view.width / 2, view.height / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);
  ctx.drawImage(scenery, 0, 0);
  smoke.draw(ctx, dt);
  const order = [...race.cars].sort((a, b) => a.y - b.y);
  for (const car of order) drawCar(ctx, car, car === race.player);
  ctx.restore();

  if (race.state === 'title') drawTitle(ctx, race, view, blink);
  else if (race.state === 'finished') drawResults(ctx, race, view, blink);
  else {
    drawHud(ctx, race, view);
    if (race.state === 'countdown' || (race.state === 'racing' && race.time < 0.9)) drawLights(ctx, race, view);
    drawBanner(ctx, race, view);
  }
}

/** Camera helpers: follow the player with speed look-ahead, or frame the whole circuit. */
export function followCamera(player, view) {
  const speedRatio = Math.min(1, player.speed() / player.topSpeed);
  const zoom = Math.min(view.width / 1050, view.height / 700) * (1.06 - speedRatio * 0.24);
  const lookX = player.x + player.vx * 0.42;
  const lookY = player.y + player.vy * 0.42;
  const halfW = view.width / 2 / zoom;
  const halfH = view.height / 2 / zoom;
  return {
    x: Math.max(halfW - 60, Math.min(WORLD.width - halfW + 60, lookX)),
    y: Math.max(halfH - 60, Math.min(WORLD.height - halfH + 60, lookY)),
    zoom,
  };
}

/** The overview camera for the title and results screens: the whole circuit, fitted. */
export function overviewCamera(view) {
  const zoom = Math.min(view.width / (WORLD.width + 90), view.height / (WORLD.height + 90));
  return { x: WORLD.width / 2, y: WORLD.height / 2, zoom };
}

/** Exposed for the screenshot scenes: how long the lights take, for timing a staged GO. */
export const LIGHTS_SECONDS = COUNTDOWN_SECONDS;
