// Sunset Cup Kart — shared constants, the eight racers and the item table.
// Everything is original: names, colours and items were invented for this game.

export const VIEW_W = 1280;
export const VIEW_H = 720;

export const SEGMENT_LENGTH = 200;      // world units per road segment
export const RUMBLE_LENGTH = 3;         // segments per red/white rumble stripe
export const ROAD_WIDTH = 2100;         // half-width of the asphalt, world units
export const LANES = 3;
export const CAMERA_HEIGHT = 1150;
export const CAMERA_DEPTH = 0.84;       // 1 / tan(fieldOfView / 2)
export const PLAYER_Z = CAMERA_HEIGHT * CAMERA_DEPTH;
export const DRAW_DISTANCE = 150;       // segments drawn ahead of the camera
export const FOG_DENSITY = 4.2;
export const MAX_SPEED = 11800;         // world units per second, flat out
export const TOTAL_LAPS = 3;
export const CENTRIFUGAL = 0.31;        // how hard curves push the kart outward

export const RACERS = [
  { name: 'YOU',   body: '#e63b2e', trim: '#ffd23f', helmet: '#ffffff', skill: 1.0,  isPlayer: true },
  { name: 'MIO',   body: '#2e9be6', trim: '#ffffff', helmet: '#123a5c', skill: 0.965 },
  { name: 'PIP',   body: '#37b24d', trim: '#fff3bf', helmet: '#e63b2e', skill: 0.945 },
  { name: 'ZARA',  body: '#9b5de5', trim: '#f15bb5', helmet: '#2b1055', skill: 0.93 },
  { name: 'BO',    body: '#f59f00', trim: '#5c3d05', helmet: '#ffffff', skill: 0.915 },
  { name: 'NINA',  body: '#f15bb5', trim: '#ffffff', helmet: '#7a1f4d', skill: 0.9 },
  { name: 'KODA',  body: '#12b5a5', trim: '#07332f', helmet: '#ffd23f', skill: 0.885 },
  { name: 'RUE',   body: '#5c6b7a', trim: '#ffd23f', helmet: '#1c2733', skill: 0.87 },
];

// The four pickups that live in the glowing item boxes.
export const ITEMS = {
  chili:  { id: 'chili',  name: 'Turbo Chili',   blurb: 'A fiery 2.5s boost',        color: '#e63b2e' },
  bubble: { id: 'bubble', name: 'Bubble Shield', blurb: 'Blocks one spin-out',       color: '#4dabf7' },
  oil:    { id: 'oil',    name: 'Oil Drop',      blurb: 'Drop a slick behind you',   color: '#343a40' },
  magnet: { id: 'magnet', name: 'Magnet Ring',   blurb: 'Slingshot past the kart ahead', color: '#9b5de5' },
};
export const ITEM_IDS = Object.keys(ITEMS);

export const KEYS_HELP = [
  ['W / Up', 'accelerate'],
  ['S / Down', 'brake'],
  ['A D / Left Right', 'steer'],
  ['Space', 'use the item you are holding'],
  ['Shift (hold, steering)', 'drift — release for a mini-boost'],
  ['P', 'pause'],
  ['R', 'restart the race'],
  ['M', 'mute'],
  ['H', 'this help'],
];
