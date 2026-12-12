// Maze generation and route-finding: a seeded recursive backtracker, a little
// braiding to open loops, far-apart placement of keys and the exit gate, and
// breadth-first search for distances, par times and click-to-walk routes.
import { makeRng, rngInt, shuffled } from './rng.js';

export const DIRS = [
  { dx: 0, dy: -1, wall: 'north', opposite: 'south' },
  { dx: 1, dy: 0, wall: 'east', opposite: 'west' },
  { dx: 0, dy: 1, wall: 'south', opposite: 'north' },
  { dx: -1, dy: 0, wall: 'west', opposite: 'east' },
];

export function cellKey(x, y) {
  return `${x},${y}`;
}

export function generateMaze(level) {
  const { cellsWide: w, cellsHigh: h } = level;
  const rng = makeRng(level.seed);
  const cells = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      cells.push({ x, y, visited: false, walls: { north: true, east: true, south: true, west: true } });
    }
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? null : cells[y * w + x]);

  // Recursive backtracker, iterative so big mazes cannot overflow the stack.
  const start = { x: 0, y: h - 1 };
  const stack = [at(start.x, start.y)];
  stack[0].visited = true;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = DIRS
      .map((dir) => ({ dir, next: at(current.x + dir.dx, current.y + dir.dy) }))
      .filter((option) => option.next && !option.next.visited);
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const { dir, next } = options[rngInt(rng, options.length)];
    current.walls[dir.wall] = false;
    next.walls[dir.opposite] = false;
    next.visited = true;
    stack.push(next);
  }

  // Braiding: knock through a few extra walls so dead ends become loops and a
  // chased player can break line of sight instead of being cornered.
  for (const cell of cells) {
    for (const dir of DIRS) {
      const next = at(cell.x + dir.dx, cell.y + dir.dy);
      if (next && cell.walls[dir.wall] && rng() < level.braid) {
        cell.walls[dir.wall] = false;
        next.walls[dir.opposite] = false;
      }
    }
  }

  const distances = bfsDistances(cells, w, h, start);
  const farthest = (pool) => pool.reduce((best, cell) =>
    (distances.get(cellKey(cell.x, cell.y)) > distances.get(cellKey(best.x, best.y)) ? cell : best), pool[0]);

  // The exit gate sits at the far end of the longest walk from the entrance.
  const exitCell = farthest(cells);
  const exit = { x: exitCell.x, y: exitCell.y };

  // Keys hide in dead ends far from the start and far from each other, so the
  // route to the gate is never the whole story.
  const deadEnds = cells.filter((cell) =>
    Object.values(cell.walls).filter(Boolean).length === 3 &&
    !(cell.x === start.x && cell.y === start.y) &&
    !(cell.x === exit.x && cell.y === exit.y));
  const keySpots = [];
  const keyPool = shuffled(rng, deadEnds.length >= level.keys ? deadEnds : cells);
  for (const candidate of keyPool) {
    if (keySpots.length >= level.keys) break;
    const farFromStart = distances.get(cellKey(candidate.x, candidate.y)) >= (w + h) * 0.55;
    const farFromKeys = keySpots.every((spot) =>
      Math.abs(spot.x - candidate.x) + Math.abs(spot.y - candidate.y) >= Math.floor(w / 3));
    const notExit = !(candidate.x === exit.x && candidate.y === exit.y);
    const notStart = !(candidate.x === start.x && candidate.y === start.y);
    if (farFromStart && farFromKeys && notExit && notStart) keySpots.push({ x: candidate.x, y: candidate.y });
  }
  while (keySpots.length < level.keys) {
    const spare = farthest(cells.filter((cell) =>
      !(cell.x === exit.x && cell.y === exit.y) &&
      !keySpots.some((spot) => spot.x === cell.x && spot.y === cell.y)));
    keySpots.push({ x: spare.x, y: spare.y });
  }

  // Ember shards reward detours; lantern posts are checkpoints on long corridors.
  const taken = new Set([cellKey(start.x, start.y), cellKey(exit.x, exit.y),
    ...keySpots.map((spot) => cellKey(spot.x, spot.y))]);
  const freeCells = shuffled(rng, cells.filter((cell) => !taken.has(cellKey(cell.x, cell.y))));
  const shards = freeCells.slice(0, level.shards).map((cell) => ({ x: cell.x, y: cell.y, taken: false }));
  const lanterns = freeCells.slice(level.shards, level.shards + 3)
    .filter((cell) => distances.get(cellKey(cell.x, cell.y)) > (w + h) * 0.4)
    .map((cell) => ({ x: cell.x, y: cell.y, lit: false }));

  const solution = bfsPath(cells, w, h, start, exit);
  return {
    cells, cellsWide: w, cellsHigh: h, start, exit,
    keys: keySpots.map((spot) => ({ ...spot, taken: false })),
    shards, lanterns,
    parSeconds: Math.round(solution.length * 1.15 + level.keys * 14),
    solutionLength: solution.length,
  };
}

export function neighboursOf(cells, w, h, cell) {
  const result = [];
  for (const dir of DIRS) {
    if (cell.walls[dir.wall]) continue;
    const nx = cell.x + dir.dx;
    const ny = cell.y + dir.dy;
    if (nx >= 0 && ny >= 0 && nx < w && ny < h) result.push(cells[ny * w + nx]);
  }
  return result;
}

export function bfsDistances(cells, w, h, from) {
  const distances = new Map([[cellKey(from.x, from.y), 0]]);
  const queue = [cells[from.y * w + from.x]];
  while (queue.length > 0) {
    const cell = queue.shift();
    const here = distances.get(cellKey(cell.x, cell.y));
    for (const next of neighboursOf(cells, w, h, cell)) {
      const key = cellKey(next.x, next.y);
      if (!distances.has(key)) {
        distances.set(key, here + 1);
        queue.push(next);
      }
    }
  }
  return distances;
}

export function bfsPath(cells, w, h, from, to) {
  const cameFrom = new Map([[cellKey(from.x, from.y), null]]);
  const queue = [cells[from.y * w + from.x]];
  while (queue.length > 0) {
    const cell = queue.shift();
    if (cell.x === to.x && cell.y === to.y) break;
    for (const next of neighboursOf(cells, w, h, cell)) {
      const key = cellKey(next.x, next.y);
      if (!cameFrom.has(key)) {
        cameFrom.set(key, cell);
        queue.push(next);
      }
    }
  }
  if (!cameFrom.has(cellKey(to.x, to.y))) return [];
  const path = [];
  let cursor = cells[to.y * w + to.x];
  while (cursor) {
    path.unshift({ x: cursor.x, y: cursor.y });
    cursor = cameFrom.get(cellKey(cursor.x, cursor.y));
  }
  return path;
}

// The tile grid the renderer and collision use: odd tiles are cell floors,
// even tiles are walls unless a carved passage joins the cells either side.
export function buildTileGrid(maze) {
  const tilesWide = maze.cellsWide * 2 + 1;
  const tilesHigh = maze.cellsHigh * 2 + 1;
  const solid = new Uint8Array(tilesWide * tilesHigh).fill(1);
  for (const cell of maze.cells) {
    solid[(cell.y * 2 + 1) * tilesWide + (cell.x * 2 + 1)] = 0;
    if (!cell.walls.east) solid[(cell.y * 2 + 1) * tilesWide + (cell.x * 2 + 2)] = 0;
    if (!cell.walls.south) solid[(cell.y * 2 + 2) * tilesWide + (cell.x * 2 + 1)] = 0;
  }
  return { solid, tilesWide, tilesHigh };
}

export function isSolidTile(grid, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= grid.tilesWide || ty >= grid.tilesHigh) return true;
  return grid.solid[ty * grid.tilesWide + tx] === 1;
}
