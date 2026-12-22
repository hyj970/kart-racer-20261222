// The Sunset Cup circuit: a closed loop of road segments with curves and
// hills, item boxes, oil patches, roadside scenery and a minimap outline.

import { SEGMENT_LENGTH, RUMBLE_LENGTH } from './config.js';

function lastY(segments) {
  return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y;
}

function addSegment(segments, curve, y) {
  const n = segments.length;
  segments.push({
    index: n,
    curve,
    p1: { world: { y: lastY(segments), z: n * SEGMENT_LENGTH }, camera: {}, screen: {} },
    p2: { world: { y, z: (n + 1) * SEGMENT_LENGTH }, camera: {}, screen: {} },
    sprites: [],
    boxes: [],
    oilPatch: null,
    color: Math.floor(n / RUMBLE_LENGTH) % 2,
    fog: 0,
    clip: 0,
    looped: false,
  });
}

function easeInOut(a, b, t) { return a + (b - a) * ((-Math.cos(t * Math.PI) / 2) + 0.5); }

function addRoad(segments, enter, hold, leave, curve, dy) {
  const startY = lastY(segments);
  const endY = startY + dy * SEGMENT_LENGTH;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n++) {
    addSegment(segments, easeInOut(0, curve, n / enter), easeInOut(startY, endY, n / total));
  }
  for (let n = 0; n < hold; n++) {
    addSegment(segments, curve, easeInOut(startY, endY, (enter + n) / total));
  }
  for (let n = 0; n < leave; n++) {
    addSegment(segments, easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
  }
}

// A small deterministic generator so scenery is identical every load.
function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildTrack() {
  const segments = [];
  // Start/finish straight under the grandstand, then a tour of the valley:
  // sweepers, a hill climb, a hairpin, an S-bend and the run home.
  addRoad(segments, 30, 40, 30, 0, 0);          // start straight
  addRoad(segments, 40, 40, 40, 2.2, 6);        // gentle right, rising
  addRoad(segments, 35, 35, 35, -3.4, 10);     // left sweeper up the hill
  addRoad(segments, 30, 30, 30, 0, 14);         // crest straight
  addRoad(segments, 45, 45, 45, 4.6, -18);      // fast downhill right
  addRoad(segments, 30, 30, 30, -2.0, -6);      // easing left
  addRoad(segments, 25, 35, 25, 6.2, 0);        // the hairpin
  addRoad(segments, 35, 35, 35, -4.2, 8);       // S-bend, first half
  addRoad(segments, 35, 35, 35, 4.2, 8);        // S-bend, second half
  addRoad(segments, 40, 40, 40, -2.6, -12);     // long left toward home
  addRoad(segments, 30, 30, 30, 1.6, -10);      // final kink
  // Close the loop: ease the height back to the start line's level.
  const remaining = -lastY(segments) / SEGMENT_LENGTH;
  addRoad(segments, 25, 25, 25, 0, remaining);

  const trackLength = segments.length * SEGMENT_LENGTH;

  decorateTrack(segments);
  placeItemBoxes(segments);
  placeOilPatches(segments);

  return {
    segments,
    trackLength,
    segmentCount: segments.length,
    minimap: buildMinimapOutline(segments),
  };
}

function decorateTrack(segments) {
  const rand = seededRandom(20261222);
  const total = segments.length;
  for (let i = 0; i < total; i++) {
    const seg = segments[i];
    // The grandstand and banners own the start straight.
    if (i < 14 || i > total - 10) continue;
    const roll = rand();
    if (roll < 0.30) {
      seg.sprites.push({ kind: rand() < 0.5 ? 'pine' : 'tree', offset: (1.6 + rand() * 2.6) * (rand() < 0.5 ? -1 : 1), scale: 0.8 + rand() * 0.7 });
    } else if (roll < 0.38) {
      seg.sprites.push({ kind: 'lamp', offset: (rand() < 0.5 ? -1.25 : 1.25), scale: 1 });
    } else if (roll < 0.44 && Math.abs(seg.curve) > 3.5) {
      // Chevron boards warn about the sharp corners, on the outside.
      seg.sprites.push({ kind: 'chevron', offset: seg.curve > 0 ? -1.35 : 1.35, scale: 1, flip: seg.curve < 0 });
    } else if (roll < 0.50) {
      seg.sprites.push({ kind: 'billboard', offset: (rand() < 0.5 ? -2.55 : 2.55), scale: 1, hue: Math.floor(rand() * 4) });
    }
    if (rand() < 0.10) {
      seg.sprites.push({ kind: 'tree', offset: (3.4 + rand() * 3) * (rand() < 0.5 ? -1 : 1), scale: 1.1 + rand() * 0.9 });
    }
  }
  // Hot-air balloons drift over the valley (drawn in the sky layer).
  segments.balloonSeed = 7;
}

function placeItemBoxes(segments) {
  // A row of three boxes roughly every 55 segments, never on the start grid.
  for (let i = 70; i < segments.length - 20; i += 55) {
    for (const x of [-0.62, 0, 0.62]) {
      segments[i].boxes.push({ x, taken: false, respawnAt: 0 });
    }
  }
}

function placeOilPatches(segments) {
  // A few pre-existing slicks to dodge (or shield through) on the racing line.
  const spots = [0.22, 0.47, 0.71, 0.88];
  for (const frac of spots) {
    const i = Math.floor(segments.length * frac);
    segments[i].oilPatch = { x: (frac * 10 % 1) * 1.2 - 0.6, fromPlayer: false };
  }
}

export function findSegment(track, z) {
  const n = track.segments.length;
  const idx = Math.floor(z / SEGMENT_LENGTH) % n;
  return track.segments[(idx + n) % n];
}

// Integrate the curves into a closed outline for the minimap. The heading
// change per segment is tuned so the loop roughly closes, then the points
// are normalised into a 0..1 box.
function buildMinimapOutline(segments) {
  let heading = -Math.PI / 2;
  let x = 0;
  let y = 0;
  const pts = [{ x, y }];
  // Scale the curve integral so the heading turns exactly once around.
  const totalCurve = segments.reduce((sum, seg) => sum + seg.curve, 0);
  const turnPerCurve = totalCurve > 1 ? (Math.PI * 2) / totalCurve : 0.00135;
  for (const seg of segments) {
    heading += seg.curve * turnPerCurve;
    x += Math.cos(heading);
    y += Math.sin(heading);
    pts.push({ x, y });
  }
  // Spread the closure error evenly so the outline is a proper loop.
  const end = pts[pts.length - 1];
  for (let i = 0; i < pts.length; i++) {
    const t = i / (pts.length - 1);
    pts[i].x -= end.x * t;
    pts[i].y -= end.y * t;
  }
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  const w = Math.max(1, maxX - minX);
  const h = Math.max(1, maxY - minY);
  const scale = 1 / Math.max(w, h);
  const padX = (1 - w * scale) / 2;
  const padY = (1 - h * scale) / 2;
  return pts.map((p) => ({ x: padX + (p.x - minX) * scale, y: padY + (p.y - minY) * scale }));
}

export function increaseZ(z, dz, trackLength) {
  let result = z + dz;
  while (result >= trackLength) result -= trackLength;
  while (result < 0) result += trackLength;
  return result;
}
