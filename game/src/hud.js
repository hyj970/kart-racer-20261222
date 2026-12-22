// Heads-up display: position, lap, clock, speed, standings, minimap, the
// held item, countdown lights, help and the finish podium.

import { VIEW_W, VIEW_H, TOTAL_LAPS, MAX_SPEED, ITEMS, KEYS_HELP } from './config.js';
import { standings, playerPosition, formatTime } from './state.js';
import { ordinal } from './karts.js';
import { drawKart } from './render.js';

function panel(ctx, x, y, w, h, alpha = 0.62) {
  ctx.fillStyle = `rgba(16,18,36,${alpha})`;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color = '#ffffff', align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

export function drawHud(ctx, race, nowSeconds) {
  const { player } = race;
  const pos = playerPosition(race);

  // Position + lap, top left.
  panel(ctx, 22, 20, 252, 104);
  text(ctx, ordinal(pos), 42, 58, 56, pos === 1 ? '#ffd23f' : '#ffffff');
  text(ctx, `of ${race.racers.length}`, 150, 66, 22, 'rgba(255,255,255,0.75)');
  text(ctx, `LAP ${Math.min(player.lap, TOTAL_LAPS)} / ${TOTAL_LAPS}`, 42, 102, 25, '#ffe9a8');
  // Lap progress bar.
  const lapFrac = Math.min(1, Math.max(0,
    (player.progress - (player.lap - 1) * race.track.trackLength) / race.track.trackLength));
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath(); ctx.roundRect(150, 94, 104, 10, 5); ctx.fill();
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath(); ctx.roundRect(150, 94, 104 * lapFrac, 10, 5); ctx.fill();

  // Clock + speed, top right.
  panel(ctx, VIEW_W - 274, 20, 252, 104);
  text(ctx, formatTime(race.time), VIEW_W - 42, 52, 40, '#ffffff', 'right');
  const kmh = Math.round(player.speed / MAX_SPEED * 142);
  text(ctx, `${kmh}`, VIEW_W - 118, 98, 34, player.boostTimer > 0 ? '#ff922b' : '#a5d8ff', 'right');
  text(ctx, 'km/h', VIEW_W - 42, 102, 20, 'rgba(255,255,255,0.75)', 'right');

  if (race.phase !== 'finished') {
    drawStandings(ctx, race);
    drawMinimap(ctx, race);
    drawItemSlot(ctx, race, nowSeconds);
  }

  if (race.banner && race.time < race.banner.until) {
    const remain = race.banner.until - race.time;
    ctx.save();
    ctx.globalAlpha = Math.min(1, remain * 2.2);
    ctx.font = '900 74px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 12;
    ctx.strokeStyle = 'rgba(90,20,10,0.85)';
    ctx.strokeText(race.banner.text, VIEW_W / 2, 168);
    ctx.fillStyle = '#ffd23f';
    ctx.fillText(race.banner.text, VIEW_W / 2, 168);
    ctx.restore();
  }

  if (race.message && nowSeconds < race.message.until) {
    ctx.font = '800 25px system-ui, sans-serif';
    const w = ctx.measureText(race.message.text).width + 44;
    panel(ctx, VIEW_W / 2 - w / 2, VIEW_H - 196, w, 46, 0.72);
    text(ctx, race.message.text, VIEW_W / 2, VIEW_H - 172, 25, '#ffffff', 'center');
  }

  if (race.phase === 'countdown') drawCountdown(ctx, race);
  if (race.paused && race.phase === 'racing') {
    ctx.fillStyle = 'rgba(10,10,26,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    text(ctx, 'PAUSED', VIEW_W / 2, VIEW_H / 2 - 24, 64, '#ffffff', 'center', 900);
    text(ctx, 'P to resume · R to restart', VIEW_W / 2, VIEW_H / 2 + 34, 26, '#ffe9a8', 'center');
  }
  if (race.showHelp) drawHelp(ctx);
  if (race.phase === 'finished' && race.results) drawResults(ctx, race);
}

function drawStandings(ctx, race) {
  const rows = standings(race);
  const x = VIEW_W - 232;
  const y = 140;
  panel(ctx, x, y, 210, rows.length * 31 + 16, 0.74);
  rows.forEach((racer, i) => {
    const ry = y + 24 + i * 31;
    ctx.fillStyle = racer.body;
    ctx.beginPath();
    ctx.roundRect(x + 14, ry - 10, 20, 20, 5);
    ctx.fill();
    text(ctx, `${i + 1}. ${racer.name}`, x + 44, ry, 20,
      racer.isPlayer ? '#ffd23f' : 'rgba(255,255,255,0.92)');
    if (racer.finished) text(ctx, 'FIN', x + 196, ry, 16, '#8ce99a', 'right');
  });
}

function drawMinimap(ctx, race) {
  const size = 178;
  const x = 26;
  const y = VIEW_H - size - 26;
  panel(ctx, x - 8, y - 8, size + 16, size + 16, 0.5);
  const pts = race.track.minimap;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  pts.forEach((p, i) => {
    const px = x + p.x * size;
    const py = y + p.y * size;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(30,34,48,0.9)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Start line tick.
  ctx.fillStyle = '#ffd23f';
  ctx.fillRect(x + pts[0].x * size - 3, y + pts[0].y * size - 3, 6, 6);
  for (const racer of race.racers) {
    const frac = ((racer.progress % race.track.trackLength) + race.track.trackLength)
      % race.track.trackLength / race.track.trackLength;
    const idx = Math.min(pts.length - 1, Math.floor(frac * (pts.length - 1)));
    const p = pts[idx];
    ctx.fillStyle = racer.body;
    ctx.strokeStyle = racer.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.45)';
    ctx.lineWidth = racer.isPlayer ? 2.5 : 1.2;
    ctx.beginPath();
    ctx.arc(x + p.x * size, y + p.y * size, racer.isPlayer ? 7 : 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

function drawItemSlot(ctx, race, nowSeconds) {
  const size = 118;
  const x = VIEW_W - size - 30;
  const y = VIEW_H - size - 30;
  panel(ctx, x, y, size, size, 0.66);
  text(ctx, 'ITEM', x + size / 2, y + 20, 17, 'rgba(255,255,255,0.7)', 'center');
  if (!race.playerItem) {
    text(ctx, '—', x + size / 2, y + 66, 40, 'rgba(255,255,255,0.35)', 'center');
    text(ctx, 'grab a star box', x + size / 2, y + 98, 15, 'rgba(255,255,255,0.55)', 'center', 600);
    return;
  }
  const item = ITEMS[race.playerItem];
  const pulse = 1 + Math.sin(nowSeconds * 5) * 0.05;
  ctx.save();
  ctx.translate(x + size / 2, y + 58);
  ctx.scale(pulse, pulse);
  drawItemIcon(ctx, item.id, 30);
  ctx.restore();
  text(ctx, item.name, x + size / 2, y + 98, 16, '#ffe9a8', 'center');
}

export function drawItemIcon(ctx, id, r) {
  if (id === 'chili') {
    ctx.fillStyle = '#e63b2e';
    ctx.beginPath();
    ctx.moveTo(-r * 0.2, -r * 0.55);
    ctx.quadraticCurveTo(r * 0.85, -r * 0.1, r * 0.25, r * 0.95);
    ctx.quadraticCurveTo(r * 0.05, r * 0.35, -r * 0.55, r * 0.1);
    ctx.quadraticCurveTo(-r * 0.85, -r * 0.35, -r * 0.2, -r * 0.55);
    ctx.fill();
    ctx.fillStyle = '#37b24d';
    ctx.beginPath();
    ctx.ellipse(-r * 0.28, -r * 0.68, r * 0.34, r * 0.18, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2b8a3e';
    ctx.lineWidth = r * 0.14;
    ctx.beginPath();
    ctx.moveTo(-r * 0.3, -r * 0.7);
    ctx.quadraticCurveTo(-r * 0.55, -r * 1.05, -r * 0.2, -r * 1.12);
    ctx.stroke();
  } else if (id === 'bubble') {
    const grad = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
    grad.addColorStop(0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.45, 'rgba(140,205,255,0.55)');
    grad.addColorStop(1, 'rgba(60,140,240,0.75)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.36, -r * 0.42, r * 0.26, r * 0.13, -0.6, 0, Math.PI * 2);
    ctx.stroke();
  } else if (id === 'oil') {
    ctx.fillStyle = '#22252d';
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.05);
    ctx.quadraticCurveTo(r * 0.85, r * 0.15, r * 0.62, r * 0.62);
    ctx.quadraticCurveTo(r * 0.4, r * 1.02, 0, r * 1.02);
    ctx.quadraticCurveTo(-r * 0.4, r * 1.02, -r * 0.62, r * 0.62);
    ctx.quadraticCurveTo(-r * 0.85, r * 0.15, 0, -r * 1.05);
    ctx.fill();
    ctx.fillStyle = 'rgba(150,185,255,0.55)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.28, r * 0.42, r * 0.2, r * 0.34, 0.35, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'magnet') {
    ctx.strokeStyle = '#9b5de5';
    ctx.lineWidth = r * 0.42;
    ctx.beginPath();
    ctx.arc(0, r * 0.1, r * 0.62, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = '#e9ecef';
    ctx.fillRect(-r * 0.83, r * 0.08, r * 0.42, r * 0.55);
    ctx.fillRect(r * 0.41, r * 0.08, r * 0.42, r * 0.55);
    ctx.fillStyle = '#e63b2e';
    ctx.fillRect(-r * 0.83, r * 0.45, r * 0.42, r * 0.18);
    ctx.fillRect(r * 0.41, r * 0.45, r * 0.42, r * 0.18);
  }
}

function drawCountdown(ctx, race) {
  const shown = Math.ceil(race.countdown - 0.6);
  // Title card over the grid.
  text(ctx, 'SUNSET CUP KART', VIEW_W / 2, 84, 58, '#ffffff', 'center', 900);
  text(ctx, '8 karts · 3 laps · star boxes hold the good stuff', VIEW_W / 2, 128, 25, '#ffe9a8', 'center');
  text(ctx, 'WASD / arrows drive · Space item · Shift drift · H help', VIEW_W / 2, VIEW_H - 150, 23, 'rgba(255,255,255,0.92)', 'center');
  // Start lights.
  const lit = shown >= 3 ? 1 : shown === 2 ? 2 : 3;
  panel(ctx, VIEW_W / 2 - 108, 168, 216, 72, 0.78);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < lit ? '#e63b2e' : 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.arc(VIEW_W / 2 - 62 + i * 62, 204, 24, 0, Math.PI * 2);
    ctx.fill();
    if (i < lit) {
      ctx.fillStyle = 'rgba(255,150,130,0.8)';
      ctx.beginPath();
      ctx.arc(VIEW_W / 2 - 70 + i * 62, 196, 8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (shown >= 1 && shown <= 3) {
    text(ctx, String(shown), VIEW_W / 2, 316, 96, '#ffd23f', 'center', 900);
  }
}

function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(10,10,26,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 330, 92, 660, 536, 0.88);
  text(ctx, 'HOW TO RACE', VIEW_W / 2, 140, 42, '#ffd23f', 'center', 900);
  let y = 196;
  for (const [key, action] of KEYS_HELP) {
    text(ctx, key, VIEW_W / 2 - 290, y, 24, '#a5d8ff');
    text(ctx, action, VIEW_W / 2 - 30, y, 24, '#ffffff', 'left', 600);
    y += 38;
  }
  y += 8;
  text(ctx, 'Drive through a glowing star box to pick up an item:', VIEW_W / 2, y, 23, '#ffe9a8', 'center');
  y += 44;
  const ids = ['chili', 'bubble', 'oil', 'magnet'];
  ids.forEach((id, i) => {
    const cx = VIEW_W / 2 - 240 + i * 160;
    ctx.save();
    ctx.translate(cx, y);
    drawItemIcon(ctx, id, 24);
    ctx.restore();
    text(ctx, ITEMS[id].name, cx, y + 44, 17, '#ffffff', 'center');
  });
  text(ctx, 'H to close', VIEW_W / 2, 596, 20, 'rgba(255,255,255,0.65)', 'center', 600);
}

function drawResults(ctx, race) {
  ctx.fillStyle = 'rgba(12,10,30,0.58)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const rows = race.results;
  const playerPlace = rows.findIndex((r) => r.racer.isPlayer) + 1;
  text(ctx, playerPlace === 1 ? 'SUNSET CUP CHAMPION!' : `YOU FINISHED ${ordinal(playerPlace).toUpperCase()}`,
    VIEW_W / 2, 62, 52, '#ffd23f', 'center', 900);

  // Podium: 2nd left, winner centre and highest, 3rd right.
  const podium = [
    { row: rows[1], cx: VIEW_W / 2 - 262, top: 344, label: '2' },
    { row: rows[0], cx: VIEW_W / 2 + 30, top: 288, label: '1' },
    { row: rows[2], cx: VIEW_W / 2 + 322, top: 384, label: '3' },
  ];
  for (const step of podium) {
    if (!step.row) continue;
    const w = 240;
    const grad = ctx.createLinearGradient(0, step.top, 0, 560);
    grad.addColorStop(0, step.label === '1' ? '#ffd23f' : '#aebdd2');
    grad.addColorStop(1, step.label === '1' ? '#e8a812' : '#71809a');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(step.cx - w / 2, step.top, w, 560 - step.top, 10);
    ctx.fill();
    text(ctx, step.label, step.cx, step.top + 44, 58, 'rgba(30,26,10,0.75)', 'center', 900);
    drawKart(ctx, step.cx, step.top + 6, step.label === '1' ? 232 : 196, step.row.racer, 0, {});
    text(ctx, step.row.racer.name, step.cx, 592, 30,
      step.row.racer.isPlayer ? '#ffd23f' : '#ffffff', 'center', 900);
  }
  if (playerPlace === 1) {
    // A trophy over the winner.
    ctx.save();
    ctx.translate(VIEW_W / 2 + 30, 150);
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.moveTo(-34, -30);
    ctx.lineTo(34, -30);
    ctx.quadraticCurveTo(30, 16, 8, 26);
    ctx.lineTo(8, 40);
    ctx.lineTo(24, 40);
    ctx.lineTo(24, 52);
    ctx.lineTo(-24, 52);
    ctx.lineTo(-24, 40);
    ctx.lineTo(-8, 40);
    ctx.lineTo(-8, 26);
    ctx.quadraticCurveTo(-30, 16, -34, -30);
    ctx.fill();
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(-42, -12, 16, Math.PI * 0.5, Math.PI * 1.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(42, -12, 16, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.stroke();
    ctx.restore();
  }

  // Full classification on the left.
  panel(ctx, 30, 118, 296, rows.length * 36 + 58, 0.82);
  text(ctx, 'FINAL STANDINGS', 50, 146, 21, '#ffe9a8');
  rows.forEach((row, i) => {
    const ry = 186 + i * 36;
    ctx.fillStyle = row.racer.body;
    ctx.beginPath();
    ctx.roundRect(50, ry - 11, 22, 22, 6);
    ctx.fill();
    text(ctx, `${i + 1}. ${row.racer.name}`, 82, ry, 22,
      row.racer.isPlayer ? '#ffd23f' : '#ffffff');
    text(ctx, i === 0 ? formatTime(row.time) : `+${row.gap.toFixed(1)}s`,
      308, ry, 20, 'rgba(255,255,255,0.85)', 'right');
  });
  text(ctx, 'R to race again', VIEW_W / 2, 676, 26, '#ffffff', 'center');
}
