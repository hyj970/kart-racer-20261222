// Driving model: player physics (steering, drift, off-road), the seven AI
// drivers, kart-to-kart bumps, item boxes, oil slicks and item effects.

import { MAX_SPEED, CENTRIFUGAL, ITEM_IDS, TOTAL_LAPS } from './config.js';
import { findSegment, increaseZ } from './track.js';
import { announce, toast, buildResults, raceDistance } from './state.js';

const ACCEL = MAX_SPEED / 4.2;
const BRAKE = -MAX_SPEED * 0.9;
const DECEL = -MAX_SPEED / 6;
const OFFROAD_LIMIT = MAX_SPEED / 3.2;
const OFFROAD_DECEL = -MAX_SPEED / 1.4;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function overlap(x1, w1, x2, w2) { return Math.abs(x1 - x2) < (w1 + w2) / 2; }

export function zOf(race, racer) {
  const len = race.track.trackLength;
  return ((racer.progress % len) + len) % len;
}

function spawnParticles(race, kind, x, y, count, color) {
  for (let i = 0; i < count; i++) {
    race.particles.push({
      kind,
      x: x + (Math.random() - 0.5) * 60,
      y: y + (Math.random() - 0.5) * 18,
      vx: (Math.random() - 0.5) * 130,
      vy: -40 - Math.random() * 110,
      life: 0.5 + Math.random() * 0.7,
      age: 0,
      size: 5 + Math.random() * 13,
      color,
    });
  }
  if (race.particles.length > 420) race.particles.splice(0, race.particles.length - 420);
}

export function updateParticles(race, dt) {
  for (const p of race.particles) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += (p.kind === 'confetti' ? 260 : -30) * dt;
    if (p.kind === 'confetti') p.vx *= 0.99;
  }
  race.particles = race.particles.filter((p) => p.age < p.life);
}

function spinOut(race, racer, audio) {
  if (racer.shieldTimer > 0) {
    racer.shieldTimer = 0;
    if (racer.isPlayer) toast(race, 'Bubble Shield blocked the spin!');
    return;
  }
  racer.spinTimer = 1.15;
  racer.speed *= 0.32;
  if (racer.isPlayer) {
    race.cameraShake = 0.55;
    toast(race, 'You spun out!');
    audio?.spin();
  }
}

export function updateRace(race, input, dt, audio) {
  const { track, player } = race;
  updateParticles(race, dt);

  if (race.phase === 'countdown') {
    race.countdown -= dt;
    const shown = Math.ceil(race.countdown - 0.6);
    if (shown !== race.lastCountShown && shown >= 1 && shown <= 3) {
      race.lastCountShown = shown;
      audio?.countBeep(false);
    }
    if (race.countdown <= 0.6) {
      race.phase = 'racing';
      announce(race, 'GO!', 1.1);
      audio?.countBeep(true);
    }
    return;
  }
  if (race.phase !== 'racing') return;

  race.time += dt;
  const playerSegment = findSegment(track, zOf(race, player));
  const speedPercent = player.speed / MAX_SPEED;
  const dx = dt * 2.05 * speedPercent;

  // --- player steering & drift -------------------------------------------
  const steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  race.steerVisual += (steer - race.steerVisual) * Math.min(1, dt * 9);
  const wantsDrift = input.drift && steer !== 0 && player.speed > MAX_SPEED * 0.52 && player.spinTimer <= 0;
  if (wantsDrift) {
    race.drifting = true;
    race.driftCharge = Math.min(1.6, race.driftCharge + dt);
    player.x += steer * dx * 1.55;
    spawnParticles(race, 'smoke', 640 + steer * -70, 655, 2, 'rgba(235,238,245,0.75)');
    audio?.drift(true);
  } else {
    if (race.drifting && race.driftCharge > 0.45) {
      player.boostTimer = Math.max(player.boostTimer, 0.55 + race.driftCharge * 0.55);
      toast(race, 'Drift boost!');
      audio?.boost();
    }
    race.drifting = false;
    race.driftCharge = 0;
    player.x += steer * dx;
    audio?.drift(false);
  }
  // Curves shove the kart toward the outside.
  player.x -= dx * speedPercent * playerSegment.curve * CENTRIFUGAL;

  // --- player speed --------------------------------------------------------
  const boosting = player.boostTimer > 0;
  const topSpeed = boosting ? MAX_SPEED * 1.42 : MAX_SPEED;
  if (player.spinTimer > 0) {
    player.spinTimer -= dt;
    player.speed = Math.max(0, player.speed + DECEL * 2.2 * dt);
  } else if (input.up) {
    player.speed += ACCEL * (boosting ? 1.7 : 1) * dt;
  } else if (input.down) {
    player.speed += BRAKE * dt;
  } else {
    player.speed += DECEL * dt;
  }
  const offRoad = Math.abs(player.x) > 1;
  if (offRoad && player.speed > OFFROAD_LIMIT) {
    player.speed += OFFROAD_DECEL * dt;
    if (player.speed > 900) spawnParticles(race, 'dust', 640, 668, 2, 'rgba(150,180,110,0.8)');
  }
  player.speed = clamp(player.speed, 0, topSpeed);
  player.x = clamp(player.x, -2.35, 2.35);
  if (boosting) {
    player.boostTimer -= dt;
    spawnParticles(race, 'flame', 640, 662, 3, Math.random() < 0.5 ? '#ff922b' : '#ffd43b');
  }
  if (player.shieldTimer > 0) player.shieldTimer -= dt;

  const startProgress = player.progress;
  player.progress += player.speed * dt;
  checkLapCrossing(race, player, startProgress, audio);
  race.skyOffset += playerSegment.curve * speedPercent * dt * 0.55;
  race.hillOffset += playerSegment.curve * speedPercent * dt * 1.15;

  collectItemBox(race, playerSegment, audio);
  checkOilHazards(race, player, audio);

  // --- AI drivers ----------------------------------------------------------
  for (const ai of race.racers) {
    if (ai.isPlayer) continue;
    updateAiDriver(race, ai, dt, audio);
  }

  // --- bumps ---------------------------------------------------------------
  for (const ai of race.racers) {
    if (ai.isPlayer) continue;
    const gap = ai.progress - player.progress;
    if (Math.abs(gap) < 340 && overlap(player.x, 0.52, ai.x, 0.52)) {
      if (gap > 0 && player.speed > ai.speed) {
        player.speed = ai.speed * 0.94;
        race.cameraShake = Math.max(race.cameraShake, 0.22);
        audio?.bump();
      }
      player.x += (player.x < ai.x ? -1 : 1) * dt * 1.4;
    }
  }

  // Dropped oil ages out.
  for (const oil of race.droppedOil) oil.ttl -= dt;
  race.droppedOil = race.droppedOil.filter((o) => o.ttl > 0);

  if (race.cameraShake > 0) race.cameraShake = Math.max(0, race.cameraShake - dt * 1.6);
  audio?.engine(speedPercent, boosting);
}

function checkLapCrossing(race, racer, before, audio) {
  const len = race.track.trackLength;
  const total = raceDistance(race.track);
  if (racer.finished) return;
  const lapBefore = Math.floor(Math.max(0, before) / len);
  const lapAfter = Math.floor(Math.max(0, racer.progress) / len);
  racer.lap = Math.min(TOTAL_LAPS, lapAfter + 1);
  if (racer.progress >= total) {
    racer.finished = true;
    racer.finishTime = race.time;
    if (racer.isPlayer) {
      race.phase = 'finished';
      race.results = buildResults(race);
      const place = race.results.findIndex((r) => r.racer.isPlayer) + 1;
      announce(race, place === 1 ? 'YOU WIN THE SUNSET CUP!' : `FINISHED ${ordinal(place)}`, 4);
      for (let i = 0; i < 130; i++) {
        spawnParticles(race, 'confetti', 200 + Math.random() * 880, -20 - Math.random() * 160, 1,
          ['#e63b2e', '#ffd23f', '#2e9be6', '#37b24d', '#f15bb5'][i % 5]);
      }
      audio?.fanfare(place === 1);
    }
    return;
  }
  if (racer.isPlayer && lapAfter > lapBefore && racer.progress > 0) {
    if (racer.lap === TOTAL_LAPS) {
      announce(race, 'FINAL LAP!', 2.0);
      audio?.lapBell();
    } else if (racer.lap > 1) {
      announce(race, `LAP ${racer.lap} / ${TOTAL_LAPS}`, 1.8);
      audio?.lapBell();
    }
  }
}

export function ordinal(n) {
  return ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][n - 1] || `${n}th`;
}

function updateAiDriver(race, ai, dt, audio) {
  const { track, player } = race;
  const seg = findSegment(track, zOf(race, ai));
  if (ai.spinTimer > 0) {
    ai.spinTimer -= dt;
    ai.speed = Math.max(1200, ai.speed - MAX_SPEED * 0.8 * dt);
  } else {
    // Skill sets the pace; a gentle rubber band keeps the pack in sight.
    const gapToPlayer = ai.progress - player.progress;
    let target = MAX_SPEED * ai.skill;
    if (gapToPlayer > 26000) target *= 0.94;
    if (gapToPlayer < -26000) target *= 1.045;
    if (Math.abs(seg.curve) > 4.5) target *= 0.88;
    if (ai.boostTimer > 0) { target *= 1.3; ai.boostTimer -= dt; }
    const rate = ai.speed < target ? ACCEL * 0.82 : BRAKE * 0.55;
    ai.speed = clamp(ai.speed + rate * dt, 0, MAX_SPEED * 1.35);
    // Racing line: hug the inside, plus a personal lane and a slow wobble.
    const lineX = clamp(-seg.curve * 0.085 + ai.laneBias + Math.sin(race.time * 0.35 + ai.wobblePhase) * 0.16, -0.78, 0.78);
    ai.x += clamp(lineX - ai.x, -dt * 0.85, dt * 0.85);
  }
  if (ai.shieldTimer > 0) ai.shieldTimer -= dt;
  const before = ai.progress;
  ai.progress += ai.speed * dt;
  checkLapCrossing(race, ai, before, audio);
  checkOilHazards(race, ai, audio);
  // AI karts occasionally grab a chili and light it up.
  if (Math.random() < dt * 0.008 && ai.boostTimer <= 0 && race.time > 6) {
    ai.boostTimer = 1.6;
  }
}

function collectItemBox(race, segment, audio) {
  const { player } = race;
  for (const box of segment.boxes) {
    if (box.taken) {
      if (race.time >= box.respawnAt) box.taken = false;
      continue;
    }
    if (!race.playerItem && overlap(player.x, 0.55, box.x, 0.42)) {
      box.taken = true;
      box.respawnAt = race.time + 9;
      // Trailing racers draw stronger items.
      const behind = race.racers.filter((r) => r.progress > player.progress).length;
      const pool = behind >= 5 ? ['chili', 'magnet', 'chili', 'bubble']
        : behind >= 2 ? ITEM_IDS
        : ['bubble', 'oil', 'chili'];
      race.playerItem = pool[Math.floor(Math.random() * pool.length)];
      toast(race, `Got: ${itemName(race.playerItem)} — Space to use`);
      spawnParticles(race, 'sparkle', 640, 600, 16, '#ffe066');
      audio?.pickup();
    }
  }
}

function itemName(id) {
  return { chili: 'Turbo Chili', bubble: 'Bubble Shield', oil: 'Oil Drop', magnet: 'Magnet Ring' }[id] || id;
}

function checkOilHazards(race, racer, audio) {
  if (racer.spinTimer > 0 || race.phase !== 'racing') return;
  const seg = findSegment(race.track, zOf(race, racer));
  if (seg.oilPatch && overlap(racer.x, 0.5, seg.oilPatch.x, 0.55)) {
    // Only once per pass: remember which patch last caught this racer.
    if (racer.lastOilSegment !== seg.index) {
      racer.lastOilSegment = seg.index;
      spinOut(race, racer, audio);
    }
    return;
  }
  for (const oil of race.droppedOil) {
    if (oil.owner === racer) continue;
    if (Math.abs(racer.progress - oil.progress) < 260 && overlap(racer.x, 0.5, oil.x, 0.55)) {
      oil.ttl = 0;
      if (!racer.isPlayer) toast(race, `${racer.name} hit your oil!`);
      spinOut(race, racer, audio);
      return;
    }
  }
}

export function usePlayerItem(race, audio) {
  const { player } = race;
  if (!race.playerItem || race.phase !== 'racing') return;
  const item = race.playerItem;
  race.playerItem = null;
  if (item === 'chili') {
    player.boostTimer = Math.max(player.boostTimer, 2.5);
    toast(race, 'Turbo Chili!');
    audio?.boost();
  } else if (item === 'bubble') {
    player.shieldTimer = 9;
    toast(race, 'Bubble Shield up');
    audio?.shield();
  } else if (item === 'oil') {
    race.droppedOil.push({ progress: player.progress - 500, x: player.x, ttl: 26, owner: player });
    toast(race, 'Oil dropped behind you');
    audio?.drop();
  } else if (item === 'magnet') {
    // Slingshot: boost, and tug the kart toward the rival ahead.
    const ahead = race.racers
      .filter((r) => !r.isPlayer && r.progress > player.progress)
      .sort((a, b) => a.progress - b.progress)[0];
    player.boostTimer = Math.max(player.boostTimer, 2.1);
    if (ahead && ahead.progress - player.progress < 24000) {
      player.x += clamp(ahead.x - player.x, -0.5, 0.5);
      toast(race, `Magnet Ring — reeling in ${ahead.name}!`);
    } else {
      toast(race, 'Magnet Ring boost!');
    }
    spawnParticles(race, 'sparkle', 640, 610, 22, '#d0bfff');
    audio?.magnet();
  }
}

export { increaseZ };
