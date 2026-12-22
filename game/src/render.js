// Rendering: sunset sky, parallax mountains, the pseudo-3D road, roadside
// scenery, item boxes, oil slicks and every kart drawn in canvas paths.

import {
  VIEW_W, VIEW_H, ROAD_WIDTH, CAMERA_HEIGHT, CAMERA_DEPTH, PLAYER_Z,
  DRAW_DISTANCE, FOG_DENSITY, SEGMENT_LENGTH,
} from './config.js';
import { findSegment } from './track.js';
import { zOf } from './karts.js';

function project(p, cameraX, cameraY, cameraZ) {
  p.camera.x = (p.world.x || 0) - cameraX;
  p.camera.y = (p.world.y || 0) - cameraY;
  p.camera.z = (p.world.z || 0) - cameraZ;
  p.screen.scale = CAMERA_DEPTH / Math.max(1, p.camera.z);
  p.screen.x = Math.round(VIEW_W / 2 + p.screen.scale * p.camera.x * VIEW_W / 2);
  p.screen.y = Math.round(VIEW_H / 2 - p.screen.scale * p.camera.y * VIEW_H / 2);
  p.screen.w = Math.round(p.screen.scale * ROAD_WIDTH * VIEW_W / 2);
}

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function renderRace(ctx, race, nowSeconds) {
  const { track, player } = race;
  const len = track.trackLength;
  const cameraZRaw = player.progress - PLAYER_Z;
  const cameraZ = ((cameraZRaw % len) + len) % len;
  const baseSegment = findSegment(track, cameraZ);
  const basePercent = (cameraZ % SEGMENT_LENGTH) / SEGMENT_LENGTH;
  const playerSegment = findSegment(track, zOf(race, player));
  const playerPercent = (zOf(race, player) % SEGMENT_LENGTH) / SEGMENT_LENGTH;
  const playerY = playerSegment.p1.world.y
    + (playerSegment.p2.world.y - playerSegment.p1.world.y) * playerPercent;

  ctx.save();
  if (race.cameraShake > 0) {
    const s = race.cameraShake * 14;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }

  drawSky(ctx, race, nowSeconds);

  // --- road pass, near to far ---------------------------------------------
  let maxY = VIEW_H;
  let x = 0;
  let dx = -(baseSegment.curve * basePercent);
  const segments = track.segments;
  for (let n = 0; n < DRAW_DISTANCE; n++) {
    const segment = segments[(baseSegment.index + n) % segments.length];
    segment.looped = segment.index < baseSegment.index;
    segment.fog = 1 - Math.exp(-FOG_DENSITY * Math.pow(n / DRAW_DISTANCE, 2) * 3.2);
    segment.clip = maxY;
    const camZ = cameraZ - (segment.looped ? len : 0);
    project(segment.p1, player.x * ROAD_WIDTH - x, playerY + CAMERA_HEIGHT, camZ);
    project(segment.p2, player.x * ROAD_WIDTH - x - dx, playerY + CAMERA_HEIGHT, camZ);
    x += dx;
    dx += segment.curve;
    if (segment.p1.camera.z <= CAMERA_DEPTH || segment.p2.screen.y >= segment.p1.screen.y
        || segment.p2.screen.y >= maxY) {
      continue;
    }
    drawRoadSegment(ctx, segment);
    maxY = segment.p1.screen.y;
  }

  // --- scenery, boxes, oil and rival karts, far to near --------------------
  const racersBySegment = new Map();
  for (const racer of race.racers) {
    if (racer.isPlayer) continue;
    const gap = racer.progress - player.progress;
    if (gap < -420 || gap > DRAW_DISTANCE * SEGMENT_LENGTH) continue;
    const seg = findSegment(track, zOf(race, racer));
    if (!racersBySegment.has(seg.index)) racersBySegment.set(seg.index, []);
    racersBySegment.get(seg.index).push(racer);
  }
  for (let n = DRAW_DISTANCE - 1; n >= 0; n--) {
    const segment = segments[(baseSegment.index + n) % segments.length];
    drawSegmentContents(ctx, race, segment, racersBySegment.get(segment.index) || [], nowSeconds);
  }

  drawPlayerKart(ctx, race, nowSeconds);
  drawParticles(ctx, race);
  ctx.restore();
}

function drawSky(ctx, race, nowSeconds) {
  const horizon = VIEW_H * 0.52;
  const sky = ctx.createLinearGradient(0, 0, 0, horizon + 60);
  sky.addColorStop(0, '#274b9f');
  sky.addColorStop(0.45, '#6fa8dc');
  sky.addColorStop(0.8, '#f6c177');
  sky.addColorStop(1, '#ffd9a0');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Sun low over the valley.
  const sunX = VIEW_W * 0.72 - (race.skyOffset * 22 % 60);
  const glow = ctx.createRadialGradient(sunX, 238, 8, sunX, 238, 150);
  glow.addColorStop(0, 'rgba(255,236,170,0.95)');
  glow.addColorStop(0.25, 'rgba(255,205,110,0.55)');
  glow.addColorStop(1, 'rgba(255,205,110,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 160, 78, 320, 320);
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.arc(sunX, 238, 34, 0, Math.PI * 2);
  ctx.fill();

  drawClouds(ctx, race.skyOffset, nowSeconds);
  drawBalloons(ctx, race.skyOffset, nowSeconds);
  drawMountainLayer(ctx, race.hillOffset * 0.35, horizon, 128, '#5b6fb8', 0.55);
  drawMountainLayer(ctx, race.hillOffset, horizon + 14, 88, '#3f7d5a', 0.8);

  // Meadow base the road sits on.
  const grass = ctx.createLinearGradient(0, horizon, 0, VIEW_H);
  grass.addColorStop(0, '#7fbf5a');
  grass.addColorStop(1, '#4e9440');
  ctx.fillStyle = grass;
  ctx.fillRect(0, horizon, VIEW_W, VIEW_H - horizon);
}

function drawClouds(ctx, offset, nowSeconds) {
  ctx.fillStyle = 'rgba(255,252,248,0.92)';
  const drift = (nowSeconds * 4) % 1600;
  for (let i = 0; i < 7; i++) {
    const cx = ((i * 263 + drift - offset * 130) % 1600 + 1600) % 1600 - 160;
    const cy = 52 + (i % 3) * 46 + Math.sin(i * 2.1) * 10;
    const s = 0.75 + (i % 4) * 0.22;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 62 * s, 20 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 38 * s, cy + 7 * s, 40 * s, 15 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 42 * s, cy + 6 * s, 44 * s, 16 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBalloons(ctx, offset, nowSeconds) {
  const balloons = [
    { x: 0.16, y: 118, c1: '#e63b2e', c2: '#ffd23f' },
    { x: 0.86, y: 84, c1: '#2e9be6', c2: '#ffffff' },
    { x: 0.55, y: 64, c1: '#9b5de5', c2: '#f15bb5' },
  ];
  for (const b of balloons) {
    const bx = ((b.x * VIEW_W - offset * 60) % (VIEW_W + 240) + VIEW_W + 240) % (VIEW_W + 240) - 120;
    const by = b.y + Math.sin(nowSeconds * 0.5 + b.x * 9) * 7;
    ctx.save();
    ctx.translate(bx, by);
    for (let i = -2; i <= 2; i++) {
      ctx.fillStyle = i % 2 === 0 ? b.c1 : b.c2;
      ctx.beginPath();
      ctx.ellipse(i * 9, 0, 10, 26, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(60,40,20,0.8)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-13, 20); ctx.lineTo(-6, 38);
    ctx.moveTo(13, 20); ctx.lineTo(6, 38);
    ctx.stroke();
    ctx.fillStyle = '#8a5a2b';
    ctx.fillRect(-8, 38, 16, 11);
    ctx.restore();
  }
}

function drawMountainLayer(ctx, offset, baseY, amp, color, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, baseY);
  const shift = ((offset * 90) % 320 + 320) % 320;
  for (let px = -320; px <= VIEW_W + 320; px += 40) {
    const t = (px + shift) / 320;
    const peak = Math.abs(Math.sin(t * Math.PI)) * amp
      + Math.abs(Math.sin(t * Math.PI * 2.7 + 1.3)) * amp * 0.35;
    ctx.lineTo(px, baseY - peak);
  }
  ctx.lineTo(VIEW_W, baseY);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

const ROAD_COLORS = [
  { grass: '#69b84e', rumble: '#e63b2e', road: '#565d66', lane: '#f8f9fa' },
  { grass: '#5da845', rumble: '#f8f9fa', road: '#4e545d', lane: null },
];

function drawRoadSegment(ctx, segment) {
  const c = ROAD_COLORS[segment.color];
  const p1 = segment.p1.screen;
  const p2 = segment.p2.screen;
  const r1 = p1.w / 7.5;
  const r2 = p2.w / 7.5;
  const l1 = p1.w / 42;
  const l2 = p2.w / 42;

  ctx.fillStyle = c.grass;
  ctx.fillRect(0, p2.y, VIEW_W, p1.y - p2.y);
  polygon(ctx, p1.x - p1.w - r1, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w - r2, p2.y, c.rumble);
  polygon(ctx, p1.x + p1.w + r1, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x + p2.w + r2, p2.y, c.rumble);
  polygon(ctx, p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y, c.road);

  if (segment.index < 2) {
    drawCheckeredBand(ctx, p1, p2);
  } else if (c.lane) {
    for (const laneX of [-1 / 3, 1 / 3]) {
      const lx1 = p1.x + laneX * p1.w;
      const lx2 = p2.x + laneX * p2.w;
      polygon(ctx, lx1 - l1 / 2, p1.y, lx1 + l1 / 2, p1.y, lx2 + l2 / 2, p2.y, lx2 - l2 / 2, p2.y, c.lane);
    }
  }

  if (segment.fog > 0.02) {
    ctx.fillStyle = `rgba(247,207,165,${(segment.fog * 0.82).toFixed(3)})`;
    ctx.fillRect(0, p2.y, VIEW_W, p1.y - p2.y);
  }
}

function drawCheckeredBand(ctx, p1, p2) {
  const cols = 10;
  for (let i = 0; i < cols; i++) {
    const t0 = -1 + (i / cols) * 2;
    const t1 = -1 + ((i + 1) / cols) * 2;
    const dark = (i + (p1.y > p2.y ? 0 : 1)) % 2 === 0;
    polygon(ctx,
      p1.x + t0 * p1.w, p1.y, p1.x + t1 * p1.w, p1.y,
      p2.x + t1 * p2.w, p2.y, p2.x + t0 * p2.w, p2.y,
      dark ? '#212529' : '#f8f9fa');
  }
}

function drawSegmentContents(ctx, race, segment, racersHere, nowSeconds) {
  const p1 = segment.p1.screen;
  const scale = segment.p1.screen.scale;
  if (scale <= 0 || segment.p1.camera.z <= CAMERA_DEPTH) return;

  // Start gantry and grandstand live on fixed segments by the line.
  if (segment.index === 5) drawStartGantry(ctx, segment);
  if (segment.index === 8) drawGrandstand(ctx, segment, -1);
  if (segment.index === race.track.segments.length - 6) drawGrandstand(ctx, segment, 1);

  for (const sprite of segment.sprites) {
    const destX = p1.x + scale * sprite.offset * ROAD_WIDTH * VIEW_W / 2;
    drawRoadsideSprite(ctx, sprite, destX, p1.y, scale, segment.clip);
  }

  if (segment.oilPatch) {
    const ox = p1.x + scale * segment.oilPatch.x * ROAD_WIDTH * VIEW_W / 2;
    const ow = scale * 0.44 * ROAD_WIDTH * VIEW_W / 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, VIEW_W, segment.clip);
    ctx.clip();
    ctx.fillStyle = 'rgba(24,26,34,0.88)';
    ctx.beginPath();
    ctx.ellipse(ox, p1.y, ow / 2, Math.max(2, ow * 0.11), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(140,170,255,0.35)';
    ctx.beginPath();
    ctx.ellipse(ox - ow * 0.14, p1.y - ow * 0.02, ow * 0.2, Math.max(1, ow * 0.045), -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  for (const oil of race.droppedOil) {
    const oilSeg = findSegment(race.track, ((oil.progress % race.track.trackLength) + race.track.trackLength) % race.track.trackLength);
    if (oilSeg.index !== segment.index) continue;
    const ox = p1.x + scale * oil.x * ROAD_WIDTH * VIEW_W / 2;
    const ow = scale * 0.34 * ROAD_WIDTH * VIEW_W / 2;
    ctx.fillStyle = 'rgba(24,26,34,0.9)';
    ctx.beginPath();
    ctx.ellipse(ox, p1.y, ow / 2, Math.max(2, ow * 0.11), 0, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const box of segment.boxes) {
    if (box.taken) continue;
    const bx = p1.x + scale * box.x * ROAD_WIDTH * VIEW_W / 2;
    const size = scale * 0.34 * ROAD_WIDTH * VIEW_W / 2;
    if (size < 3) continue;
    const bob = Math.sin(nowSeconds * 3.2 + segment.index) * size * 0.09;
    drawItemBox(ctx, bx, p1.y - size * 0.95 + bob, size, nowSeconds + segment.index * 0.13);
  }

  for (const racer of racersHere) {
    const percent = ((zOf(race, racer) % SEGMENT_LENGTH) + SEGMENT_LENGTH) % SEGMENT_LENGTH / SEGMENT_LENGTH;
    const s = segment.p1.screen.scale + (segment.p2.screen.scale - segment.p1.screen.scale) * percent;
    const roadX = segment.p1.screen.x + (segment.p2.screen.x - segment.p1.screen.x) * percent;
    const roadY = segment.p1.screen.y + (segment.p2.screen.y - segment.p1.screen.y) * percent;
    const kx = roadX + s * racer.x * ROAD_WIDTH * VIEW_W / 2;
    const kw = s * 0.40 * ROAD_WIDTH * VIEW_W / 2;
    if (kw < 4) continue;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, VIEW_W, segment.clip + kw * 0.1);
    ctx.clip();
    const spin = racer.spinTimer > 0 ? Math.sin((1.15 - racer.spinTimer) * 10) * 0.6 : 0;
    drawKart(ctx, kx, roadY, kw, racer, spin, {
      flames: racer.boostTimer > 0,
      shield: racer.shieldTimer > 0,
      label: kw > 46 ? racer.name : null,
      nowSeconds,
    });
    ctx.restore();
  }
}

function drawItemBox(ctx, cx, cy, size, t) {
  const hue = (t * 70) % 360;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.sin(t * 2.2) * 0.16);
  const glow = ctx.createRadialGradient(0, 0, size * 0.1, 0, 0, size * 0.95);
  glow.addColorStop(0, `hsla(${hue}, 95%, 72%, 0.75)`);
  glow.addColorStop(1, `hsla(${hue}, 95%, 72%, 0)`);
  ctx.fillStyle = glow;
  ctx.fillRect(-size, -size, size * 2, size * 2);
  const grad = ctx.createLinearGradient(-size / 2, -size / 2, size / 2, size / 2);
  grad.addColorStop(0, `hsl(${hue}, 90%, 78%)`);
  grad.addColorStop(0.5, `hsl(${(hue + 70) % 360}, 90%, 62%)`);
  grad.addColorStop(1, `hsl(${(hue + 150) % 360}, 90%, 55%)`);
  ctx.fillStyle = grad;
  roundRect(ctx, -size / 2, -size / 2, size, size, size * 0.18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = Math.max(1.5, size * 0.055);
  ctx.stroke();
  // A bright star marks it as a pickup from any distance.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? size * 0.30 : size * 0.14;
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawRoadsideSprite(ctx, sprite, x, baseY, scale, clipY) {
  const unit = scale * ROAD_WIDTH * VIEW_W / 2; // screen px per road half-width
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, VIEW_W, clipY);
  ctx.clip();
  if (sprite.kind === 'tree' || sprite.kind === 'pine') {
    const h = unit * 0.82 * sprite.scale;
    if (h < 4) { ctx.restore(); return; }
    ctx.fillStyle = '#6d4c2f';
    ctx.fillRect(x - h * 0.035, baseY - h * 0.34, h * 0.07, h * 0.34);
    if (sprite.kind === 'pine') {
      ctx.fillStyle = '#2b6a43';
      for (let i = 0; i < 3; i++) {
        const w = h * (0.46 - i * 0.11);
        const y = baseY - h * (0.28 + i * 0.24);
        ctx.beginPath();
        ctx.moveTo(x - w / 2, y);
        ctx.lineTo(x + w / 2, y);
        ctx.lineTo(x, y - h * 0.34);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      const greens = ['#3e8e4f', '#4da65c', '#35914b'];
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = greens[i % 3];
        ctx.beginPath();
        ctx.arc(x + Math.sin(i * 2.4) * h * 0.17, baseY - h * (0.52 + (i % 3) * 0.15),
          h * (0.24 - (i % 3) * 0.035), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (sprite.kind === 'lamp') {
    const h = unit * 0.92;
    if (h < 4) { ctx.restore(); return; }
    ctx.strokeStyle = '#3a4149';
    ctx.lineWidth = Math.max(1, unit * 0.022);
    ctx.beginPath();
    ctx.moveTo(x, baseY);
    ctx.lineTo(x, baseY - h);
    ctx.lineTo(x + (sprite.offset < 0 ? h * 0.22 : -h * 0.22), baseY - h);
    ctx.stroke();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.arc(x + (sprite.offset < 0 ? h * 0.22 : -h * 0.22), baseY - h, Math.max(1.5, unit * 0.035), 0, Math.PI * 2);
    ctx.fill();
  } else if (sprite.kind === 'chevron') {
    const w = unit * 0.52;
    const h = unit * 0.34;
    if (w < 5) { ctx.restore(); return; }
    ctx.fillStyle = '#5a4632';
    ctx.fillRect(x - w * 0.03, baseY - h * 0.5, w * 0.06, h * 0.5);
    ctx.fillStyle = '#f8f9fa';
    roundRect(ctx, x - w / 2, baseY - h, w, h * 0.55, h * 0.08);
    ctx.fill();
    ctx.strokeStyle = '#e63b2e';
    ctx.lineWidth = Math.max(2, h * 0.13);
    ctx.lineCap = 'round';
    const dir = sprite.flip ? -1 : 1;
    for (const off of [-0.24, 0.02]) {
      ctx.beginPath();
      ctx.moveTo(x + dir * off * w, baseY - h * 0.9);
      ctx.lineTo(x + dir * (off + 0.2) * w, baseY - h * 0.725);
      ctx.lineTo(x + dir * off * w, baseY - h * 0.55);
      ctx.stroke();
    }
  } else if (sprite.kind === 'billboard') {
    const w = unit * 0.92;
    const h = unit * 0.46;
    if (w < 6) { ctx.restore(); return; }
    const palettes = [['#e63b2e', '#ffd23f'], ['#2e9be6', '#ffffff'], ['#37b24d', '#fff3bf'], ['#9b5de5', '#f15bb5']];
    const [bg, fg] = palettes[sprite.hue % 4];
    ctx.fillStyle = '#4a4238';
    ctx.fillRect(x - w * 0.34, baseY - h * 0.55, w * 0.05, h * 0.55);
    ctx.fillRect(x + w * 0.29, baseY - h * 0.55, w * 0.05, h * 0.55);
    ctx.fillStyle = bg;
    roundRect(ctx, x - w / 2, baseY - h * 1.5, w, h, h * 0.1);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1, h * 0.045);
    ctx.stroke();
    ctx.fillStyle = fg;
    ctx.font = `900 ${Math.round(h * 0.42)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(['SUNSET CUP', 'GO GO GO', 'TURBO!', 'LAP IT UP'][sprite.hue % 4], x, baseY - h);
  }
  ctx.restore();
}

function drawStartGantry(ctx, segment) {
  const p1 = segment.p1.screen;
  const scale = segment.p1.screen.scale;
  const unit = scale * ROAD_WIDTH * VIEW_W / 2;
  const postH = unit * 1.5;
  const leftX = p1.x - unit * 1.22;
  const rightX = p1.x + unit * 1.22;
  if (unit < 8) return;
  ctx.fillStyle = '#343a40';
  ctx.fillRect(leftX - unit * 0.045, p1.y - postH, unit * 0.09, postH);
  ctx.fillRect(rightX - unit * 0.045, p1.y - postH, unit * 0.09, postH);
  // Checkered banner across the top.
  const bannerY = p1.y - postH;
  const bannerH = unit * 0.34;
  const cols = 16;
  for (let i = 0; i < cols; i++) {
    const bx = leftX + (rightX - leftX) * i / cols;
    const bw = (rightX - leftX) / cols;
    ctx.fillStyle = i % 2 === 0 ? '#212529' : '#f8f9fa';
    ctx.fillRect(bx, bannerY, bw, bannerH / 2);
    ctx.fillStyle = i % 2 === 0 ? '#f8f9fa' : '#212529';
    ctx.fillRect(bx, bannerY + bannerH / 2, bw, bannerH / 2);
  }
  ctx.fillStyle = '#e63b2e';
  ctx.fillRect(leftX, bannerY + bannerH, rightX - leftX, unit * 0.30);
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.round(unit * 0.21)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SUNSET CUP', p1.x, bannerY + bannerH + unit * 0.16);
}

function drawGrandstand(ctx, segment, side) {
  const p1 = segment.p1.screen;
  const scale = segment.p1.screen.scale;
  const unit = scale * ROAD_WIDTH * VIEW_W / 2;
  if (unit < 10) return;
  const w = unit * 3.4;
  const h = unit * 1.7;
  const cx = p1.x + side * unit * 3.1;
  const baseY = p1.y;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, VIEW_W, segment.clip);
  ctx.clip();
  // Roof and tiered seating full of crowd dots.
  ctx.fillStyle = '#8d99ae';
  polygon(ctx, cx - w / 2 - unit * 0.15, baseY - h, cx + w / 2 + unit * 0.15, baseY - h,
    cx + w / 2, baseY - h * 0.86, cx - w / 2, baseY - h * 0.86, '#8d99ae');
  ctx.fillStyle = '#e63b2e';
  ctx.fillRect(cx - w / 2, baseY - h * 0.88, w, h * 0.10);
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.round(h * 0.085)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SUNSET CUP GRAND PRIX', cx, baseY - h * 0.83);
  const crowd = ['#ffd23f', '#2e9be6', '#f15bb5', '#ffffff', '#37b24d', '#f59f00'];
  for (let row = 0; row < 6; row++) {
    const ry = baseY - h * (0.72 - row * 0.105);
    ctx.fillStyle = row % 2 ? '#c9d4e4' : '#aebdd2';
    ctx.fillRect(cx - w / 2 + row * w * 0.012, ry, w - row * w * 0.024, h * 0.105);
    for (let i = 0; i < 42; i++) {
      ctx.fillStyle = crowd[(i * 7 + row * 3) % crowd.length];
      ctx.beginPath();
      ctx.arc(cx - w / 2 + (i + 0.5) * w / 42, ry + h * 0.05, Math.max(1, h * 0.028), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#5a6b80';
  ctx.fillRect(cx - w / 2, baseY - h * 0.10, w, h * 0.10);
  ctx.restore();
}

// One kart, seen from behind: shadow, fat rear tyres, bodywork, seat,
// driver with helmet, rear wing and exhausts. width w, baseY at the tyres.
export function drawKart(ctx, cx, baseY, w, racer, angle = 0, opts = {}) {
  const h = w * 0.78;
  ctx.save();
  ctx.translate(cx, baseY);
  // Ground shadow stays put while the kart tilts above it.
  ctx.fillStyle = 'rgba(20,30,20,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, -h * 0.015, w * 0.52, h * 0.075, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(angle);

  if (opts.flames) {
    for (const fx of [-0.16, 0.16]) {
      const flicker = 0.8 + Math.random() * 0.55;
      const grad = ctx.createLinearGradient(0, -h * 0.16, 0, h * 0.20 * flicker);
      grad.addColorStop(0, '#fff3bf');
      grad.addColorStop(0.4, '#ff922b');
      grad.addColorStop(1, 'rgba(230,59,46,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(fx * w - w * 0.055, -h * 0.15);
      ctx.lineTo(fx * w + w * 0.055, -h * 0.15);
      ctx.lineTo(fx * w, h * 0.20 * flicker);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Rear tyres with hubs.
  for (const side of [-1, 1]) {
    const tx = side * w * 0.40;
    ctx.fillStyle = '#1b1e24';
    roundRect(ctx, tx - w * 0.115, -h * 0.42, w * 0.23, h * 0.42, w * 0.07);
    ctx.fill();
    ctx.fillStyle = '#2e333b';
    roundRect(ctx, tx - w * 0.085, -h * 0.38, w * 0.17, h * 0.34, w * 0.055);
    ctx.fill();
    ctx.fillStyle = '#ced4da';
    ctx.beginPath();
    ctx.arc(tx, -h * 0.20, w * 0.052, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = racer.trim;
    ctx.beginPath();
    ctx.arc(tx, -h * 0.20, w * 0.026, 0, Math.PI * 2);
    ctx.fill();
  }
  // Front tyres peeking out.
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#23262d';
    roundRect(ctx, side * w * 0.34 - w * 0.07, -h * 0.60, w * 0.14, h * 0.26, w * 0.045);
    ctx.fill();
  }

  // Bodywork: main shell, nose stripe, side pods.
  const bodyGrad = ctx.createLinearGradient(0, -h * 0.72, 0, -h * 0.08);
  bodyGrad.addColorStop(0, racer.body);
  bodyGrad.addColorStop(1, shade(racer.body, -38));
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-w * 0.34, -h * 0.10);
  ctx.quadraticCurveTo(-w * 0.40, -h * 0.52, -w * 0.26, -h * 0.62);
  ctx.lineTo(w * 0.26, -h * 0.62);
  ctx.quadraticCurveTo(w * 0.40, -h * 0.52, w * 0.34, -h * 0.10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = racer.trim;
  ctx.beginPath();
  ctx.moveTo(-w * 0.09, -h * 0.62);
  ctx.lineTo(w * 0.09, -h * 0.62);
  ctx.lineTo(w * 0.13, -h * 0.10);
  ctx.lineTo(-w * 0.13, -h * 0.10);
  ctx.closePath();
  ctx.fill();
  for (const side of [-1, 1]) {
    ctx.fillStyle = shade(racer.body, -22);
    roundRect(ctx, side * w * 0.30 - w * 0.075, -h * 0.44, w * 0.15, h * 0.30, w * 0.05);
    ctx.fill();
  }
  // Number plate.
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, -w * 0.085, -h * 0.40, w * 0.17, h * 0.20, w * 0.03);
  ctx.fill();
  ctx.fillStyle = '#212529';
  ctx.font = `900 ${Math.round(h * 0.17)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(racer.index + 1), 0, -h * 0.295);

  // Exhausts.
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#868e96';
    ctx.beginPath();
    ctx.ellipse(side * w * 0.16, -h * 0.155, w * 0.045, h * 0.045, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#343a40';
    ctx.beginPath();
    ctx.ellipse(side * w * 0.16, -h * 0.155, w * 0.026, h * 0.026, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Seat, driver torso and arms to the wheel.
  ctx.fillStyle = '#2b2f36';
  roundRect(ctx, -w * 0.17, -h * 0.78, w * 0.34, h * 0.34, w * 0.07);
  ctx.fill();
  ctx.fillStyle = shade(racer.body, 18);
  roundRect(ctx, -w * 0.145, -h * 0.80, w * 0.29, h * 0.30, w * 0.09);
  ctx.fill();
  ctx.strokeStyle = shade(racer.body, 18);
  ctx.lineWidth = w * 0.075;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * w * 0.13, -h * 0.72);
    ctx.quadraticCurveTo(side * w * 0.24, -h * 0.66, side * w * 0.17, -h * 0.585);
    ctx.stroke();
  }
  // Steering wheel rim.
  ctx.strokeStyle = '#212529';
  ctx.lineWidth = Math.max(2, w * 0.028);
  ctx.beginPath();
  ctx.ellipse(0, -h * 0.60, w * 0.155, h * 0.075, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Helmet with stripe and visor hint.
  const helmetGrad = ctx.createRadialGradient(-w * 0.05, -h * 0.98, w * 0.03, 0, -h * 0.90, w * 0.17);
  helmetGrad.addColorStop(0, '#ffffff');
  helmetGrad.addColorStop(0.35, racer.helmet);
  helmetGrad.addColorStop(1, shade(racer.helmet === '#ffffff' ? '#ced4da' : racer.helmet, -30));
  ctx.fillStyle = helmetGrad;
  ctx.beginPath();
  ctx.arc(0, -h * 0.90, w * 0.155, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = racer.body;
  ctx.beginPath();
  ctx.ellipse(0, -h * 0.985, w * 0.045, h * 0.085, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rear wing on struts.
  ctx.fillStyle = '#2b2f36';
  ctx.fillRect(-w * 0.20, -h * 0.72, w * 0.045, h * 0.20);
  ctx.fillRect(w * 0.155, -h * 0.72, w * 0.045, h * 0.20);
  const wingGrad = ctx.createLinearGradient(0, -h * 0.80, 0, -h * 0.68);
  wingGrad.addColorStop(0, shade(racer.body, 26));
  wingGrad.addColorStop(1, racer.body);
  ctx.fillStyle = wingGrad;
  roundRect(ctx, -w * 0.36, -h * 0.80, w * 0.72, h * 0.115, w * 0.035);
  ctx.fill();
  ctx.fillStyle = racer.trim;
  ctx.fillRect(-w * 0.36, -h * 0.715, w * 0.72, h * 0.028);

  if (opts.shield) {
    ctx.strokeStyle = 'rgba(120,200,255,0.9)';
    ctx.fillStyle = 'rgba(120,200,255,0.16)';
    ctx.lineWidth = Math.max(2, w * 0.016);
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.48, w * 0.58, h * 0.60, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.ellipse(-w * 0.24, -h * 0.82, w * 0.10, h * 0.055, -0.6, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();

  if (opts.label) {
    ctx.save();
    ctx.font = `800 ${Math.max(11, Math.round(w * 0.13))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    const tw = ctx.measureText(opts.label).width + 14;
    ctx.fillStyle = 'rgba(18,20,34,0.72)';
    roundRect(ctx, cx - tw / 2, baseY - h * 1.22, tw, Math.max(17, w * 0.19), 7);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.label, cx, baseY - h * 1.22 + Math.max(17, w * 0.19) / 2 + 1);
    ctx.restore();
  }
}

function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const clamp255 = (v) => Math.max(0, Math.min(255, v));
  const r = clamp255((n >> 16) + amount);
  const g = clamp255(((n >> 8) & 0xff) + amount);
  const b = clamp255((n & 0xff) + amount);
  return `rgb(${r},${g},${b})`;
}

function drawPlayerKart(ctx, race, nowSeconds) {
  const { player } = race;
  const speedFrac = player.speed / 11800;
  const bounce = Math.sin(nowSeconds * (14 + speedFrac * 22)) * (1.2 + speedFrac * 2.2)
    * (Math.abs(player.x) > 1 ? 2.4 : 1);
  const cx = VIEW_W / 2 + race.steerVisual * 26;
  const baseY = VIEW_H - 26 + bounce;
  const w = 308;
  let angle = race.steerVisual * 0.055;
  if (race.drifting) angle += race.steerVisual * 0.19;
  if (player.spinTimer > 0) angle += Math.sin((1.15 - player.spinTimer) * 10) * 0.55;
  drawKart(ctx, cx, baseY, w, player, angle, {
    flames: player.boostTimer > 0,
    shield: player.shieldTimer > 0,
    nowSeconds,
  });
  // Drift charge meter under the kart.
  if (race.drifting || race.driftCharge > 0) {
    const frac = Math.min(1, race.driftCharge / 1.1);
    ctx.fillStyle = 'rgba(18,20,34,0.65)';
    roundRect(ctx, cx - 90, baseY + 8, 180, 13, 6);
    ctx.fill();
    ctx.fillStyle = frac >= 0.42 ? '#ffd23f' : '#74c0fc';
    roundRect(ctx, cx - 86, baseY + 11, 172 * frac, 7, 4);
    ctx.fill();
  }
}

function drawParticles(ctx, race) {
  for (const p of race.particles) {
    const alpha = Math.max(0, 1 - p.age / p.life);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    if (p.kind === 'confetti') {
      ctx.translate(p.x, p.y);
      ctx.rotate(p.age * 7 + p.x);
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    } else if (p.kind === 'sparkle') {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 0.32, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.6 + p.age), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
