// The Sunspire circuit: a closed loop defined by hand-placed control points, smoothed with a
// Catmull-Rom spline and sampled into a centreline table. Every other module reads the track
// through this table: position, tangent, normal, cumulative distance and curvature per sample.

/** World size in pixels; the camera and the pre-rendered scenery live inside this box. */
export const WORLD = { width: 2640, height: 1960 };

/** Half the road width in pixels: the asphalt spans this far either side of the centreline. */
export const ROAD_HALF = 64;

/** Control points of the circuit, in driving order. The first point is the start/finish line. */
const CONTROL_POINTS = [
  [420, 1180], [400, 760], [520, 430], [830, 290], [1240, 270], [1560, 400],
  [1640, 700], [1900, 830], [2240, 800], [2380, 1080], [2260, 1420], [1920, 1560],
  [1560, 1470], [1330, 1230], [1010, 1330], [680, 1300], [470, 1380],
];

/** How many centreline samples the spline is baked into. */
const SAMPLES = 900;

/** One point of a Catmull-Rom spline through p0..p3 at t in [0, 1]. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/**
 * Build the centreline table: SAMPLES entries, each {x, y, tx, ty, nx, ny, dist, curve}, where
 * dist is the distance along the lap from the start line and curve the signed curvature
 * (1 / turn radius). Also returns the total lap length.
 */
export function buildTrack() {
  const raw = [];
  const n = CONTROL_POINTS.length;
  const perSegment = Math.floor(SAMPLES / n);
  for (let i = 0; i < n; i += 1) {
    const p0 = CONTROL_POINTS[(i + n - 1) % n];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % n];
    const p3 = CONTROL_POINTS[(i + 2) % n];
    for (let j = 0; j < perSegment; j += 1) raw.push(catmullRom(p0, p1, p2, p3, j / perSegment));
  }
  const points = raw.map(([x, y], i) => {
    const prev = raw[(i + raw.length - 1) % raw.length];
    const next = raw[(i + 1) % raw.length];
    let tx = next[0] - prev[0];
    let ty = next[1] - prev[1];
    const len = Math.hypot(tx, ty) || 1;
    tx /= len;
    ty /= len;
    return { x, y, tx, ty, nx: -ty, ny: tx, dist: 0, curve: 0 };
  });
  let length = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    a.dist = length;
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  for (let i = 0; i < points.length; i += 1) {
    const a = points[(i + points.length - 2) % points.length];
    const b = points[(i + 2) % points.length];
    const here = points[i];
    const cross = (b.x - a.x) * here.ty - (b.y - a.y) * here.tx;
    const span = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    here.curve = cross / (span * span) * 2;
  }
  return { points, length, samples: points.length };
}

/** Wrap a distance along the lap into [0, length). */
export function wrapDist(track, dist) {
  const m = dist % track.length;
  return m < 0 ? m + track.length : m;
}

/** The centreline sample whose dist is nearest the given lap distance. */
export function sampleAt(track, dist) {
  const d = wrapDist(track, dist);
  let lo = 0;
  let hi = track.points.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (track.points[mid].dist < d) lo = mid + 1;
    else hi = mid;
  }
  return track.points[lo % track.points.length];
}

/** World position at a lap distance plus a lateral offset (positive = left of travel). */
export function pointAt(track, dist, lateral) {
  const s = sampleAt(track, dist);
  return { x: s.x + s.nx * lateral, y: s.y + s.ny * lateral, tx: s.tx, ty: s.ty, nx: s.nx, ny: s.ny, curve: s.curve };
}

/**
 * Index of the centreline sample nearest a world point, searching a window around `hint`
 * (the caller's last known index) and falling back to a full scan when the window misses.
 */
export function nearestIndex(track, x, y, hint) {
  const pts = track.points;
  const count = pts.length;
  let best = -1;
  let bestSq = Infinity;
  const scan = (from, to) => {
    for (let k = from; k <= to; k += 1) {
      const p = pts[((k % count) + count) % count];
      const dx = p.x - x;
      const dy = p.y - y;
      const sq = dx * dx + dy * dy;
      if (sq < bestSq) {
        bestSq = sq;
        best = ((k % count) + count) % count;
      }
    }
  };
  if (hint >= 0) scan(hint - 60, hint + 60);
  if (bestSq > 220 * 220) scan(0, count - 1);
  return best;
}

/**
 * A car's standing on the track: the sample it sits on, its lateral offset from the
 * centreline (positive = left) and how far along that sample's segment it has travelled.
 */
export function trackStanding(track, x, y, hint) {
  const index = nearestIndex(track, x, y, hint);
  const p = track.points[index];
  const dx = x - p.x;
  const dy = y - p.y;
  return { index, lateral: dx * p.nx + dy * p.ny, along: dx * p.tx + dy * p.ty, dist: p.dist };
}
