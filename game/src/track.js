// track.js — the Lantern GP circuit: a closed spline through a lantern-lit
// village, its racing line, item pads, boost strips and the bamboo shortcut.

export const TRACK_WIDTH = 190;
export const TOTAL_LAPS = 3;

// Control points of the closed loop (world units). The start/finish straight
// runs along the bottom; the hairpin at the top-left rewards a held drift.
const CONTROL = [
  [0, 620], [520, 660], [980, 560], [1180, 300], [1080, 40],
  [760, -90], [430, -30], [300, -300], [40, -430], [-330, -380],
  [-560, -120], [-520, 220], [-330, 500],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  const axis = (a, b, c, d) =>
    0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 +
      (-a + 3 * b - 3 * c + d) * t3);
  return [axis(p0[0], p1[0], p2[0], p3[0]), axis(p0[1], p1[1], p2[1], p3[1])];
}

export function buildTrackSamples(perSegment = 42) {
  const samples = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i += 1) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < perSegment; j += 1) {
      const [x, y] = catmullRom(p0, p1, p2, p3, j / perSegment);
      samples.push({ x, y, angle: 0, curve: 0 });
    }
  }
  const m = samples.length;
  for (let i = 0; i < m; i += 1) {
    const prev = samples[(i - 1 + m) % m];
    const next = samples[(i + 1) % m];
    samples[i].angle = Math.atan2(next.y - prev.y, next.x - prev.x);
    let turn = next.angle - prev.angle;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    samples[i].curve = turn;
  }
  return samples;
}

export const SAMPLES = buildTrackSamples();
export const SAMPLE_COUNT = SAMPLES.length;

// Index 0 sits on the start straight; karts grid up just behind it.
export const START_INDEX = 6;

export function sampleAt(index) {
  return SAMPLES[((Math.round(index) % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT];
}

export function pointAt(index, lateral = 0) {
  const s = sampleAt(index);
  return {
    x: s.x + Math.cos(s.angle + Math.PI / 2) * lateral,
    y: s.y + Math.sin(s.angle + Math.PI / 2) * lateral,
    angle: s.angle,
  };
}

// Nearest centreline sample to a world point, searching a window around a
// hint so progress tracking stays cheap and cannot jump across the infield.
export function nearestSample(x, y, hint = 0, window = 90) {
  let best = hint;
  let bestDist = Infinity;
  for (let d = -window; d <= window; d += 1) {
    const i = (((hint + d) % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT;
    const s = SAMPLES[i];
    const dist = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }
  return { index: best, distance: Math.sqrt(bestDist) };
}

export function nearestSampleGlobal(x, y) {
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < SAMPLE_COUNT; i += 2) {
    const s = SAMPLES[i];
    const dist = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }
  return nearestSample(x, y, best, 6);
}

// The bamboo shortcut: a dirt cut across the infield bend near sample 300.
// Riding it is legal — it is slower per metre but far shorter.
export const SHORTCUT = { from: 268, to: 348, width: 92 };

export function shortcutPoint(t) {
  const a = sampleAt(SHORTCUT.from);
  const b = sampleAt(SHORTCUT.to);
  const bend = Math.sin(t * Math.PI) * 130;
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t - bend,
  };
}

export function onShortcut(x, y) {
  let best = Infinity;
  for (let i = 0; i <= 24; i += 1) {
    const p = shortcutPoint(i / 24);
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < best) best = d;
  }
  return best < SHORTCUT.width / 2;
}

// Item pads: two rows of four glowing boxes, respawning after a pickup.
export const ITEM_PADS = [];
for (const base of [96, 402]) {
  for (const lateral of [-58, -20, 20, 58]) {
    const p = pointAt(base, lateral);
    ITEM_PADS.push({ x: p.x, y: p.y, taken: 0 });
  }
}

// Boost strips on the two fast exits.
export const BOOST_STRIPS = [150, 470].map((index) => {
  const p = pointAt(index, 0);
  return { x: p.x, y: p.y, angle: p.angle, index };
});

// Deterministic decoration scatter (seeded, so every load looks the same):
// lanterns hug the track edge, trees and houses fill the infield.
function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function buildDecorations() {
  const rand = seededRandom(20261222);
  const lanterns = [];
  for (let i = 0; i < SAMPLE_COUNT; i += 14) {
    const side = (i / 14) % 2 === 0 ? 1 : -1;
    const p = pointAt(i, side * (TRACK_WIDTH / 2 + 34));
    lanterns.push({ x: p.x, y: p.y, hue: [16, 42, 350, 190][Math.floor(rand() * 4)] });
  }
  const trees = [];
  const houses = [];
  for (let tries = 0; tries < 900 && trees.length < 150; tries += 1) {
    const x = -950 + rand() * 2600;
    const y = -760 + rand() * 1750;
    if (nearestSampleGlobal(x, y).distance < TRACK_WIDTH / 2 + 70) continue;
    if (onShortcut(x, y)) continue;
    if (rand() < 0.16 && houses.length < 16) {
      houses.push({ x, y, w: 74 + rand() * 46, roof: [8, 28, 205, 150][Math.floor(rand() * 4)] });
    } else {
      trees.push({ x, y, r: 22 + rand() * 26, tone: rand() });
    }
  }
  const bamboo = [];
  for (let i = 0; i < 46; i += 1) {
    const t = rand();
    const p = shortcutPoint(t);
    const side = rand() < 0.5 ? -1 : 1;
    bamboo.push({
      x: p.x + side * (SHORTCUT.width / 2 + 12 + rand() * 40),
      y: p.y + (rand() - 0.5) * 60,
      h: 46 + rand() * 44,
    });
  }
  return { lanterns, trees, houses, bamboo };
}

export const DECOR = buildDecorations();
