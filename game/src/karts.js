// karts.js — the eight racers: arcade driving physics with drift-boost,
// rubber-banded rival AI that follows the racing line, and race standings.

import {
  SAMPLE_COUNT, START_INDEX, TRACK_WIDTH, nearestSample, onShortcut,
  pointAt, sampleAt,
} from './track.js';

export const RACERS = [
  { name: 'YOU', body: '#e63b2e', trim: '#ffd75e', helmet: '#fff3d6', skill: 1 },
  { name: 'PIP', body: '#2e7de6', trim: '#bfe3ff', helmet: '#ffe08a', skill: 0.965 },
  { name: 'MOMO', body: '#ff8ac2', trim: '#7a1f4d', helmet: '#ffffff', skill: 0.95 },
  { name: 'JUN', body: '#37b24d', trim: '#e9ffd2', helmet: '#20301c', skill: 0.94 },
  { name: 'SABLE', body: '#7048e8', trim: '#ffd6ff', helmet: '#1c1230', skill: 0.93 },
  { name: 'OTTO', body: '#f08c00', trim: '#3d2c00', helmet: '#fff3d6', skill: 0.915 },
  { name: 'WREN', body: '#12b5a5', trim: '#083f3a', helmet: '#ffe08a', skill: 0.9 },
  { name: 'BOBO', body: '#e6c832', trim: '#6b4e00', helmet: '#402b00', skill: 0.885 },
];

export function makeKart(index) {
  const row = Math.floor(index / 2);
  const col = index % 2;
  const gridIndex = START_INDEX - 10 - row * 9;
  const p = pointAt(gridIndex, col === 0 ? -42 : 42);
  return {
    index,
    name: RACERS[index].name,
    colors: RACERS[index],
    skill: RACERS[index].skill,
    isPlayer: index === 0,
    x: p.x, y: p.y, angle: p.angle,
    vx: 0, vy: 0, speed: 0,
    sample: ((gridIndex % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT,
    progress: gridIndex,
    lap: 1,
    finished: false,
    finishTime: 0,
    drift: 0, driftCharge: 0, driftDir: 0,
    boost: 0, spin: 0, shield: 0, star: 0,
    item: null, itemRoll: 0,
    lane: (col === 0 ? -1 : 1) * (18 + row * 7),
    wobble: index * 1.7,
  };
}

export function makeField() {
  return RACERS.map((_, i) => makeKart(i));
}

const MAX_SPEED = 430;
const ACCEL = 330;
const REVERSE_MAX = 130;

export function surfaceAt(kart) {
  const near = nearestSample(kart.x, kart.y, kart.sample, 70);
  kart.sample = near.index;
  if (near.distance <= TRACK_WIDTH / 2) return 'road';
  if (onShortcut(kart.x, kart.y)) return 'dirt';
  return 'grass';
}

// Advance unwrapped progress; crossing the start sample bumps the lap.
export function trackProgress(kart) {
  const near = nearestSample(kart.x, kart.y, kart.sample, 70);
  let delta = near.index - kart.sample;
  if (delta > SAMPLE_COUNT / 2) delta -= SAMPLE_COUNT;
  if (delta < -SAMPLE_COUNT / 2) delta += SAMPLE_COUNT;
  kart.sample = near.index;
  kart.progress += delta;
  const lapsDone = Math.floor((kart.progress - START_INDEX) / SAMPLE_COUNT);
  kart.lap = Math.max(1, lapsDone + 1);
  return near.distance;
}

export function driveKart(kart, input, dt, surface) {
  if (kart.spin > 0) {
    kart.spin -= dt;
    kart.angle += dt * 11;
    kart.vx *= Math.pow(0.12, dt);
    kart.vy *= Math.pow(0.12, dt);
    kart.x += kart.vx * dt;
    kart.y += kart.vy * dt;
    kart.speed = Math.hypot(kart.vx, kart.vy);
    return;
  }
  const forwardX = Math.cos(kart.angle);
  const forwardY = Math.sin(kart.angle);
  const forwardSpeed = kart.vx * forwardX + kart.vy * forwardY;
  const gripBase = surface === 'road' ? 9.5 : surface === 'dirt' ? 6.5 : 4.2;
  const topSpeed = (surface === 'road' ? MAX_SPEED : surface === 'dirt' ? 330 : 215) *
    (kart.boost > 0 ? 1.42 : 1) * (kart.star > 0 ? 1.18 : 1);

  // Drift: hold drift while steering at speed; charge grows, release boosts.
  const wantDrift = input.drift && input.steer !== 0 && forwardSpeed > 190;
  if (wantDrift && kart.drift === 0) {
    kart.drift = 1;
    kart.driftDir = input.steer;
    kart.driftCharge = 0;
  }
  if (kart.drift > 0) {
    if (!input.drift || forwardSpeed < 120) {
      if (kart.driftCharge > 0.55) kart.boost = Math.max(kart.boost, 0.65 + kart.driftCharge * 0.35);
      kart.drift = 0;
      kart.driftCharge = 0;
    } else {
      kart.driftCharge = Math.min(1.6, kart.driftCharge + dt);
    }
  }

  const steerRate = kart.drift > 0 ? 2.55 : 2.05;
  const speedFactor = Math.min(1, Math.abs(forwardSpeed) / 150);
  kart.angle += input.steer * steerRate * speedFactor * dt *
    (forwardSpeed < 0 ? -1 : 1) * (kart.drift > 0 ? 1 : 1);

  if (input.throttle > 0 && forwardSpeed < topSpeed) {
    kart.vx += Math.cos(kart.angle) * ACCEL * input.throttle * dt;
    kart.vy += Math.sin(kart.angle) * ACCEL * input.throttle * dt;
  }
  if (input.throttle < 0) {
    if (forwardSpeed > 30) {
      kart.vx -= Math.cos(kart.angle) * 520 * dt;
      kart.vy -= Math.sin(kart.angle) * 520 * dt;
    } else if (forwardSpeed > -REVERSE_MAX) {
      kart.vx -= Math.cos(kart.angle) * 210 * dt;
      kart.vy -= Math.sin(kart.angle) * 210 * dt;
    }
  }
  if (kart.boost > 0) {
    kart.boost -= dt;
    kart.vx += Math.cos(kart.angle) * 560 * dt;
    kart.vy += Math.sin(kart.angle) * 560 * dt;
  }
  if (kart.shield > 0) kart.shield -= dt;
  if (kart.star > 0) kart.star -= dt;

  // Grip: kill lateral velocity, keep the forward component.
  const fx = Math.cos(kart.angle);
  const fy = Math.sin(kart.angle);
  const fwd = kart.vx * fx + kart.vy * fy;
  const latX = kart.vx - fx * fwd;
  const latY = kart.vy - fy * fwd;
  const grip = kart.drift > 0 ? 2.1 : gripBase;
  const keep = Math.pow(0.5, grip * dt * 2.2);
  kart.vx = fx * fwd + latX * keep;
  kart.vy = fy * fwd + latY * keep;

  const drag = surface === 'grass' ? 0.55 : 0.16;
  const damp = Math.pow(1 - drag, dt * 3);
  kart.vx *= damp;
  kart.vy *= damp;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.speed = Math.hypot(kart.vx, kart.vy);
}

// Rival AI: aim at a point ahead on the racing line, brake for curvature,
// drift the hairpin, and rubber-band gently so comebacks stay possible.
export function aiInput(kart, playerProgress, time) {
  const gap = playerProgress - kart.progress;
  const rubber = Math.max(-0.045, Math.min(0.07, gap / 2600));
  const lookAhead = 26 + kart.speed * 0.055;
  const laneWave = Math.sin(time * 0.35 + kart.wobble) * 26;
  const target = pointAt(kart.sample + lookAhead, kart.lane + laneWave);
  let diff = Math.atan2(target.y - kart.y, target.x - kart.x) - kart.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const ahead = sampleAt(kart.sample + 30);
  const corner = Math.abs(ahead.curve);
  const cornerSpeed = 430 - Math.min(215, corner * 2600);
  const pace = kart.skill + rubber;
  const throttle = kart.speed < cornerSpeed * pace + 60 ? 1 : 0.25;
  return {
    steer: Math.max(-1, Math.min(1, diff * 2.4)),
    throttle,
    drift: Math.abs(diff) > 0.62 && kart.speed > 260,
    pace,
  };
}

export function standings(karts) {
  return [...karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
}

export function placeOf(karts, kart) {
  return standings(karts).indexOf(kart) + 1;
}

export function ordinal(n) {
  return ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][n - 1] || `${n}th`;
}
