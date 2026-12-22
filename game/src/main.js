// Sunset Cup Kart — entry point. Wires input, audio, the fixed-step race
// simulation and the renderer together, and stages the screenshot scenes
// behind ?shot=grid|race|drift|finish (real renders of this same code).

import { VIEW_W, VIEW_H, MAX_SPEED, TOTAL_LAPS } from './config.js';
import { createRace, resetRace, buildResults, announce } from './state.js';
import { updateRace, updateParticles, usePlayerItem } from './karts.js';
import { renderRace } from './render.js';
import { drawHud } from './hud.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const race = createRace();
const audio = createAudio();
const shot = new URLSearchParams(location.search).get('shot');

const input = createInput({
  onItem: () => usePlayerItem(race, audio),
  onPause: () => {
    if (race.phase === 'racing') {
      race.paused = !race.paused;
      if (race.paused) audio.engineOff();
    }
  },
  onRestart: () => { resetRace(race); audio.engineOff(); },
  onMute: () => audio.toggleMute(),
  onHelp: () => { race.showHelp = !race.showHelp; },
  onAnyKey: () => audio.unlock(),
});

function stageShot(name) {
  const len = race.track.trackLength;
  const byName = Object.fromEntries(race.racers.map((r) => [r.name, r]));
  if (name === 'grid') {
    race.phase = 'countdown';
    race.countdown = 3.45; // lights lit, "3" on screen, field on the grid
    return;
  }
  if (name === 'race' || name === 'drift') {
    // Lap 2, chasing the leaders, with a row of star boxes just ahead.
    const boxSeg = race.track.segments.findIndex((s, i) => i > race.track.segments.length * 0.3 && s.boxes.length);
    const playerProgress = len + (boxSeg - 23) * 200;
    race.phase = 'racing';
    race.time = 41.6;
    race.player.progress = playerProgress;
    race.player.lap = 2;
    race.player.x = -0.18;
    race.player.speed = MAX_SPEED * 0.94;
    race.playerItem = name === 'race' ? 'chili' : 'oil';
    const ahead = [['MIO', 2600, 0.30], ['ZARA', 5400, -0.38], ['PIP', 9800, 0.05]];
    for (const [n, gap, x] of ahead) {
      byName[n].progress = playerProgress + gap;
      byName[n].x = x;
      byName[n].speed = MAX_SPEED * 0.93;
      byName[n].lap = 2;
    }
    const behind = [['BO', -3400, 0.5], ['NINA', -7200, -0.55], ['KODA', -12400, 0.2], ['RUE', -18900, -0.3]];
    for (const [n, gap, x] of behind) {
      byName[n].progress = playerProgress + gap;
      byName[n].x = x;
      byName[n].speed = MAX_SPEED * 0.9;
      byName[n].lap = 2;
    }
    if (name === 'race') {
      race.player.boostTimer = 1.8;
      announce(race, 'LAP 2 / 3', 30);
    } else {
      // Mid-drift with the bubble up, while MIO spins on an oil slick ahead.
      race.drifting = true;
      race.driftCharge = 0.85;
      race.steerVisual = -1;
      race.player.shieldTimer = 6;
      byName.MIO.progress = playerProgress + 1950;
      byName.MIO.x = -0.48;
      byName.MIO.spinTimer = 0.75;
      byName.MIO.speed = MAX_SPEED * 0.35;
      race.droppedOil.push({ progress: playerProgress + 1500, x: -0.48, ttl: 20, owner: race.player });
      for (let i = 0; i < 26; i++) {
        race.particles.push({
          kind: 'smoke',
          x: 740 + Math.random() * 210,
          y: 648 + Math.random() * 26,
          vx: 60 + Math.random() * 90,
          vy: -30 - Math.random() * 60,
          life: 1.4, age: Math.random() * 0.5,
          size: 14 + Math.random() * 20,
          color: 'rgba(235,238,245,0.8)',
        });
      }
    }
    return;
  }
  if (name === 'finish') {
    const total = len * TOTAL_LAPS;
    race.phase = 'finished';
    race.time = 96.4;
    race.player.progress = total + 900;
    race.player.lap = TOTAL_LAPS;
    race.player.speed = MAX_SPEED * 0.7;
    race.player.x = 0;
    race.player.finished = true;
    race.player.finishTime = 96.4;
    const gaps = { MIO: -5200, PIP: -9800, ZARA: -14600, BO: -21300, NINA: -28100, KODA: -35400, RUE: -43800 };
    for (const [n, gap] of Object.entries(gaps)) {
      byName[n].progress = total + gap;
      byName[n].speed = MAX_SPEED * 0.9;
      byName[n].lap = TOTAL_LAPS;
      byName[n].x = (byName[n].index % 3 - 1) * 0.4;
    }
    race.results = buildResults(race);
    for (let i = 0; i < 150; i++) {
      race.particles.push({
        kind: 'confetti',
        x: 80 + Math.random() * (VIEW_W - 160),
        y: Math.random() * 430,
        vx: (Math.random() - 0.5) * 60,
        vy: 40 + Math.random() * 90,
        life: 3.2, age: Math.random() * 0.6,
        size: 7 + Math.random() * 9,
        color: ['#e63b2e', '#ffd23f', '#2e9be6', '#37b24d', '#f15bb5'][i % 5],
      });
    }
  }
}

if (shot) stageShot(shot);

// Fixed-step simulation (120 Hz) so driving feels identical at any refresh.
const STEP = 1 / 120;
let accumulator = 0;
let last = performance.now();

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (shot) {
    // Screenshot scenes hold their pose; only particles keep moving.
    updateParticles(race, dt);
  } else if (!race.paused && !race.showHelp) {
    accumulator += dt;
    while (accumulator >= STEP) {
      updateRace(race, input, STEP, audio);
      accumulator -= STEP;
    }
    if (race.phase !== 'racing') audio.engineOff();
  }
  renderRace(ctx, race, now / 1000);
  drawHud(ctx, race, now / 1000);
}
requestAnimationFrame(frame);

// A handle for headless smoke tests.
window.__kart = { race, resetRace };
