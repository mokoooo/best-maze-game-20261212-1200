// Lumen Hollow — every tunable number in one place: screen, levels, speeds, colours.
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const HUD_H = 62;
export const TILE = 46;              // world pixels per maze tile (walls and corridors alike)
export const PLAYER_RADIUS = 14;
export const PLAYER_SPEED = 196;     // world pixels per second
export const SPRINT_MULT = 1.45;
export const LANTERN_RADIUS = 252;   // how far the lantern light reaches, world pixels
export const REVEAL_CELLS = 2.6;     // minimap reveal radius, in maze cells
export const WISP_PENALTY_SECONDS = 5;
export const SHARD_POINTS = 100;

// Five seeded depths. Each is bigger, has more keys to hunt and more wisps
// patrolling it, and braids in more loops so a wrong turn is a choice, not a trap.
export const LEVELS = [
  { name: 'The Moss Steps',    cellsWide: 13, cellsHigh: 9,  keys: 1, wisps: 1, shards: 6,  braid: 0.05, seed: 12071 },
  { name: 'The Drowned Arcade', cellsWide: 17, cellsHigh: 11, keys: 2, wisps: 2, shards: 8,  braid: 0.08, seed: 48133 },
  { name: 'The Ember Vaults',  cellsWide: 21, cellsHigh: 13, keys: 2, wisps: 3, shards: 10, braid: 0.10, seed: 90217 },
  { name: 'The Hollow Choir',  cellsWide: 25, cellsHigh: 15, keys: 3, wisps: 4, shards: 12, braid: 0.12, seed: 37751 },
  { name: 'The Sunken Crown',  cellsWide: 29, cellsHigh: 17, keys: 3, wisps: 5, shards: 14, braid: 0.14, seed: 65599 },
];

export const PALETTE = {
  ink: '#0a1220',
  deep: '#0d1a2b',
  panel: 'rgba(10, 22, 38, 0.88)',
  panelEdge: 'rgba(148, 196, 220, 0.35)',
  parchment: '#e8dcc0',
  gold: '#f2c14e',
  goldBright: '#ffe29a',
  cyan: '#5fe3d0',
  violet: '#b388ff',
  coral: '#ff7a66',
  text: '#eef4f2',
  muted: '#9db8c4',
};

export function formatTime(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  const tenths = Math.floor((seconds - whole) * 10);
  return `${minutes}:${String(rest).padStart(2, '0')}.${tenths}`;
}
