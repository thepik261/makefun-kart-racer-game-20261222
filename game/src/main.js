// main.js — Lantern GP race director: countdown, input, item pads, boost
// strips, kart-vs-kart bumps, lap/finish detection and the render loop.
// ?shot=1..4 stages deterministic scenes for the maker's screenshots.

import {
  BOOST_STRIPS, ITEM_PADS, SAMPLE_COUNT, START_INDEX, TOTAL_LAPS, pointAt,
  sampleAt,
} from './track.js';
import {
  aiInput, driveKart, makeField, ordinal, placeOf, standings,
  surfaceAt, trackProgress,
} from './karts.js';
import { applyHit, burst, rollItem, updateWorldItems, useItem, makeWorldItems } from './items.js';
import { renderRace, VIEW_H, VIEW_W } from './render.js';
import { makeAudio } from './audio.js';

const canvas = document.getElementById('race');
const ctx = canvas.getContext('2d');
const audio = makeAudio();
const keys = new Set();

function freshState() {
  return {
    karts: makeField(),
    world: makeWorldItems(),
    smoke: [],
    phase: 'countdown',
    countdown: 3.4,
    lastCount: 4,
    time: 0,
    raceTime: 0,
    paused: false,
    ticker: null,
    camera: null,
    wrongWayTime: 0,
    wrongWayWarned: false,
    offTrackTime: 0,
    offTrackWarned: false,
    lapStartedAt: 0,
    lastLapSplit: 0,
    shake: 0,
  };
}

let state = freshState();

function say(text) {
  state.ticker = { text, at: state.time };
}

function playerInput() {
  const left = keys.has('arrowleft') || keys.has('a');
  const right = keys.has('arrowright') || keys.has('d');
  const up = keys.has('arrowup') || keys.has('w');
  const down = keys.has('arrowdown') || keys.has('s');
  return {
    steer: (right ? 1 : 0) - (left ? 1 : 0),
    throttle: up ? 1 : down ? -1 : 0,
    drift: keys.has('shift') || keys.has(' '),
  };
}

function onHit(kart, source, attacker) {
  const result = applyHit(state.world, kart, source);
  if (result === 'spun') {
    if (kart.isPlayer || (attacker && attacker.isPlayer)) audio.hit();
    say(source === 'rocket'
      ? `💥 ${attacker ? attacker.name : 'Rocket'} spins ${kart.name}!`
      : `🌶 ${kart.name} hits a chili slick!`);
  } else if (result === 'shielded') {
    audio.shieldPop();
    say(`🏮 ${kart.name}'s lantern shield eats the hit!`);
  }
}

function tryUseItem(kart) {
  if (!kart.item || kart.itemRoll > 0 || kart.spin > 0) return;
  const line = useItem(state.world, kart, state.karts);
  if (!line) return;
  if (kart.isPlayer) {
    if (line.includes('rocket')) audio.rocket();
    else if (line.includes('boost') || line.includes('comet')) audio.boost();
    else audio.pickup();
  }
  say(line);
}

function checkPadsAndStrips(kart) {
  if (!kart.item && kart.itemRoll <= 0) {
    for (const pad of ITEM_PADS) {
      if (pad.taken > 0) continue;
      if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 40) {
        pad.taken = 6;
        kart.itemRoll = 0.85;
        kart.pendingItem = rollItem(placeOf(state.karts, kart));
        if (kart.isPlayer) audio.pickup();
        break;
      }
    }
  }
  for (const strip of BOOST_STRIPS) {
    if (Math.hypot(kart.x - strip.x, kart.y - strip.y) < 74 && kart.boost <= 0) {
      kart.boost = 0.85;
      if (kart.isPlayer) {
        audio.boost();
        say('⚡ Boost strip!');
      }
    }
  }
}

function bumpKarts(dt) {
  const karts = state.karts;
  for (let i = 0; i < karts.length; i += 1) {
    for (let j = i + 1; j < karts.length; j += 1) {
      const a = karts[i];
      const b = karts[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist === 0 || dist >= 52) continue;
      const push = ((52 - dist) / dist) * 0.5;
      a.x -= dx * push;
      a.y -= dy * push;
      b.x += dx * push;
      b.y += dy * push;
      // A star kart bowls rivals over; otherwise it is a friendly shove.
      if (a.star > 0 && b.star <= 0) onHit(b, 'star', a);
      if (b.star > 0 && a.star <= 0) onHit(a, 'star', b);
      const rel = Math.abs(a.speed - b.speed);
      if (rel > 130 && (a.isPlayer || b.isPlayer)) audio.hit();
      void dt;
    }
  }
}

function emitSmoke(kart, dt) {
  if (kart.drift <= 0 && kart.boost <= 0) return;
  if (Math.random() > dt * 46) return;
  state.smoke.push({
    x: kart.x - Math.cos(kart.angle) * 24 + (Math.random() - 0.5) * 22,
    y: kart.y - Math.sin(kart.angle) * 24 + (Math.random() - 0.5) * 22,
    r: 8 + Math.random() * 13,
    life: 0.65,
    blue: kart.driftCharge > 0.55 || kart.boost > 0,
  });
}

// Wrong-way warning: if the player sustains fast travel against the racing
// line for over 0.7s, warn once per episode; the flag only resets once the
// direction of travel is right again, so slowing down cannot re-trigger it.
function checkWrongWay(dt) {
  const player = state.karts[0];
  if (state.phase !== 'racing' || player.finished) {
    state.wrongWayTime = 0;
    state.wrongWayWarned = false;
    return;
  }
  const sample = sampleAt(player.sample);
  const speed = Math.hypot(player.vx, player.vy);
  const dot = speed > 0
    ? (player.vx * Math.cos(sample.angle) + player.vy * Math.sin(sample.angle)) / speed
    : 0;
  if (dot < -0.55 && speed > 140) {
    state.wrongWayTime += dt;
    if (state.wrongWayTime > 0.7 && !state.wrongWayWarned) {
      state.wrongWayWarned = true;
      say('⚠️ WRONG WAY — turn around!');
    }
  } else {
    state.wrongWayTime = 0;
    if (dot >= -0.55) state.wrongWayWarned = false;
  }
}

// Off-track feedback: grass is slow, and the player should feel and read
// that at once — a rumble shake at speed plus one clear hint per excursion
// (the bamboo dirt cut is legal and never warns).
function checkOffTrack(dt, surface) {
  const player = state.karts[0];
  if (state.phase !== 'racing' || player.finished) {
    state.offTrackTime = 0;
    state.offTrackWarned = false;
    return;
  }
  if (surface === 'grass') {
    state.offTrackTime += dt;
    if (player.speed > 170) state.shake = Math.max(state.shake, 3.2);
    if (state.offTrackTime > 0.9 && !state.offTrackWarned) {
      state.offTrackWarned = true;
      say('🌿 Off track — grass is slow! R resets');
    }
  } else {
    state.offTrackTime = 0;
    state.offTrackWarned = false;
  }
}

function formatSplit(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

function stepRace(dt) {
  state.time += dt;
  for (const pad of ITEM_PADS) if (pad.taken > 0) pad.taken -= dt;
  for (const puff of state.smoke) puff.life -= dt;
  state.smoke = state.smoke.filter((p) => p.life > 0);

  if (state.phase === 'countdown') {
    state.countdown -= dt;
    const n = Math.ceil(state.countdown);
    if (n !== state.lastCount && n >= 0) {
      state.lastCount = n;
      audio.count(n === 0);
    }
    if (state.countdown <= 0) {
      state.phase = 'racing';
      say('🏁 GO! First to 3 laps wins');
    }
    updateCamera(dt);
    return;
  }
  if (state.phase === 'racing') state.raceTime += dt;

  const player = state.karts[0];
  for (const kart of state.karts) {
    if (kart.itemRoll > 0) {
      kart.itemRoll -= dt;
      if (kart.itemRoll <= 0) {
        kart.item = kart.pendingItem || 'boost';
        kart.boostsLeft = 3;
        if (kart.isPlayer) say(`🎁 You got ${kart.item.toUpperCase()} — press E`);
      }
    }
    let input;
    if (kart.isPlayer && state.phase === 'racing' && !kart.finished) {
      input = playerInput();
    } else {
      input = aiInput(kart, player.progress, state.time, state.world.slicks);
      // Rivals spend items with intent: rockets at once, slicks when chased.
      if (kart.item && kart.itemRoll <= 0 && Math.random() < dt * 0.55) {
        tryUseItem(kart);
      }
    }
    const surface = surfaceAt(kart);
    if (kart.isPlayer) checkOffTrack(dt, surface);
    const wasDrifting = kart.drift > 0;
    driveKart(kart, input, dt, surface);
    if (kart.isPlayer && wasDrifting && kart.drift === 0 && kart.boost > 0) {
      audio.boost(kart.lastDriftTier);
      say(kart.lastDriftTier >= 2 ? '🔥🔥 SUPER drift boost!' : '🔥 Mini drift boost!');
    }
    emitSmoke(kart, dt);
    const prevLap = kart.lap;
    trackProgress(kart);
    if (kart.lap > prevLap && !kart.finished) {
      if (kart.lap > TOTAL_LAPS) {
        kart.finished = true;
        kart.finishTime = state.raceTime;
        burst(state.world, kart.x, kart.y, '#ffd75e', 46);
        if (kart.isPlayer) {
          state.phase = 'finished';
          audio.fanfare();
        } else {
          say(`🏁 ${kart.name} finishes ${ordinal(placeOf(state.karts, kart))}`);
        }
      } else if (kart.isPlayer) {
        audio.lap();
        // Show the split for the lap just completed, so a clean drift line
        // (or a chili spin) is visible in the clock, not just the place.
        state.lastLapSplit = state.raceTime - state.lapStartedAt;
        state.lapStartedAt = state.raceTime;
        const split = ` · last lap ${formatSplit(state.lastLapSplit)}`;
        say(kart.lap === TOTAL_LAPS
          ? `🔔 FINAL LAP — you are ${ordinal(placeOf(state.karts, kart))}!${split}`
          : `Lap ${kart.lap} of ${TOTAL_LAPS} — ${ordinal(placeOf(state.karts, kart))}${split}`);
      }
    }
    if (!kart.finished) checkPadsAndStrips(kart);
  }

  checkWrongWay(dt);
  bumpKarts(dt);
  updateWorldItems(state.world, state.karts, dt, onHit);
  audio.engine(Math.min(1, player.speed / 520), player.drift > 0);
  updateCamera(dt);
}

function updateCamera(dt) {
  const player = state.karts[0];
  const targetX = player.x + Math.cos(player.angle) * 110 - VIEW_W / 2;
  const targetY = player.y + Math.sin(player.angle) * 110 - VIEW_H / 2;
  if (!state.camera) {
    state.camera = { x: targetX, y: targetY };
    return;
  }
  const k = Math.min(1, dt * 5.2);
  state.camera.x += (targetX - state.camera.x) * k;
  state.camera.y += (targetY - state.camera.y) * k;
  // Off-track rumble: a decaying jitter layered on the smoothed camera.
  if (state.shake > 0.05) {
    state.camera.x += (Math.random() - 0.5) * state.shake * 2;
    state.camera.y += (Math.random() - 0.5) * state.shake * 2;
    state.shake *= Math.pow(0.001, dt);
  } else {
    state.shake = 0;
  }
}

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
    event.preventDefault();
  }
  audio.unlock();
  if (key === 'e' || key === 'enter') {
    if (state.phase === 'finished') {
      state = freshState();
      for (const pad of ITEM_PADS) pad.taken = 0;
    } else {
      tryUseItem(state.karts[0]);
    }
  }
  if (key === 'r') {
    const player = state.karts[0];
    const p = pointAt(player.sample, 0);
    player.x = p.x;
    player.y = p.y;
    player.angle = p.angle;
    player.vx = 0;
    player.vy = 0;
    player.spin = 0;
    say('↩ Back on track');
  }
  if (key === 'm') say(audio.toggleMute() ? '🔇 Muted' : '🔊 Sound on');
  if (key === 'p') state.paused = !state.paused;
  keys.add(key);
});
window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
canvas.addEventListener('pointerdown', () => {
  audio.unlock();
  tryUseItem(state.karts[0]);
});

// --- Screenshot staging (?shot=1..4): real game state, posed mid-action. ---
function placeKart(kart, sample, lateral, speed = 360) {
  const p = pointAt(sample, lateral);
  kart.x = p.x;
  kart.y = p.y;
  kart.angle = p.angle;
  kart.vx = Math.cos(p.angle) * speed;
  kart.vy = Math.sin(p.angle) * speed;
  kart.speed = speed;
  kart.sample = ((sample % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT;
  kart.progress = sample;
}

function stageShot(n) {
  state.phase = 'racing';
  state.countdown = 0;
  const [player, ...rivals] = state.karts;
  if (n === 1) {
    // Cover: the full grid on the start straight, countdown banner up.
    state.phase = 'countdown';
    state.countdown = 2.2;
    state.raceTime = 0;
    state.camera = { x: player.x - VIEW_W / 2 + 190, y: player.y - VIEW_H / 2 - 130 };
  } else if (n === 2) {
    // Mid-race drift boost through the lantern bend, item in hand.
    state.raceTime = 74.36;
    placeKart(player, 128, -18, 452);
    player.lap = 2;
    player.progress += SAMPLE_COUNT;
    player.drift = 1;
    player.driftCharge = 1.1;
    player.boost = 0.7;
    player.item = 'rocket';
    rivals.forEach((kart, i) => {
      placeKart(kart, 138 + i * 13, [-46, 30, -8, 52, -58, 14, 44][i], 390);
      kart.lap = 2;
      kart.progress += SAMPLE_COUNT + 10 - i * 4;
    });
    player.progress = rivals[2].progress - 6;
    say('🔥 Drift boost! Rocket ready — press E');
    for (let i = 0; i < 26; i += 1) emitSmoke(player, 1);
    state.camera = null;
    updateCamera(1);
  } else if (n === 3) {
    // Comeback chaos: rocket away, a rival spinning on a chili slick,
    // shield up, bamboo shortcut sign in frame.
    state.raceTime = 128.9;
    placeKart(player, 252, 24, 418);
    player.lap = 3;
    player.progress += SAMPLE_COUNT * 2;
    player.shield = 9;
    player.item = 'star';
    rivals.forEach((kart, i) => {
      placeKart(kart, 262 + i * 11, [40, -34, 6, -56, 56, -14, 24][i], 380);
      kart.lap = 3;
      kart.progress += SAMPLE_COUNT * 2 + 14 - i * 5;
    });
    player.progress = rivals[2].progress - 3;
    rivals[1].spin = 0.9;
    rivals[1].angle += 2.2;
    state.world.rockets.push({
      x: player.x + Math.cos(player.angle) * 120,
      y: player.y + Math.sin(player.angle) * 120 - 30,
      angle: player.angle, speed: 620, owner: player, target: rivals[0], life: 4,
    });
    state.world.slicks.push({
      x: rivals[1].x - 46, y: rivals[1].y + 26, owner: player, age: 2, life: 20,
    });
    burst(state.world, rivals[1].x, rivals[1].y, '#ff8a3d', 30);
    say('💥 Rocket spins MOMO! Final lap');
    state.camera = null;
    updateCamera(1);
  } else if (n === 4) {
    // Finish: player crosses first, podium and full standings up.
    state.phase = 'finished';
    state.raceTime = 186.42;
    placeKart(player, START_INDEX + 4, 0, 430);
    player.lap = TOTAL_LAPS + 1;
    player.finished = true;
    player.finishTime = 186.42;
    player.progress = START_INDEX + SAMPLE_COUNT * TOTAL_LAPS + 4;
    player.boost = 0.8;
    rivals.forEach((kart, i) => {
      placeKart(kart, START_INDEX - 16 - i * 12, [-44, 40, -16, 58, -60, 12, -30][i], 370);
      kart.lap = 3;
      kart.progress = player.progress - 30 - i * 18;
      if (i < 2) {
        kart.finished = true;
        kart.finishTime = 189.1 + i * 2.7;
      }
    });
    state.camera = null;
    updateCamera(1);
  }
  renderRace(ctx, state);
}

const shot = Number(new URLSearchParams(location.search).get('shot') || 0);
if (shot >= 1 && shot <= 4) {
  stageShot(shot);
  // Keep animating gently so screenshots catch flames, pads and lanterns lit.
  let last = performance.now();
  const tick = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    state.time += dt;
    renderRace(ctx, state);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    if (!state.paused) stepRace(dt);
    renderRace(ctx, state);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

void standings;
