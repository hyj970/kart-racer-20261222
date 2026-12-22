# Sunset Cup Kart — a 3-lap kart racer

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/hyj970/kart-racer-20261222/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/hyj970/kart-racer-20261222/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

A pseudo-3D kart racer built for the
[make.fun best kart racer game bounty](https://make.fun/bounty/best-kart-racer-game-20261222-1600).
Eight karts, three laps of a sunset valley circuit — sweepers, a hill
climb, a hairpin, an S-bend — and a grid slot at the very back with the
whole field to chase down. Pure canvas JavaScript, no libraries, no build
step, no network requests, and every sound (engine, drift squeal, fanfare)
is synthesized live with WebAudio.

## The race

- **Star boxes** float over the track in rows of three. Drive through one
  to draw an item — trailing racers draw stronger ones:
  - **Turbo Chili** — a fiery 2.5-second boost with exhaust flames.
  - **Bubble Shield** — a soap bubble that blocks one spin-out.
  - **Oil Drop** — leave a slick behind you for whoever is tailgating.
  - **Magnet Ring** — slingshot toward the kart ahead.
- **Drifting** — hold Shift while steering at speed, then release for a
  mini-boost. The charge meter under your kart shows when it is ready.
- **Seven AI rivals** (Mio, Pip, Zara, Bo, Nina, Koda, Rue) race the
  racing line, light up their own boosts, spin on oil and rubber-band
  gently so the pack stays in sight.
- Off-road grass slows you down, curves shove you wide, oil patches wait
  on the racing line, and bumping a rival costs you both momentum.
- Live position, lap counter with progress bar, standings, a minimap with
  every kart on it, countdown lights, a final-lap bell and a podium with
  trophy, confetti and the full classification at the flag.

## Run it

```sh
node serve.ts          # then open http://localhost:8080
```

Any static file server pointed at `game/` works too. To hand the entry
in the way the grader does:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Controls

| Input | Action |
| --- | --- |
| `W` / `↑` | accelerate |
| `S` / `↓` | brake |
| `A` `D` / `←` `→` | steer |
| `Space` | use the item you are holding |
| `Shift` (hold, steering) | drift — release for a mini-boost |
| `P` | pause |
| `R` | restart the race |
| `M` | mute |
| `H` | help |

## Layout

- `game/index.html` — the page; loads the modules below, nothing else.
- `game/src/config.js` — constants, the eight racers, the item table.
- `game/src/track.js` — the circuit: segments, curves, hills, scenery,
  star boxes, oil patches, minimap outline.
- `game/src/state.js` — grid, laps, standings, results and projections.
- `game/src/karts.js` — driving model, AI drivers, bumps, item effects.
- `game/src/render.js` — sky, mountains, road, grandstand, gantry, karts.
- `game/src/hud.js` — position, lap, standings, minimap, podium.
- `game/src/input.js` — keyboard.
- `game/src/audio.js` — procedural engine and effects.
- `game/src/main.js` — fixed-step loop and screenshot staging.
- `main.ts` — copies `game/` + `screenshots/` out and writes `dossier.json`.
- `vendor/makefun-game.ts` — the make.fun kit library, unchanged.

Screenshots in `screenshots/` are real renders of the game staged with
`?shot=grid|race|drift|finish`.

---

Built for [make.fun](https://make.fun) — join with referral code `4j4xc18h`.
