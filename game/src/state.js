// Race state: the grid, laps, rankings, timers and the finish order.

import { RACERS, TOTAL_LAPS } from './config.js';
import { buildTrack } from './track.js';

export function createRace() {
  const track = buildTrack();
  const racers = RACERS.map((def, i) => ({
    ...def,
    index: i,
    // Grid slots: two columns, staggered rows, player at the back-left.
    progress: 0,
    x: 0,
    speed: 0,
    lap: 1,
    finished: false,
    finishTime: null,
    spinTimer: 0,
    boostTimer: 0,
    shieldTimer: 0,
    wobblePhase: i * 1.7,
    laneBias: (i % 3 - 1) * 0.34,
  }));
  const race = {
    track,
    racers,
    player: racers[0],
    phase: 'countdown',        // countdown | racing | finished
    countdown: 3.6,            // seconds until GO (shows 3, 2, 1)
    time: 0,                   // race clock, starts at GO
    paused: false,
    showHelp: false,
    banner: null,              // { text, until } centre-screen announcements
    particles: [],
    droppedOil: [],            // { progress, x, ttl }
    playerItem: null,
    driftCharge: 0,
    drifting: false,
    steerVisual: 0,
    skyOffset: 0,
    hillOffset: 0,
    cameraShake: 0,
    results: null,
    message: null,             // { text, until } small toast above the HUD
  };
  placeOnGrid(race);
  return race;
}

export function placeOnGrid(race) {
  // Player starts 8th: the whole field is ahead to chase down.
  const order = [1, 2, 3, 4, 5, 6, 7, 0];
  order.forEach((racerIndex, slot) => {
    const racer = race.racers[racerIndex];
    const row = Math.floor(slot / 2);
    const col = slot % 2;
    racer.progress = -row * 1500 - 200 - (racer.isPlayer ? 260 : 0);
    racer.x = col === 0 ? -0.42 : 0.42;
    racer.speed = 0;
    racer.lap = 1;
    racer.finished = false;
    racer.finishTime = null;
    racer.spinTimer = 0;
    racer.boostTimer = 0;
    racer.shieldTimer = 0;
  });
}

export function resetRace(race) {
  const fresh = createRace();
  Object.assign(race, fresh);
  return race;
}

export function raceDistance(track) {
  return track.trackLength * TOTAL_LAPS;
}

// Live standings, best first. Finished racers sort by finish time, the rest
// by distance covered.
export function standings(race) {
  return [...race.racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
}

export function playerPosition(race) {
  return standings(race).indexOf(race.player) + 1;
}

export function announce(race, text, seconds = 2.2) {
  race.banner = { text, until: race.time + seconds };
}

export function toast(race, text, seconds = 2.6) {
  race.message = { text, until: performance.now() / 1000 + seconds };
}

export function formatTime(seconds) {
  if (seconds == null || !isFinite(seconds)) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

// When the player crosses the line for the last time, freeze the results:
// AI karts still running get a projected finish from their current pace.
export function buildResults(race) {
  const total = raceDistance(race.track);
  const rows = race.racers.map((racer) => {
    let time = racer.finishTime;
    let projected = false;
    if (time == null) {
      const remaining = Math.max(0, total - racer.progress);
      const pace = Math.max(2500, racer.speed || 7000);
      time = race.time + remaining / pace;
      projected = true;
    }
    return { racer, time, projected };
  }).sort((a, b) => a.time - b.time);
  const winnerTime = rows[0].time;
  for (const row of rows) row.gap = row.time - winnerTime;
  return rows;
}
