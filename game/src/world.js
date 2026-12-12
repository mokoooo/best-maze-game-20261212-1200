// The living world of one depth: the lantern keeper, patrolling wisps, pickups,
// the explored-map memory, particles and every rule that makes a wrong turn cost.
import {
  TILE, PLAYER_RADIUS, PLAYER_SPEED, SPRINT_MULT, REVEAL_CELLS, WISP_PENALTY_SECONDS,
} from './config.js';
import { generateMaze, buildTileGrid, isSolidTile, neighboursOf, bfsPath, cellKey } from './maze.js';
import { makeRng } from './rng.js';
import { sounds } from './audio.js';

export function cellCentre(cell) {
  return { x: (cell.x * 2 + 1.5) * TILE, y: (cell.y * 2 + 1.5) * TILE };
}

export function cellAtWorld(maze, x, y) {
  return {
    x: Math.max(0, Math.min(maze.cellsWide - 1, Math.floor(x / (TILE * 2)))),
    y: Math.max(0, Math.min(maze.cellsHigh - 1, Math.floor(y / (TILE * 2)))),
  };
}

export function createWorld(level, levelIndex) {
  const maze = generateMaze(level);
  const grid = buildTileGrid(maze);
  const spawn = cellCentre(maze.start);
  const rng = makeRng(level.seed ^ 0x9e3779b9);

  // Wisps start spread through the maze, away from the entrance.
  const wispCells = maze.cells
    .filter((cell) => Math.abs(cell.x - maze.start.x) + Math.abs(cell.y - maze.start.y) > level.cellsWide * 0.55)
    .filter((_, i) => i % Math.max(1, Math.floor(maze.cells.length / (level.wisps * 3))) === 0)
    .slice(0, level.wisps);

  return {
    level, levelIndex, maze, grid, rng,
    player: {
      x: spawn.x, y: spawn.y, vx: 0, vy: 0, facing: 1, walkPhase: 0,
      cell: { ...maze.start }, invulnerableFor: 0, bumpCooldown: 0,
    },
    checkpoint: { ...maze.start },
    wisps: wispCells.map((cell, i) => ({
      x: cellCentre(cell).x, y: cellCentre(cell).y,
      cell: { x: cell.x, y: cell.y }, previous: null, target: null,
      speed: 74 + levelIndex * 9 + i * 4, phase: i * 1.7, warnCooldown: 0,
    })),
    explored: new Set(),
    route: [],            // remaining click-to-walk waypoints, world pixels
    routeCells: [],       // the same route as cells, for drawing the dotted line
    elapsed: 0,
    steps: 0,
    keysHeld: 0,
    shardsTaken: 0,
    score: 0,
    penalties: 0,
    message: '',
    messageFor: 0,
    flash: 0,             // red vignette after a wisp hit
    gateShake: 0,
    particles: [],
    finished: false,
    stepSoundDistance: 0,
  };
}

export function exploredPercent(world) {
  return Math.round((world.explored.size / world.maze.cells.length) * 100);
}

function revealAround(world) {
  const { maze } = world;
  const here = world.player.cell;
  const radius = Math.ceil(REVEAL_CELLS);
  for (let y = here.y - radius; y <= here.y + radius; y++) {
    for (let x = here.x - radius; x <= here.x + radius; x++) {
      if (x < 0 || y < 0 || x >= maze.cellsWide || y >= maze.cellsHigh) continue;
      if (Math.hypot(x - here.x, y - here.y) <= REVEAL_CELLS) world.explored.add(cellKey(x, y));
    }
  }
}

function burst(world, x, y, colour, count = 16, speed = 120) {
  for (let i = 0; i < count; i++) {
    const angle = world.rng() * Math.PI * 2;
    const velocity = speed * (0.35 + world.rng() * 0.85);
    world.particles.push({
      x, y, vx: Math.cos(angle) * velocity, vy: Math.sin(angle) * velocity - 26,
      life: 0.55 + world.rng() * 0.5, age: 0, colour, size: 2 + world.rng() * 3,
    });
  }
}

function say(world, text, seconds = 2.6) {
  world.message = text;
  world.messageFor = seconds;
}

// Circle-versus-wall movement, one axis at a time so the keeper slides along
// corridor walls instead of sticking to them.
function moveWithCollision(world, dx, dy) {
  const player = world.player;
  const tryAxis = (nx, ny) => {
    const minTx = Math.floor((nx - PLAYER_RADIUS) / TILE);
    const maxTx = Math.floor((nx + PLAYER_RADIUS) / TILE);
    const minTy = Math.floor((ny - PLAYER_RADIUS) / TILE);
    const maxTy = Math.floor((ny + PLAYER_RADIUS) / TILE);
    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (!isSolidTile(world.grid, tx, ty)) continue;
        const closestX = Math.max(tx * TILE, Math.min(nx, (tx + 1) * TILE));
        const closestY = Math.max(ty * TILE, Math.min(ny, (ty + 1) * TILE));
        if (Math.hypot(nx - closestX, ny - closestY) < PLAYER_RADIUS) return false;
      }
    }
    return true;
  };
  let moved = false;
  if (dx !== 0 && tryAxis(player.x + dx, player.y)) { player.x += dx; moved = true; }
  if (dy !== 0 && tryAxis(player.x, player.y + dy)) { player.y += dy; moved = true; }
  return moved;
}

export function setRoute(world, destinationCell) {
  const from = world.player.cell;
  const path = bfsPath(world.maze.cells, world.maze.cellsWide, world.maze.cellsHigh, from, destinationCell);
  if (path.length <= 1) {
    world.route = [];
    world.routeCells = [];
    return false;
  }
  world.routeCells = path;
  world.route = path.slice(1).map((cell) => cellCentre(cell));
  sounds.click();
  return true;
}

export function clearRoute(world) {
  world.route = [];
  world.routeCells = [];
}

function updatePlayer(world, dt, input) {
  const player = world.player;
  const axis = input.axis();
  let moveX = 0;
  let moveY = 0;
  let speed = PLAYER_SPEED * (input.sprinting() ? SPRINT_MULT : 1);

  if (axis.x !== 0 || axis.y !== 0) {
    clearRoute(world);
    moveX = axis.x;
    moveY = axis.y;
  } else if (world.route.length > 0) {
    const target = world.route[0];
    const dx = target.x - player.x;
    const dy = target.y - player.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 7) {
      world.route.shift();
      if (world.routeCells.length > 1) world.routeCells.shift();
    } else {
      moveX = dx / distance;
      moveY = dy / distance;
      speed = PLAYER_SPEED * 1.08;
    }
  }

  player.vx = moveX * speed;
  player.vy = moveY * speed;
  if (moveX !== 0) player.facing = moveX > 0 ? 1 : -1;

  if (moveX !== 0 || moveY !== 0) {
    const beforeX = player.x;
    const beforeY = player.y;
    const moved = moveWithCollision(world, moveX * speed * dt, moveY * speed * dt);
    const travelled = Math.hypot(player.x - beforeX, player.y - beforeY);
    player.walkPhase += travelled * 0.055;
    world.stepSoundDistance += travelled;
    if (world.stepSoundDistance > 52) {
      world.stepSoundDistance = 0;
      sounds.step();
    }
    if (!moved && player.bumpCooldown <= 0) {
      sounds.bump();
      player.bumpCooldown = 0.35;
      clearRoute(world);
    }
  }
  player.bumpCooldown = Math.max(0, player.bumpCooldown - dt);
  player.invulnerableFor = Math.max(0, player.invulnerableFor - dt);

  const cell = cellAtWorld(world.maze, player.x, player.y);
  if (cell.x !== player.cell.x || cell.y !== player.cell.y) {
    player.cell = cell;
    world.steps += 1;
  }
  revealAround(world);
}

function updateWisps(world, dt) {
  const { maze } = world;
  for (const wisp of world.wisps) {
    wisp.phase += dt * 3.1;
    if (!wisp.target) {
      const here = maze.cells[wisp.cell.y * maze.cellsWide + wisp.cell.x];
      const options = neighboursOf(maze.cells, maze.cellsWide, maze.cellsHigh, here)
        .filter((cell) => !wisp.previous || cell.x !== wisp.previous.x || cell.y !== wisp.previous.y);
      const pool = options.length > 0 ? options : neighboursOf(maze.cells, maze.cellsWide, maze.cellsHigh, here);
      if (pool.length === 0) continue;
      // Wisps drift toward the keeper when close, wander otherwise: a wrong
      // corridor near one is a real decision, not a dice roll.
      const playerCell = world.player.cell;
      const near = Math.abs(wisp.cell.x - playerCell.x) + Math.abs(wisp.cell.y - playerCell.y) <= 5;
      let choice = pool[Math.floor(world.rng() * pool.length)];
      if (near) {
        choice = pool.reduce((best, cell) => {
          const score = Math.abs(cell.x - playerCell.x) + Math.abs(cell.y - playerCell.y);
          const bestScore = Math.abs(best.x - playerCell.x) + Math.abs(best.y - playerCell.y);
          return score < bestScore ? cell : best;
        }, pool[0]);
      }
      wisp.previous = { ...wisp.cell };
      wisp.target = { x: choice.x, y: choice.y };
    }
    const goal = cellCentre(wisp.target);
    const dx = goal.x - wisp.x;
    const dy = goal.y - wisp.y;
    const distance = Math.hypot(dx, dy);
    const step = wisp.speed * dt;
    if (distance <= step) {
      wisp.x = goal.x;
      wisp.y = goal.y;
      wisp.cell = { ...wisp.target };
      wisp.target = null;
    } else {
      wisp.x += (dx / distance) * step;
      wisp.y += (dy / distance) * step;
    }

    const playerDistance = Math.hypot(world.player.x - wisp.x, world.player.y - wisp.y);
    wisp.warnCooldown = Math.max(0, wisp.warnCooldown - dt);
    if (playerDistance < 190 && playerDistance > 46 && wisp.warnCooldown <= 0) {
      sounds.wispNear();
      wisp.warnCooldown = 1.6;
    }
    if (playerDistance < 30 && world.player.invulnerableFor <= 0 && !world.finished) {
      world.penalties += 1;
      world.elapsed += WISP_PENALTY_SECONDS;
      world.flash = 1;
      sounds.wispHit();
      burst(world, world.player.x, world.player.y, '#b388ff', 26, 170);
      const back = cellCentre(world.checkpoint);
      world.player.x = back.x;
      world.player.y = back.y;
      world.player.cell = { ...world.checkpoint };
      world.player.invulnerableFor = 2.2;
      clearRoute(world);
      revealAround(world);
      say(world, `A wisp snuffed your lantern! +${WISP_PENALTY_SECONDS}s — back to the last lantern post.`, 3.2);
    }
  }
}

function updatePickups(world) {
  const player = world.player;
  const nearCell = (spot) => {
    const centre = cellCentre(spot);
    return Math.hypot(player.x - centre.x, player.y - centre.y) < 34;
  };

  for (const shard of world.maze.shards) {
    if (!shard.taken && nearCell(shard)) {
      shard.taken = true;
      world.shardsTaken += 1;
      world.score += 100;
      const centre = cellCentre(shard);
      burst(world, centre.x, centre.y, '#5fe3d0', 14, 105);
      sounds.shard();
    }
  }
  for (const key of world.maze.keys) {
    if (!key.taken && nearCell(key)) {
      key.taken = true;
      world.keysHeld += 1;
      world.score += 250;
      const centre = cellCentre(key);
      burst(world, centre.x, centre.y, '#f2c14e', 24, 140);
      sounds.key();
      const left = world.maze.keys.length - world.keysHeld;
      say(world, left === 0
        ? 'Every brass key is yours — the exit gate will open. Follow the gold glow!'
        : `Brass key ${world.keysHeld} of ${world.maze.keys.length}. ${left} still hidden in the dark.`, 3.4);
    }
  }
  for (const lantern of world.maze.lanterns) {
    if (!lantern.lit && nearCell(lantern)) {
      lantern.lit = true;
      world.checkpoint = { x: lantern.x, y: lantern.y };
      const centre = cellCentre(lantern);
      burst(world, centre.x, centre.y, '#ffe29a', 18, 90);
      sounds.lantern();
      say(world, 'Lantern post lit — a wisp will send you back here, not to the start.', 3);
    }
  }

  // The exit gate: locked until every key is held, then it is the way out.
  if (player.cell.x === world.maze.exit.x && player.cell.y === world.maze.exit.y && !world.finished) {
    if (world.keysHeld >= world.maze.keys.length) {
      world.finished = true;
      const centre = cellCentre(world.maze.exit);
      burst(world, centre.x, centre.y, '#ffe29a', 46, 210);
      burst(world, centre.x, centre.y, '#5fe3d0', 30, 150);
      sounds.unlock();
    } else if (world.gateShake <= 0) {
      world.gateShake = 0.7;
      sounds.locked();
      say(world, `The gate is locked. It needs ${world.maze.keys.length - world.keysHeld} more brass key(s) — check the map for gold glints.`, 3.2);
    }
  }
}

export function updateWorld(world, dt, input) {
  if (!world.finished) world.elapsed += dt;
  world.messageFor = Math.max(0, world.messageFor - dt);
  world.flash = Math.max(0, world.flash - dt * 1.7);
  world.gateShake = Math.max(0, world.gateShake - dt);
  updatePlayer(world, dt, input);
  updateWisps(world, dt);
  updatePickups(world);
  for (const particle of world.particles) {
    particle.age += dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vx *= 0.92;
    particle.vy = particle.vy * 0.92 - 18 * dt;
  }
  world.particles = world.particles.filter((particle) => particle.age < particle.life);
}

// Screenshot staging helper: reveal the map along part of the solution and put
// the keeper there, so a staged frame shows a run genuinely in progress.
export function stageProgress(world, fraction, options = {}) {
  const path = bfsPath(world.maze.cells, world.maze.cellsWide, world.maze.cellsHigh,
    world.maze.start, options.target || world.maze.exit);
  const upto = Math.max(1, Math.floor(path.length * fraction));
  for (let i = 0; i < upto; i++) {
    world.player.cell = { ...path[i] };
    revealAround(world);
  }
  const spot = options.atExit ? world.maze.exit : path[upto - 1];
  const centre = cellCentre(spot);
  world.player.x = centre.x;
  world.player.y = centre.y;
  world.player.cell = { ...spot };
  revealAround(world);
  if (options.keys !== undefined) {
    world.maze.keys.forEach((key, i) => { key.taken = i < options.keys; });
    world.keysHeld = options.keys;
  }
  if (options.shards !== undefined) {
    world.maze.shards.forEach((shard, i) => { shard.taken = i < options.shards; });
    world.shardsTaken = options.shards;
    world.score = options.shards * 100 + world.keysHeld * 250;
  }
  if (options.elapsed !== undefined) world.elapsed = options.elapsed;
  if (options.steps !== undefined) world.steps = options.steps;
  if (options.message) say(world, options.message, 30);
}
