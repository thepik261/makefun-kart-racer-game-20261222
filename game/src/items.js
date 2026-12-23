// items.js — five pickup items with comeback-weighted odds: the further back
// you run, the stronger the roll. Rocket, chili slick, lantern shield,
// triple boost and the comet star.

export const ITEMS = {
  rocket: { label: 'ROCKET', icon: '🚀', blurb: 'homes on the kart ahead' },
  slick: { label: 'CHILI SLICK', icon: '🌶', blurb: 'dropped behind you' },
  shield: { label: 'LANTERN SHIELD', icon: '🏮', blurb: 'blocks one hit' },
  boost: { label: 'TRIPLE BOOST', icon: '🔥', blurb: 'three stored boosts' },
  star: { label: 'COMET STAR', icon: '⭐', blurb: 'fast and untouchable' },
};

export function rollItem(place, fieldSize = 8, rand = Math.random) {
  const back = (place - 1) / Math.max(1, fieldSize - 1); // 0 leader, 1 last
  const weights = [
    ['slick', 30 - back * 14],
    ['shield', 26 - back * 6],
    ['boost', 22 + back * 10],
    ['rocket', 14 + back * 26],
    ['star', 2 + back * 16],
  ];
  let total = 0;
  for (const [, w] of weights) total += w;
  let pick = rand() * total;
  for (const [name, w] of weights) {
    pick -= w;
    if (pick <= 0) return name;
  }
  return 'boost';
}

export function makeWorldItems() {
  return { rockets: [], slicks: [], bursts: [] };
}

export function fireRocket(world, owner, target) {
  world.rockets.push({
    x: owner.x + Math.cos(owner.angle) * 34,
    y: owner.y + Math.sin(owner.angle) * 34,
    angle: owner.angle,
    speed: 620,
    owner,
    target,
    life: 5,
  });
}

export function dropSlick(world, owner) {
  world.slicks.push({
    x: owner.x - Math.cos(owner.angle) * 40,
    y: owner.y - Math.sin(owner.angle) * 40,
    owner,
    age: 0,
    life: 26,
  });
}

export function burst(world, x, y, color, count = 22) {
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
    const v = 60 + Math.random() * 190;
    world.bursts.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: 0.55 + Math.random() * 0.4, color,
    });
  }
}

// One hit spins a kart exactly once — unless a shield or star eats it.
// After a spin the kart keeps a short hit-grace through its recovery, so a
// rocket and a slick (or a star kart's repeated bumps) cannot chain-spin
// the same kart before its driver has control again.
export const HIT_GRACE_SECONDS = 2.2;

export function applyHit(world, kart, source) {
  if (kart.finished || kart.spin > 0 || kart.hitGrace > 0) return 'immune';
  if (kart.star > 0) return 'star';
  if (kart.shield > 0) {
    kart.shield = 0;
    kart.hitGrace = Math.max(kart.hitGrace, 0.8);
    burst(world, kart.x, kart.y, '#ffd75e', 26);
    return 'shielded';
  }
  kart.spin = 1.15;
  kart.hitGrace = HIT_GRACE_SECONDS;
  kart.boost = 0;
  kart.drift = 0;
  kart.driftCharge = 0;
  kart.driftTier = 0;
  burst(world, kart.x, kart.y, source === 'rocket' ? '#ff8a3d' : '#e63b2e', 30);
  return 'spun';
}

export function updateWorldItems(world, karts, dt, onHit) {
  for (const rocket of world.rockets) {
    rocket.life -= dt;
    if (rocket.target && !rocket.target.finished) {
      const want = Math.atan2(rocket.target.y - rocket.y, rocket.target.x - rocket.x);
      let diff = want - rocket.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      rocket.angle += Math.max(-3.4 * dt, Math.min(3.4 * dt, diff));
    }
    rocket.x += Math.cos(rocket.angle) * rocket.speed * dt;
    rocket.y += Math.sin(rocket.angle) * rocket.speed * dt;
    for (const kart of karts) {
      if (kart === rocket.owner || rocket.life <= 0) continue;
      // A rocket sails past a comet-star or still-recovering kart instead of
      // being wasted on a target it cannot affect; it may still find the
      // next kart up the road.
      if (kart.star > 0 || kart.hitGrace > 0 || kart.finished) continue;
      if (Math.hypot(kart.x - rocket.x, kart.y - rocket.y) < 34) {
        onHit(kart, 'rocket', rocket.owner);
        rocket.life = 0;
      }
    }
  }
  world.rockets = world.rockets.filter((r) => r.life > 0);

  for (const slick of world.slicks) {
    slick.age += dt;
    slick.life -= dt;
    if (slick.age < 0.8) continue;
    for (const kart of karts) {
      // The dropper is safe only while the slick is fresh; once it has sat
      // for a few seconds it is a hazard to everyone, owner included, so
      // lapping back into your own chili is a real (and funny) risk.
      if (kart === slick.owner && slick.age < 3) continue;
      if (slick.life <= 0) continue;
      if (Math.hypot(kart.x - slick.x, kart.y - slick.y) < 30) {
        onHit(kart, 'slick', slick.owner);
        slick.life = 0;
      }
    }
  }
  world.slicks = world.slicks.filter((s) => s.life > 0);

  for (const p of world.bursts) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.pow(0.05, dt);
    p.vy *= Math.pow(0.05, dt);
  }
  world.bursts = world.bursts.filter((p) => p.life > 0);
}

// Using an item: returns a short event line for the HUD ticker.
export function useItem(world, kart, karts) {
  if (!kart.item) return null;
  const item = kart.item;
  if (item === 'boost') {
    kart.boost = Math.max(kart.boost, 0.9);
    kart.boostsLeft = (kart.boostsLeft || 3) - 1;
    if (kart.boostsLeft <= 0) kart.item = null;
    return `${kart.name} fires a boost`;
  }
  kart.item = null;
  if (item === 'rocket') {
    const ahead = karts
      .filter((k) => k !== kart && !k.finished && k.progress > kart.progress)
      .sort((a, b) => a.progress - b.progress)[0] || null;
    fireRocket(world, kart, ahead);
    return ahead ? `${kart.name} rockets ${ahead.name}` : `${kart.name} fires a rocket`;
  }
  if (item === 'slick') {
    dropSlick(world, kart);
    return `${kart.name} drops a chili slick`;
  }
  if (item === 'shield') {
    kart.shield = 14;
    return `${kart.name} lights a lantern shield`;
  }
  if (item === 'star') {
    kart.star = 6;
    kart.boost = Math.max(kart.boost, 1.2);
    return `${kart.name} goes comet-star fast`;
  }
  return null;
}
