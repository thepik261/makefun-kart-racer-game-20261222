// render.js — all drawing: the lantern village, ribbon track with kerbs,
// karts with drivers and boost flames, items, HUD, minimap and podium.

import {
  BOOST_STRIPS, DECOR, ITEM_PADS, SAMPLES, SAMPLE_COUNT, SHORTCUT,
  START_INDEX, TRACK_WIDTH, TOTAL_LAPS, pointAt, shortcutPoint,
} from './track.js';
import { ITEMS } from './items.js';
import { ordinal, standings } from './karts.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawGround(ctx, cam) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#8fce62');
  grad.addColorStop(1, '#69ad4b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Mown stripes in world space.
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  ctx.fillStyle = 'rgba(255,255,255,0.055)';
  const stripe = 150;
  const x0 = Math.floor((cam.x - VIEW_W) / stripe) * stripe;
  for (let x = x0; x < cam.x + VIEW_W * 1.6; x += stripe * 2) {
    ctx.fillRect(x, cam.y - VIEW_H, stripe, VIEW_H * 3);
  }
  ctx.restore();
}

function ribbonPath(ctx, width, offset = 0) {
  ctx.beginPath();
  for (let i = 0; i <= SAMPLE_COUNT; i += 2) {
    const p = pointAt(i % SAMPLE_COUNT, offset);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
  ctx.lineWidth = width;
}

function drawShortcut(ctx) {
  ctx.beginPath();
  for (let i = 0; i <= 32; i += 1) {
    const p = shortcutPoint(i / 32);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.strokeStyle = '#c9a35f';
  ctx.lineWidth = SHORTCUT.width;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.strokeStyle = 'rgba(120,82,30,0.5)';
  ctx.lineWidth = 4;
  ctx.setLineDash([16, 20]);
  ctx.stroke();
  ctx.setLineDash([]);
  const mid = shortcutPoint(0.5);
  ctx.save();
  ctx.translate(mid.x, mid.y - 58);
  ctx.fillStyle = '#5d3d12';
  roundRect(ctx, -86, -20, 172, 38, 10);
  ctx.fill();
  ctx.fillStyle = '#ffe9b0';
  ctx.font = '900 19px Trebuchet MS, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('🎋 BAMBOO CUT', 0, 0);
  ctx.restore();
}

function drawTrack(ctx, time) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Kerbs: alternating red/white dashes under the asphalt edge.
  ribbonPath(ctx, TRACK_WIDTH + 30);
  ctx.strokeStyle = '#f4f1e6';
  ctx.stroke();
  ribbonPath(ctx, TRACK_WIDTH + 30);
  ctx.strokeStyle = '#d63a2c';
  ctx.setLineDash([46, 46]);
  ctx.lineDashOffset = 23;
  ctx.stroke();
  ctx.setLineDash([]);
  ribbonPath(ctx, TRACK_WIDTH);
  ctx.strokeStyle = '#454b57';
  ctx.stroke();
  ribbonPath(ctx, TRACK_WIDTH - 26);
  ctx.strokeStyle = '#515866';
  ctx.stroke();
  // Centre dashes.
  ribbonPath(ctx, 5);
  ctx.strokeStyle = 'rgba(255,240,190,0.75)';
  ctx.setLineDash([34, 40]);
  ctx.stroke();
  ctx.setLineDash([]);
  drawShortcut(ctx);
  // Start/finish checker band.
  const a = pointAt(START_INDEX, -TRACK_WIDTH / 2);
  const b = pointAt(START_INDEX, TRACK_WIDTH / 2);
  const cells = 10;
  for (let row = 0; row < 2; row += 1) {
    for (let i = 0; i < cells; i += 1) {
      const t0 = i / cells;
      const t1 = (i + 1) / cells;
      const back = pointAt(START_INDEX - row * 3, 0);
      const fwd = pointAt(START_INDEX - row * 3 - 3, 0);
      const lerp = (p, q, t) => p + (q - p) * t;
      const x1 = lerp(a.x, b.x, t0) + (back.x - pointAt(START_INDEX, 0).x);
      const y1 = lerp(a.y, b.y, t0) + (back.y - pointAt(START_INDEX, 0).y);
      const x2 = lerp(a.x, b.x, t1) + (back.x - pointAt(START_INDEX, 0).x);
      const y2 = lerp(a.y, b.y, t1) + (back.y - pointAt(START_INDEX, 0).y);
      const dx = fwd.x - back.x;
      const dy = fwd.y - back.y;
      ctx.fillStyle = (i + row) % 2 ? '#14161c' : '#ffffff';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.lineTo(x2 + dx, y2 + dy);
      ctx.lineTo(x1 + dx, y1 + dy);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Boost strips: pulsing chevrons.
  for (const strip of BOOST_STRIPS) {
    ctx.save();
    ctx.translate(strip.x, strip.y);
    ctx.rotate(strip.angle);
    const pulse = 0.65 + Math.sin(time * 7) * 0.3;
    ctx.fillStyle = `rgba(64,200,255,${pulse})`;
    for (const off of [-44, 0, 44]) {
      ctx.beginPath();
      ctx.moveTo(off - 16, -52);
      ctx.lineTo(off + 22, 0);
      ctx.lineTo(off - 16, 52);
      ctx.lineTo(off - 2, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  // Item pads: floating rainbow boxes.
  for (const pad of ITEM_PADS) {
    if (pad.taken > 0) continue;
    const bob = Math.sin(time * 4 + pad.x * 0.02) * 5;
    ctx.save();
    ctx.translate(pad.x, pad.y + bob);
    ctx.rotate(Math.sin(time * 2.4 + pad.y) * 0.16);
    const hue = (time * 160 + pad.x) % 360;
    ctx.shadowColor = `hsl(${hue} 95% 65%)`;
    ctx.shadowBlur = 22;
    ctx.fillStyle = `hsl(${hue} 85% 58%)`;
    roundRect(ctx, -21, -21, 42, 42, 9);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = '900 27px Trebuchet MS, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 1);
    ctx.restore();
  }
}

function drawDecor(ctx) {
  for (const house of DECOR.houses) {
    ctx.save();
    ctx.translate(house.x, house.y);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    roundRect(ctx, -house.w / 2 + 6, -house.w / 3 + 8, house.w, house.w * 0.66, 6);
    ctx.fill();
    ctx.fillStyle = '#f3e2c2';
    roundRect(ctx, -house.w / 2, -house.w / 3, house.w, house.w * 0.66, 6);
    ctx.fill();
    ctx.fillStyle = `hsl(${house.roof} 62% 42%)`;
    ctx.beginPath();
    ctx.moveTo(-house.w / 2 - 8, -house.w / 3 + 4);
    ctx.lineTo(0, -house.w / 3 - house.w * 0.42);
    ctx.lineTo(house.w / 2 + 8, -house.w / 3 + 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.fillRect(-house.w / 4, -6, 16, 18);
    ctx.fillRect(house.w / 6, -6, 16, 18);
    ctx.restore();
  }
  for (const tree of DECOR.trees) {
    ctx.save();
    ctx.translate(tree.x, tree.y);
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath();
    ctx.ellipse(7, 10, tree.r, tree.r * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    const greens = ['#2f7d3a', '#37934a', '#43a85a'];
    ctx.fillStyle = greens[Math.floor(tree.tone * 3) % 3];
    for (const [ox, oy, r] of [[0, 0, 1], [-0.55, 0.3, 0.66], [0.55, 0.28, 0.7], [0, -0.5, 0.62]]) {
      ctx.beginPath();
      ctx.arc(ox * tree.r, oy * tree.r, r * tree.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.arc(-tree.r * 0.3, -tree.r * 0.42, tree.r * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  for (const stalk of DECOR.bamboo) {
    ctx.save();
    ctx.translate(stalk.x, stalk.y);
    ctx.strokeStyle = '#3f9e4d';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 14);
    ctx.lineTo(4, -stalk.h);
    ctx.stroke();
    ctx.strokeStyle = '#2c7a38';
    ctx.lineWidth = 3;
    for (let y = -8; y > -stalk.h; y -= 18) {
      ctx.beginPath();
      ctx.moveTo(1 + (14 - y) * 0.04, y);
      ctx.lineTo(16, y - 9);
      ctx.stroke();
    }
    ctx.restore();
  }
  for (const lantern of DECOR.lanterns) {
    ctx.save();
    ctx.translate(lantern.x, lantern.y);
    ctx.strokeStyle = '#5d4326';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, 16);
    ctx.lineTo(0, -20);
    ctx.stroke();
    ctx.shadowColor = `hsl(${lantern.hue} 95% 62%)`;
    ctx.shadowBlur = 18;
    ctx.fillStyle = `hsl(${lantern.hue} 88% 60%)`;
    ctx.beginPath();
    ctx.ellipse(0, -30, 13, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.ellipse(-4, -35, 4.5, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

export function drawKart(ctx, kart, time, label = true) {
  ctx.save();
  ctx.translate(kart.x, kart.y);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(4, 9, 30, 19, kart.angle, 0, Math.PI * 2);
  ctx.fill();
  if (kart.shield > 0) {
    ctx.strokeStyle = 'rgba(255,183,64,0.9)';
    ctx.lineWidth = 4;
    ctx.shadowColor = '#ffb740';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(0, 0, 42 + Math.sin(time * 6) * 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
  if (kart.star > 0) {
    ctx.fillStyle = `hsla(${(time * 420) % 360} 95% 65% / 0.35)`;
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.rotate(kart.angle);
  // Boost flames.
  if (kart.boost > 0 || kart.star > 0) {
    const flick = 26 + Math.sin(time * 46 + kart.index) * 9;
    for (const oy of [-11, 11]) {
      const grad = ctx.createLinearGradient(-24, oy, -24 - flick - 22, oy);
      grad.addColorStop(0, '#fff3b0');
      grad.addColorStop(0.45, '#ff9f2e');
      grad.addColorStop(1, 'rgba(230,59,46,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-22, oy - 7);
      ctx.lineTo(-24 - flick - 24, oy);
      ctx.lineTo(-22, oy + 7);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Wheels.
  ctx.fillStyle = '#171a21';
  for (const [wx, wy] of [[16, -19], [16, 19], [-17, -20], [-17, 20]]) {
    roundRect(ctx, wx - 9, wy - 6, 18, 12, 5);
    ctx.fill();
    ctx.fillStyle = '#c8cfdb';
    ctx.beginPath();
    ctx.arc(wx, wy, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#171a21';
  }
  // Body: nose, cockpit tub, rear wing.
  ctx.fillStyle = kart.colors.body;
  ctx.beginPath();
  ctx.moveTo(34, 0);
  ctx.quadraticCurveTo(30, -17, 8, -18);
  ctx.lineTo(-20, -16);
  ctx.quadraticCurveTo(-30, 0, -20, 16);
  ctx.lineTo(8, 18);
  ctx.quadraticCurveTo(30, 17, 34, 0);
  ctx.fill();
  ctx.fillStyle = kart.colors.trim;
  ctx.beginPath();
  ctx.moveTo(34, 0);
  ctx.quadraticCurveTo(24, -8, 10, -8);
  ctx.lineTo(10, 8);
  ctx.quadraticCurveTo(24, 8, 34, 0);
  ctx.fill();
  roundRect(ctx, -34, -24, 10, 48, 4);
  ctx.fillStyle = kart.colors.trim;
  ctx.fill();
  ctx.fillStyle = '#232733';
  ctx.beginPath();
  ctx.ellipse(-4, 0, 15, 12.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Driver: shoulders, helmet with visor stripe.
  ctx.fillStyle = kart.colors.body;
  ctx.beginPath();
  ctx.ellipse(-7, 0, 10, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = kart.colors.helmet;
  ctx.beginPath();
  ctx.arc(-2, 0, 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = kart.colors.body;
  ctx.fillRect(-12, -3.2, 20, 6.4);
  ctx.fillStyle = '#1b2436';
  ctx.beginPath();
  ctx.ellipse(4.5, 0, 5.5, 7.5, 0, -Math.PI / 2, Math.PI / 2);
  ctx.fill();
  ctx.restore();

  if (label) {
    ctx.save();
    ctx.translate(kart.x, kart.y - 46);
    ctx.font = '900 15px Trebuchet MS, sans-serif';
    const w = ctx.measureText(kart.name).width + 18;
    ctx.fillStyle = kart.isPlayer ? 'rgba(230,59,46,0.92)' : 'rgba(16,22,38,0.72)';
    roundRect(ctx, -w / 2, -13, w, 24, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(kart.name, 0, 0);
    if (kart.isPlayer) {
      ctx.fillStyle = '#ffd75e';
      ctx.beginPath();
      ctx.moveTo(-8, 14);
      ctx.lineTo(8, 14);
      ctx.lineTo(0, 24);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawWorldItems(ctx, world, time) {
  for (const slick of world.slicks) {
    ctx.save();
    ctx.translate(slick.x, slick.y);
    ctx.fillStyle = 'rgba(190,30,20,0.82)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 27, 19, slick.x % 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff6b4a';
    ctx.beginPath();
    ctx.ellipse(-6, -4, 13, 8, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '22px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🌶', 0, 1);
    ctx.restore();
  }
  for (const rocket of world.rockets) {
    ctx.save();
    ctx.translate(rocket.x, rocket.y);
    ctx.rotate(rocket.angle);
    ctx.shadowColor = '#ff8a3d';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#f4f6fb';
    ctx.beginPath();
    ctx.moveTo(24, 0);
    ctx.quadraticCurveTo(8, -10, -16, -8);
    ctx.lineTo(-16, 8);
    ctx.quadraticCurveTo(8, 10, 24, 0);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#e63b2e';
    ctx.beginPath();
    ctx.moveTo(24, 0);
    ctx.quadraticCurveTo(14, -7, 8, -6);
    ctx.lineTo(8, 6);
    ctx.quadraticCurveTo(14, 7, 24, 0);
    ctx.fill();
    ctx.fillStyle = '#ffb740';
    ctx.beginPath();
    ctx.moveTo(-16, -6);
    ctx.lineTo(-34 - Math.sin(time * 40) * 6, 0);
    ctx.lineTo(-16, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  for (const p of world.bursts) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 1.8));
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function panel(ctx, x, y, w, h, alpha = 0.78) {
  ctx.fillStyle = `rgba(13,19,36,${alpha})`;
  roundRect(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,215,94,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

function drawMinimap(ctx, state) {
  const box = { x: VIEW_W - 252, y: VIEW_H - 212, w: 228, h: 188 };
  panel(ctx, box.x, box.y, box.w, box.h, 0.72);
  const scale = 0.072;
  const cx = box.x + box.w / 2 - 120 * scale;
  const cy = box.y + box.h / 2 - 90 * scale;
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i <= SAMPLE_COUNT; i += 4) {
    const s = SAMPLES[i % SAMPLE_COUNT];
    const x = cx + s.x * scale;
    const y = cy + s.y * scale;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.strokeStyle = '#e8ecf6';
  ctx.lineWidth = 9;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#454b57';
  ctx.lineWidth = 5;
  ctx.stroke();
  // The bamboo shortcut and the start/finish line, so the minimap teaches
  // the cut instead of hiding it.
  ctx.beginPath();
  for (let i = 0; i <= 16; i += 1) {
    const p = shortcutPoint(i / 16);
    const x = cx + p.x * scale;
    const y = cy + p.y * scale;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = '#c9a35f';
  ctx.lineWidth = 3.5;
  ctx.setLineDash([4, 3]);
  ctx.stroke();
  ctx.setLineDash([]);
  const start = SAMPLES[START_INDEX];
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#14161c';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx + start.x * scale, cy + start.y * scale, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  for (const kart of state.karts) {
    ctx.fillStyle = kart.colors.body;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = kart.isPlayer ? 3 : 1.6;
    ctx.beginPath();
    ctx.arc(cx + kart.x * scale, cy + kart.y * scale, kart.isPlayer ? 7 : 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawHud(ctx, state) {
  const player = state.karts[0];
  const place = standings(state.karts).indexOf(player) + 1;
  // Title + lap/place/time block, top-left.
  panel(ctx, 18, 16, 356, 112);
  ctx.fillStyle = '#ffd75e';
  ctx.font = '900 30px Trebuchet MS, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('🏮 LANTERN GP', 38, 54);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 25px Trebuchet MS, sans-serif';
  ctx.fillText(`LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 38, 92);
  ctx.fillStyle = '#9fd8ff';
  ctx.fillText(ordinal(place).toUpperCase(), 196, 92);
  ctx.fillStyle = '#d9e4ff';
  ctx.font = '700 21px Trebuchet MS, sans-serif';
  ctx.fillText(formatTime(state.raceTime), 272, 92);

  // Item slot, top-right.
  panel(ctx, VIEW_W - 286, 16, 268, 112);
  ctx.fillStyle = '#d9e4ff';
  ctx.font = '800 16px Trebuchet MS, sans-serif';
  ctx.fillText('ITEM  [E]', VIEW_W - 264, 46);
  if (player.itemRoll > 0) {
    const names = Object.keys(ITEMS);
    const shown = ITEMS[names[Math.floor(state.time * 14) % names.length]];
    ctx.font = '44px sans-serif';
    ctx.fillText(shown.icon, VIEW_W - 264, 104);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 21px Trebuchet MS, sans-serif';
    ctx.fillText('ROLLING…', VIEW_W - 196, 96);
  } else if (player.item) {
    const item = ITEMS[player.item];
    ctx.font = '44px sans-serif';
    ctx.fillText(item.icon, VIEW_W - 264, 104);
    ctx.fillStyle = '#ffd75e';
    ctx.font = '900 20px Trebuchet MS, sans-serif';
    const suffix = player.item === 'boost' ? ` ×${player.boostsLeft || 3}` : '';
    ctx.fillText(item.label + suffix, VIEW_W - 196, 84);
    ctx.fillStyle = '#d9e4ff';
    ctx.font = '600 15px Trebuchet MS, sans-serif';
    ctx.fillText(item.blurb, VIEW_W - 196, 106);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.font = '900 34px Trebuchet MS, sans-serif';
    ctx.fillText('?  grab a box', VIEW_W - 264, 96);
  }

  // Drift charge meter under the player block, with both boost tiers
  // ticked and labelled: blue charging, orange mini ready, magenta super.
  if (player.drift > 0 || player.boost > 0) {
    panel(ctx, 18, 140, 356, 44, 0.66);
    const tier = player.driftTier || 0;
    ctx.fillStyle = tier >= 2 ? '#ff7ae0' : tier === 1 ? '#ffb740' : '#d9e4ff';
    ctx.font = '800 15px Trebuchet MS, sans-serif';
    ctx.fillText(
      player.boost > 0 ? 'BOOST!' : tier >= 2 ? 'SUPER!' : tier === 1 ? 'MINI!' : 'DRIFT',
      38, 168);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    roundRect(ctx, 112, 152, 238, 16, 8);
    ctx.fill();
    const fill = player.boost > 0 ? 1 : Math.min(1, player.driftCharge / 1.15);
    ctx.fillStyle = tier >= 2 ? '#ff7ae0' : tier === 1 ? '#ffb740' : '#4cc9ff';
    roundRect(ctx, 112, 152, Math.max(10, 238 * fill), 16, 8);
    ctx.fill();
    // Tier ticks at the mini (0.55s) and super (1.15s) charge thresholds.
    ctx.fillStyle = 'rgba(13,19,36,0.85)';
    for (const at of [0.55 / 1.15, 1]) {
      ctx.fillRect(112 + 238 * at - 1.5, 150, 3, 20);
    }
  }

  // Standings tower, left edge.
  const order = standings(state.karts);
  panel(ctx, 18, VIEW_H - 262, 196, 238, 0.66);
  ctx.font = '800 15px Trebuchet MS, sans-serif';
  order.forEach((kart, i) => {
    const y = VIEW_H - 226 + i * 26;
    ctx.fillStyle = kart.colors.body;
    ctx.beginPath();
    ctx.arc(42, y - 5, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = kart.isPlayer ? '#ffd75e' : '#eef2ff';
    ctx.fillText(`${i + 1}. ${kart.name}${kart.finished ? ' 🏁' : ''}`, 58, y);
  });

  // Speedometer, bottom centre-right.
  const kmh = Math.round(player.speed * 0.32);
  panel(ctx, VIEW_W - 470, VIEW_H - 96, 196, 72, 0.66);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 38px Trebuchet MS, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(kmh), VIEW_W - 356, VIEW_H - 44);
  ctx.fillStyle = '#9fd8ff';
  ctx.font = '800 16px Trebuchet MS, sans-serif';
  ctx.fillText('km/h', VIEW_W - 296, VIEW_H - 44);
  ctx.textAlign = 'left';

  drawMinimap(ctx, state);

  if (state.ticker && state.time - state.ticker.at < 3.2) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, (3.2 - (state.time - state.ticker.at)) * 1.6);
    ctx.font = '900 24px Trebuchet MS, sans-serif';
    const w = ctx.measureText(state.ticker.text).width + 44;
    panel(ctx, (VIEW_W - w) / 2, 24, w, 48, 0.8);
    ctx.fillStyle = '#ffe9b0';
    ctx.textAlign = 'center';
    ctx.fillText(state.ticker.text, VIEW_W / 2, 57);
    ctx.restore();
  }
}

function drawCountdown(ctx, state) {
  if (state.phase !== 'countdown') return;
  const n = Math.ceil(state.countdown);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(13,19,36,0.55)';
  ctx.fillRect(0, VIEW_H / 2 - 150, VIEW_W, 300);
  ctx.fillStyle = '#ffd75e';
  ctx.font = '900 54px Trebuchet MS, sans-serif';
  ctx.fillText('🏮 LANTERN GP 🏮', VIEW_W / 2, VIEW_H / 2 - 78);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 26px Trebuchet MS, sans-serif';
  ctx.fillText('8 karts · 3 laps · 5 items · one bamboo shortcut', VIEW_W / 2, VIEW_H / 2 - 36);
  ctx.font = '900 120px Trebuchet MS, sans-serif';
  ctx.fillStyle = n > 0 ? '#ff5a3d' : '#53e08a';
  ctx.fillText(n > 0 ? String(n) : 'GO!', VIEW_W / 2, VIEW_H / 2 + 92);
  ctx.restore();
}

function drawFinish(ctx, state) {
  if (state.phase !== 'finished') return;
  const order = standings(state.karts);
  const playerPlace = order.indexOf(state.karts[0]) + 1;
  ctx.save();
  ctx.fillStyle = 'rgba(10,14,28,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 330, 86, 660, 548, 0.92);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd75e';
  ctx.font = '900 52px Trebuchet MS, sans-serif';
  ctx.fillText(playerPlace === 1 ? '🏆 YOU WIN!' : `🏁 ${ordinal(playerPlace).toUpperCase()} PLACE`,
    VIEW_W / 2, 162);
  ctx.fillStyle = '#d9e4ff';
  ctx.font = '700 22px Trebuchet MS, sans-serif';
  ctx.fillText(`Lantern GP · 3 laps · your time ${formatTime(state.karts[0].finishTime || state.raceTime)}`,
    VIEW_W / 2, 198);
  // Podium blocks for the top three.
  const podium = [[1, 0], [0, -34], [2, 18]];
  podium.forEach(([rank, lift], slot) => {
    const kart = order[rank];
    if (!kart) return;
    const x = VIEW_W / 2 + (slot - 1) * 190;
    const top = 356 + lift;
    ctx.fillStyle = ['#ffd75e', '#c0c8d8', '#e09a5a'][rank];
    roundRect(ctx, x - 78, top, 156, 150 - lift, 10);
    ctx.fill();
    ctx.fillStyle = '#232733';
    ctx.font = '900 34px Trebuchet MS, sans-serif';
    ctx.fillText(String(rank + 1), x, top + 52);
    const ghost = { ...kart, x, y: top - 44, angle: -Math.PI / 2 };
    drawKart(ctx, ghost, state.time, false);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 22px Trebuchet MS, sans-serif';
    ctx.fillText(kart.name, x, top - 92);
  });
  ctx.font = '800 20px Trebuchet MS, sans-serif';
  order.slice(3).forEach((kart, i) => {
    ctx.fillStyle = kart.isPlayer ? '#ffd75e' : '#eef2ff';
    ctx.fillText(`${i + 4}. ${kart.name}`, VIEW_W / 2 - 240 + (i % 3) * 240, 540 + Math.floor(i / 3) * 34);
  });
  ctx.fillStyle = '#9fd8ff';
  ctx.font = '700 20px Trebuchet MS, sans-serif';
  ctx.fillText('Press Enter to race again', VIEW_W / 2, 606);
  ctx.restore();
}

export function renderRace(ctx, state) {
  const player = state.karts[0];
  const lookX = player.x + Math.cos(player.angle) * 90;
  const lookY = player.y + Math.sin(player.angle) * 90;
  const cam = state.camera || { x: lookX - VIEW_W / 2, y: lookY - VIEW_H / 2 };
  drawGround(ctx, cam);
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  drawTrack(ctx, state.time);
  drawDecor(ctx);
  drawWorldItems(ctx, state.world, state.time);
  // Drift smoke under karts.
  for (const puff of state.smoke) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, puff.life * 0.55);
    ctx.fillStyle = puff.blue ? '#7fd4ff' : '#f2f2f2';
    ctx.beginPath();
    ctx.arc(puff.x, puff.y, puff.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const sorted = [...state.karts].sort((a, b) => a.y - b.y);
  for (const kart of sorted) drawKart(ctx, kart, state.time);
  ctx.restore();
  // Vignette.
  const vig = ctx.createRadialGradient(
    VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(8,10,24,0.34)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawHud(ctx, state);
  drawCountdown(ctx, state);
  drawFinish(ctx, state);
  if (state.paused) {
    ctx.save();
    ctx.fillStyle = 'rgba(10,14,28,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 64px Trebuchet MS, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2);
    ctx.restore();
  }
}
