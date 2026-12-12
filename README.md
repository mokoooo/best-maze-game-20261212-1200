[![make.fun](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/c/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/mokoooo/best-maze-game-20261212-1200/rank.svg)](https://make.fun/c/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/mokoooo/best-maze-game-20261212-1200/reward.svg)](https://make.fun/c/best-maze-game-20261212-1200)

# Lumen Hollow

A complete, original lantern-maze game that runs offline in a desktop browser
from static files — no build step, no network request, no library. You are the
lantern keeper of five drowned depths: find every brass key hidden in the
dark, watch the parchment map fill in as you explore, dodge the violet wisps
that hunt your light, and reach the gold exit gate — every run timed and
step-counted against its par.

## Play

Serve `game/` and open it, for example:

```sh
node serve.ts
# open http://localhost:8080
```

- **Walk:** WASD or arrow keys — **Shift** to hurry
- **Mouse:** click any corridor and the keeper walks the dotted route there;
  any movement key takes back control instantly
- **Pause:** P or Esc — **Restart depth:** R — **Mute:** M
- **Start / descend:** Enter, Space, or click the gold button

## What is in the game

- Five seeded depths that grow from 13×9 to 29×17 cells, each with more brass
  keys to hunt (1 → 3), more patrolling wisps (1 → 5), more ember shards, and
  more braided loops so a wrong turn is a choice with a cost, not a trap.
- The exit gate is always marked — on screen with an EXIT sign and keyholes
  showing the price, and as a gold star on the map. The hunt is the keys,
  hidden in far dead ends; the gate only opens when every key is yours.
- A parchment minimap that **fills in as you explore** (with an explored %),
  marking you, the exit, and any keys or shards you have actually seen.
- Every run is **timed and counted**: clock, step count, par time, shards,
  score, time bonus, a full-run total and a keeper grade (S/A/B/C), plus a
  remembered best run.
- Wisps drift until you are close, then hunt; a touch snuffs your lantern,
  costs +5 seconds, and sends you back to the last lantern post you lit.
- Feel: a swinging lantern with real darkness beyond its light, sliding wall
  collision, dotted click-to-walk routes, particles on every pickup, and
  synthesized WebAudio (steps, chimes, key arpeggio, gate unlock, ambient pad).
- All art is drawn in code; there are no image or audio files.

## Layout

- `game/index.html` — the page, one canvas
- `game/src/config.js` — screen, the five depths, speeds, palette
- `game/src/rng.js` — seeded random numbers, so every player races the same mazes
- `game/src/maze.js` — maze carving, braiding, key/exit placement, BFS routes
- `game/src/world.js` — keeper, wisps, pickups, explored map, rules
- `game/src/render.js` — corridors, lantern light, HUD, filling map, screens
- `game/src/input.js` — keyboard and mouse state
- `game/src/audio.js` — procedural WebAudio sounds and ambient pad
- `game/src/main.js` — game loop and state machine
- `main.ts` — the make.fun hand-in program (Node 22, standard library only)
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

## Screenshots

The four images in `screenshots/` are real renders of this game's own code in
a browser, staged with `?scene=cover|title|key|clear`.

## License

MIT — see `LICENSE`.
