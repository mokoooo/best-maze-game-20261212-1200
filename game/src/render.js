// All drawing, in code: stone corridors lit by a swinging lantern, the keeper,
// wisps, keys and the exit gate, a parchment map that fills as you explore,
// the timed-and-counted HUD, and the title / pause / clear screens.
import { VIEW_W, VIEW_H, HUD_H, TILE, LANTERN_RADIUS, PALETTE, formatTime } from './config.js';
import { cellCentre, exploredPercent } from './world.js';
import { cellKey } from './maze.js';
import { tileHash } from './rng.js';

export const START_BUTTON = { x: VIEW_W / 2 - 150, y: 532, w: 300, h: 58 };
export const NEXT_BUTTON = { x: VIEW_W / 2 - 150, y: 528, w: 300, h: 58 };

export function cameraFor(world) {
  const worldW = world.grid.tilesWide * TILE;
  const worldH = world.grid.tilesHigh * TILE;
  const playH = VIEW_H - HUD_H;
  // The keeper rides left of centre so the map panel never covers the action,
  // and the camera may overscroll the maze edge so gates at the border (and
  // their EXIT signs) stay fully on screen instead of hiding under the HUD.
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  return {
    x: clamp(world.player.x - 470, -46, Math.max(-46, worldW - 940)),
    y: clamp(world.player.y - playH / 2, -76, Math.max(-76, worldH - playH + 36)),
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill = PALETTE.panel) {
  roundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawFloorAndWalls(ctx, world, cam, time) {
  const { grid } = world;
  const x0 = Math.max(0, Math.floor(cam.x / TILE) - 1);
  const y0 = Math.max(0, Math.floor(cam.y / TILE) - 1);
  const x1 = Math.min(grid.tilesWide - 1, Math.ceil((cam.x + VIEW_W) / TILE) + 1);
  const y1 = Math.min(grid.tilesHigh - 1, Math.ceil((cam.y + VIEW_H) / TILE) + 1);

  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const px = tx * TILE - cam.x;
      const py = ty * TILE - cam.y + HUD_H;
      const solid = grid.solid[ty * grid.tilesWide + tx] === 1;
      const hash = tileHash(tx, ty, world.levelIndex + 1);
      if (!solid) {
        const checker = (tx + ty) % 2 === 0;
        ctx.fillStyle = checker ? '#1f4d63' : '#1b4459';
        ctx.fillRect(px, py, TILE, TILE);
        ctx.strokeStyle = 'rgba(10, 24, 36, 0.55)';
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
        if (hash > 0.72) { // moss flecks
          ctx.fillStyle = 'rgba(96, 186, 140, 0.5)';
          ctx.beginPath();
          ctx.arc(px + 8 + hash * 26, py + 10 + hash * 22, 3.2, 0, Math.PI * 2);
          ctx.arc(px + 14 + hash * 18, py + 16 + hash * 18, 2.1, 0, Math.PI * 2);
          ctx.fill();
        } else if (hash < 0.16) { // pale stone chips
          ctx.fillStyle = 'rgba(190, 220, 225, 0.20)';
          ctx.fillRect(px + 6 + hash * 90, py + 8 + hash * 120, 5, 3);
        }
      } else {
        const shade = 0.88 + hash * 0.24;
        ctx.fillStyle = `rgb(${Math.round(54 * shade)}, ${Math.round(88 * shade)}, ${Math.round(122 * shade)})`;
        ctx.fillRect(px, py, TILE, TILE);
        // Brick courses and a lit top edge, so walls read instantly.
        ctx.strokeStyle = 'rgba(8, 18, 30, 0.65)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(px, py + TILE / 2);
        ctx.lineTo(px + TILE, py + TILE / 2);
        ctx.moveTo(px + (ty % 2 === 0 ? TILE * 0.34 : TILE * 0.68), py);
        ctx.lineTo(px + (ty % 2 === 0 ? TILE * 0.34 : TILE * 0.68), py + TILE / 2);
        ctx.moveTo(px + (ty % 2 === 0 ? TILE * 0.68 : TILE * 0.34), py + TILE / 2);
        ctx.lineTo(px + (ty % 2 === 0 ? TILE * 0.68 : TILE * 0.34), py + TILE);
        ctx.stroke();
        const belowOpen = ty + 1 < grid.tilesHigh && grid.solid[(ty + 1) * grid.tilesWide + tx] === 0;
        if (belowOpen) {
          ctx.fillStyle = 'rgba(160, 216, 232, 0.34)';
          ctx.fillRect(px, py + TILE - 5, TILE, 5);
          ctx.fillStyle = 'rgba(4, 10, 18, 0.45)';
          ctx.fillRect(px, py + TILE, TILE, 7);
        }
        if (hash > 0.86) { // a hanging root
          ctx.strokeStyle = 'rgba(96, 160, 110, 0.75)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(px + 10 + hash * 22, py);
          ctx.quadraticCurveTo(px + 16 + hash * 18, py + 18, px + 8 + hash * 24, py + 30);
          ctx.stroke();
        }
      }
    }
  }
  void time;
}

function glowDot(ctx, x, y, radius, colour, alpha) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, colour);
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawExitGate(ctx, world, cam, time) {
  const centre = cellCentre(world.maze.exit);
  const shake = world.gateShake > 0 ? Math.sin(time * 55) * 4 * world.gateShake : 0;
  const x = centre.x - cam.x + shake;
  const y = centre.y - cam.y + HUD_H;
  const unlocked = world.keysHeld >= world.maze.keys.length;
  glowDot(ctx, x, y, 128 + Math.sin(time * 2.4) * 10, unlocked ? 'rgba(255,214,110,0.85)' : 'rgba(242,193,78,0.55)', 0.75);

  // Stone arch with a gold keystone.
  ctx.fillStyle = '#2c4a66';
  roundRect(ctx, x - 38, y - 46, 76, 92, 30);
  ctx.fill();
  ctx.strokeStyle = '#8fb8cc';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath();
  ctx.moveTo(x - 11, y - 52);
  ctx.lineTo(x + 11, y - 52);
  ctx.lineTo(x + 7, y - 34);
  ctx.lineTo(x - 7, y - 34);
  ctx.closePath();
  ctx.fill();

  // Door: barred while locked, open light when every key is held.
  const doorGradient = ctx.createLinearGradient(x, y - 34, x, y + 42);
  if (unlocked) {
    doorGradient.addColorStop(0, '#fff3c4');
    doorGradient.addColorStop(1, '#f2a541');
  } else {
    doorGradient.addColorStop(0, '#5a3d22');
    doorGradient.addColorStop(1, '#3c2817');
  }
  ctx.fillStyle = doorGradient;
  roundRect(ctx, x - 27, y - 34, 54, 76, 22);
  ctx.fill();
  if (!unlocked) {
    ctx.strokeStyle = '#1c2430';
    ctx.lineWidth = 5;
    for (const offset of [-16, 0, 16]) {
      ctx.beginPath();
      ctx.moveTo(x + offset, y - 30);
      ctx.lineTo(x + offset, y + 40);
      ctx.stroke();
    }
    // One keyhole per key still missing, so the price is always visible.
    for (let i = 0; i < world.maze.keys.length; i++) {
      const kx = x + (i - (world.maze.keys.length - 1) / 2) * 20;
      ctx.fillStyle = i < world.keysHeld ? PALETTE.goldBright : '#141c28';
      ctx.beginPath();
      ctx.arc(kx, y + 2, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(kx - 2, y + 2, 4, 10);
    }
  } else {
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 5; i++) {
      const angle = -Math.PI / 2 + (i - 2) * 0.42 + Math.sin(time * 2 + i) * 0.05;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(angle) * 66, y + Math.sin(angle) * 66);
      ctx.stroke();
    }
  }

  // EXIT sign above the arch — the way out is never a secret.
  ctx.font = '800 19px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const label = unlocked ? 'EXIT — OPEN!' : 'EXIT';
  const width = ctx.measureText(label).width + 22;
  panel(ctx, x - width / 2, y - 86, width, 30, unlocked ? 'rgba(122, 82, 10, 0.92)' : 'rgba(10, 22, 38, 0.9)');
  ctx.fillStyle = unlocked ? '#fff3c4' : PALETTE.goldBright;
  ctx.fillText(label, x, y - 64);
}

function drawKey(ctx, x, y, time, scale = 1) {
  ctx.save();
  ctx.translate(x, y + Math.sin(time * 3 + x) * 3);
  ctx.rotate(-0.5);
  ctx.scale(scale, scale);
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(-10, 0, 8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-3, 0);
  ctx.lineTo(20, 0);
  ctx.moveTo(13, 0);
  ctx.lineTo(13, 9);
  ctx.moveTo(20, 0);
  ctx.lineTo(20, 11);
  ctx.stroke();
  ctx.fillStyle = PALETTE.goldBright;
  ctx.beginPath();
  ctx.arc(-10, 0, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPickups(ctx, world, cam, time) {
  for (const shard of world.maze.shards) {
    if (shard.taken) continue;
    const centre = cellCentre(shard);
    const x = centre.x - cam.x;
    const y = centre.y - cam.y + HUD_H + Math.sin(time * 2.6 + shard.x * 2 + shard.y) * 3;
    glowDot(ctx, x, y, 34, 'rgba(95,227,208,0.8)', 0.55);
    ctx.fillStyle = PALETTE.cyan;
    ctx.beginPath();
    ctx.moveTo(x, y - 13);
    ctx.lineTo(x + 8, y);
    ctx.lineTo(x, y + 13);
    ctx.lineTo(x - 8, y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.moveTo(x, y - 13);
    ctx.lineTo(x + 8, y);
    ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fill();
  }
  for (const key of world.maze.keys) {
    if (key.taken) continue;
    const centre = cellCentre(key);
    const x = centre.x - cam.x;
    const y = centre.y - cam.y + HUD_H;
    glowDot(ctx, x, y, 52 + Math.sin(time * 3.4) * 7, 'rgba(242,193,78,0.9)', 0.7);
    drawKey(ctx, x, y, time, 1.15);
  }
  for (const lantern of world.maze.lanterns) {
    const centre = cellCentre(lantern);
    const x = centre.x - cam.x;
    const y = centre.y - cam.y + HUD_H;
    if (lantern.lit) glowDot(ctx, x, y - 8, 74, 'rgba(255,226,154,0.9)', 0.65);
    ctx.strokeStyle = '#26313d';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x, y + 26);
    ctx.lineTo(x, y - 16);
    ctx.stroke();
    ctx.fillStyle = lantern.lit ? PALETTE.goldBright : '#54626e';
    roundRect(ctx, x - 9, y - 30, 18, 22, 4);
    ctx.fill();
    ctx.strokeStyle = '#1c2430';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

function drawRoute(ctx, world, cam, time) {
  if (world.routeCells.length < 2) return;
  ctx.save();
  ctx.fillStyle = 'rgba(255, 226, 154, 0.9)';
  world.routeCells.forEach((cell, i) => {
    if (i === 0) return;
    const centre = cellCentre(cell);
    const pulse = 3.4 + Math.sin(time * 6 - i * 0.7) * 1.1;
    ctx.beginPath();
    ctx.arc(centre.x - cam.x, centre.y - cam.y + HUD_H, pulse, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

function drawWisp(ctx, wisp, cam, time) {
  const x = wisp.x - cam.x;
  const y = wisp.y - cam.y + HUD_H + Math.sin(wisp.phase) * 5;
  glowDot(ctx, x, y, 62, 'rgba(179,136,255,0.85)', 0.65);
  // Flickering flame body with a trailing tail.
  ctx.fillStyle = 'rgba(140, 92, 235, 0.92)';
  ctx.beginPath();
  ctx.moveTo(x, y - 24);
  ctx.quadraticCurveTo(x + 17, y - 6, x + 13, y + 12);
  ctx.quadraticCurveTo(x + 7, y + 4 + Math.sin(time * 9 + wisp.phase) * 4, x, y + 22);
  ctx.quadraticCurveTo(x - 7, y + 4, x - 13, y + 12);
  ctx.quadraticCurveTo(x - 17, y - 6, x, y - 24);
  ctx.fill();
  ctx.fillStyle = '#e9ddff';
  ctx.beginPath();
  ctx.arc(x - 5.5, y - 4, 3.4, 0, Math.PI * 2);
  ctx.arc(x + 5.5, y - 4, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#241243';
  ctx.beginPath();
  ctx.arc(x - 5.5, y - 3.4, 1.7, 0, Math.PI * 2);
  ctx.arc(x + 5.5, y - 3.4, 1.7, 0, Math.PI * 2);
  ctx.fill();
}

function drawKeeper(ctx, world, cam, time) {
  const player = world.player;
  const x = player.x - cam.x;
  const y = player.y - cam.y + HUD_H;
  const walking = Math.hypot(player.vx, player.vy) > 8;
  const bob = walking ? Math.abs(Math.sin(player.walkPhase)) * 3.4 : Math.sin(time * 2.2) * 1.1;
  if (player.invulnerableFor > 0 && Math.floor(time * 9) % 2 === 0) ctx.globalAlpha = 0.45;

  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(x, y + 24, 17, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cloak, hood and scarf: the little lantern keeper.
  ctx.fillStyle = '#27a396';
  ctx.beginPath();
  ctx.moveTo(x, y - 26 - bob);
  ctx.quadraticCurveTo(x + 19, y - 12 - bob, x + 15, y + 22);
  ctx.quadraticCurveTo(x + 6, y + 16, x, y + 23);
  ctx.quadraticCurveTo(x - 6, y + 16, x - 15, y + 22);
  ctx.quadraticCurveTo(x - 19, y - 12 - bob, x, y - 26 - bob);
  ctx.fill();
  ctx.fillStyle = '#f4c99b';
  ctx.beginPath();
  ctx.arc(x, y - 13 - bob, 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#14524c';
  ctx.beginPath();
  ctx.arc(x, y - 16 - bob, 11.5, Math.PI * 0.95, Math.PI * 2.05);
  ctx.quadraticCurveTo(x, y - 30 - bob, x - 11.5, y - 16 - bob);
  ctx.fill();
  ctx.fillStyle = '#20303c';
  ctx.beginPath();
  ctx.arc(x - 3.6 + player.facing * 1.6, y - 12 - bob, 1.7, 0, Math.PI * 2);
  ctx.arc(x + 3.6 + player.facing * 1.6, y - 12 - bob, 1.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.coral;
  roundRect(ctx, x - 10, y - 5 - bob, 20, 6.5, 3);
  ctx.fill();

  // The swinging lantern, source of all the light.
  const swing = walking ? Math.sin(player.walkPhase) * 7 : Math.sin(time * 2.2) * 3;
  const lx = x + player.facing * 19 + swing * 0.5;
  const ly = y + 6 - bob + Math.abs(swing) * 0.35;
  ctx.strokeStyle = '#f4c99b';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(x + player.facing * 9, y + 1 - bob);
  ctx.lineTo(lx, ly - 9);
  ctx.stroke();
  glowDot(ctx, lx, ly, 58, 'rgba(255,214,110,0.95)', 0.85);
  ctx.fillStyle = '#2c2c34';
  roundRect(ctx, lx - 8, ly - 11, 16, 21, 4);
  ctx.fill();
  ctx.fillStyle = PALETTE.goldBright;
  roundRect(ctx, lx - 5, ly - 7, 10, 13, 3);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawDarkness(ctx, world, cam) {
  const x = world.player.x - cam.x;
  const y = world.player.y - cam.y + HUD_H;
  const gradient = ctx.createRadialGradient(x, y, LANTERN_RADIUS * 0.4, x, y, LANTERN_RADIUS * 1.9);
  gradient.addColorStop(0, 'rgba(4, 10, 22, 0)');
  gradient.addColorStop(0.55, 'rgba(4, 10, 22, 0.20)');
  gradient.addColorStop(1, 'rgba(3, 8, 18, 0.58)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, HUD_H, VIEW_W, VIEW_H - HUD_H);
  if (world.flash > 0) {
    ctx.fillStyle = `rgba(190, 60, 90, ${world.flash * 0.34})`;
    ctx.fillRect(0, HUD_H, VIEW_W, VIEW_H - HUD_H);
  }
}

function drawParticles(ctx, world, cam) {
  for (const particle of world.particles) {
    ctx.globalAlpha = Math.max(0, 1 - particle.age / particle.life);
    ctx.fillStyle = particle.colour;
    ctx.beginPath();
    ctx.arc(particle.x - cam.x, particle.y - cam.y + HUD_H, particle.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function hudStat(ctx, x, label, value, colour = PALETTE.text) {
  ctx.textAlign = 'left';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText(label, x, 21);
  ctx.font = '800 25px system-ui, sans-serif';
  ctx.fillStyle = colour;
  ctx.fillText(value, x, 49);
  return ctx.measureText(value).width;
}

function drawHud(ctx, game) {
  const { world } = game;
  ctx.fillStyle = '#081426';
  ctx.fillRect(0, 0, VIEW_W, HUD_H);
  ctx.fillStyle = 'rgba(148, 196, 220, 0.35)';
  ctx.fillRect(0, HUD_H - 1.5, VIEW_W, 1.5);

  ctx.textAlign = 'left';
  ctx.font = '800 21px Georgia, serif';
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fillText('Lumen Hollow', 18, 29);
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText(`Depth ${world.levelIndex + 1} of 5 · ${world.level.name}`, 18, 50);

  hudStat(ctx, 292, 'TIME', formatTime(world.elapsed), PALETTE.goldBright);
  hudStat(ctx, 424, 'STEPS', String(world.steps));
  hudStat(ctx, 540, 'PAR', formatTime(world.maze.parSeconds), PALETTE.muted);

  // Key pips: filled gold once held, hollow while still hidden.
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('BRASS KEYS', 652, 21);
  for (let i = 0; i < world.maze.keys.length; i++) {
    const kx = 668 + i * 42;
    ctx.globalAlpha = i < world.keysHeld ? 1 : 0.32;
    drawKey(ctx, kx, 38, game.time, 0.82);
    ctx.globalAlpha = 1;
  }
  ctx.font = '800 19px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.text;
  ctx.fillText(`${world.keysHeld}/${world.maze.keys.length}`, 656 + world.maze.keys.length * 42, 46);

  hudStat(ctx, 874, 'SHARDS', `${world.shardsTaken}/${world.maze.shards.length}`, PALETTE.cyan);
  hudStat(ctx, 1006, 'SCORE', String(world.score + game.carriedScore));
  ctx.textAlign = 'right';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText(game.muted ? 'M — sound off' : 'M — sound on', VIEW_W - 16, 24);
  ctx.fillText('P — pause · R — restart depth', VIEW_W - 16, 44);
}

function drawMinimap(ctx, game) {
  const { world } = game;
  const { maze } = world;
  const panelW = 284;
  const panelX = VIEW_W - panelW - 14;
  const panelY = HUD_H + 12;
  const mapX = panelX + 14;
  const mapY = panelY + 40;
  const mapW = panelW - 28;
  const cell = Math.min(mapW / maze.cellsWide, 196 / maze.cellsHigh);
  const mapH = cell * maze.cellsHigh;
  const panelH = 40 + mapH + 52;
  panel(ctx, panelX, panelY, panelW, panelH);

  ctx.textAlign = 'left';
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.parchment;
  ctx.fillText('MAP — fills as you explore', panelX + 14, panelY + 24);
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.cyan;
  ctx.fillText(`${exploredPercent(world)}%`, panelX + panelW - 14, panelY + 24);

  const originX = mapX + (mapW - cell * maze.cellsWide) / 2;
  for (const mazeCell of maze.cells) {
    const px = originX + mazeCell.x * cell;
    const py = mapY + mazeCell.y * cell;
    const seen = world.explored.has(cellKey(mazeCell.x, mazeCell.y));
    ctx.fillStyle = seen ? '#d9c9a3' : '#12263c';
    ctx.fillRect(px, py, cell, cell);
    if (seen) {
      ctx.strokeStyle = '#31465e';
      ctx.lineWidth = Math.max(1.4, cell * 0.22);
      ctx.beginPath();
      if (mazeCell.walls.north) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
      if (mazeCell.walls.south) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
      if (mazeCell.walls.west) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
      if (mazeCell.walls.east) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
      ctx.stroke();
    }
  }
  const mark = (spot, colour, radius) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(originX + (spot.x + 0.5) * cell, mapY + (spot.y + 0.5) * cell, radius, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const shard of maze.shards) {
    if (!shard.taken && world.explored.has(cellKey(shard.x, shard.y))) mark(shard, '#1fae9c', 2.4);
  }
  for (const key of maze.keys) {
    if (!key.taken && world.explored.has(cellKey(key.x, key.y))) {
      mark(key, '#e8a812', Math.max(3.6, cell * 0.34));
      ctx.strokeStyle = '#7a520a';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }
  // The exit is always marked: finding the keys is the hunt, not the door.
  const exitX = originX + (maze.exit.x + 0.5) * cell;
  const exitY = mapY + (maze.exit.y + 0.5) * cell;
  ctx.fillStyle = PALETTE.gold;
  ctx.strokeStyle = '#7a520a';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 === 0 ? Math.max(6, cell * 0.62) : Math.max(2.8, cell * 0.3);
    const px = exitX + Math.cos(angle) * radius;
    const py = exitY + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  const pulse = 3.6 + Math.sin(game.time * 5) * 1.2;
  mark(world.player.cell, '#ff7a66', pulse);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = '600 12.5px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('★ exit gate    ● you    ● key seen    ● shard', panelX + 14, panelY + panelH - 30);
  ctx.fillStyle = PALETTE.parchment;
  const objective = world.keysHeld >= maze.keys.length
    ? 'Gate open — reach the gold EXIT!'
    : `Find ${maze.keys.length - world.keysHeld} more brass key(s), then the EXIT.`;
  ctx.fillText(objective, panelX + 14, panelY + panelH - 11);
}

function drawObjectiveAndControls(ctx, game) {
  const { world } = game;
  ctx.textAlign = 'left';
  ctx.font = '600 14px system-ui, sans-serif';
  const hint = 'WASD / arrows — walk · Shift — hurry · Click a corridor — walk there · P — pause';
  const width = ctx.measureText(hint).width + 28;
  panel(ctx, 14, VIEW_H - 46, width, 34, 'rgba(8, 20, 38, 0.82)');
  ctx.fillStyle = PALETTE.text;
  ctx.fillText(hint, 28, VIEW_H - 24);

  if (world.messageFor > 0 && world.message) {
    ctx.font = '700 17px system-ui, sans-serif';
    const messageWidth = Math.min(860, ctx.measureText(world.message).width + 36);
    panel(ctx, VIEW_W / 2 - messageWidth / 2, VIEW_H - 104, messageWidth, 42, 'rgba(46, 32, 8, 0.92)');
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.goldBright;
    ctx.fillText(world.message, VIEW_W / 2, VIEW_H - 77);
  }
}

function drawButton(ctx, rect, label, hovered) {
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 14);
  const gradient = ctx.createLinearGradient(rect.x, rect.y, rect.x, rect.y + rect.h);
  gradient.addColorStop(0, hovered ? '#ffd970' : '#f2c14e');
  gradient.addColorStop(1, hovered ? '#e8a812' : '#c98d10');
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.strokeStyle = '#fff3c4';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = '800 23px system-ui, sans-serif';
  ctx.fillStyle = '#3a2a05';
  ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 8);
}

function drawTitle(ctx, game) {
  ctx.fillStyle = 'rgba(5, 12, 24, 0.55)';
  ctx.fillRect(0, HUD_H, VIEW_W, VIEW_H - HUD_H);
  panel(ctx, VIEW_W / 2 - 430, 104, 860, 528, 'rgba(8, 20, 38, 0.94)');
  ctx.textAlign = 'center';
  ctx.font = '800 76px Georgia, serif';
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fillText('Lumen Hollow', VIEW_W / 2, 196);
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.parchment;
  ctx.fillText('Five drowned depths. One lantern. Every key, then the way out.', VIEW_W / 2, 234);

  const rows = [
    ['Walk', 'WASD or arrow keys — Shift to hurry'],
    ['Mouse', 'Click any corridor and the keeper walks the route'],
    ['Goal', 'Find every brass key, then reach the gold EXIT gate'],
    ['Map', 'The parchment map fills in as you explore — watch it grow'],
    ['Wisps', 'Violet wisps hunt you: a touch costs +5s and your place'],
    ['Run', 'Every depth is timed and step-counted against its par'],
  ];
  ctx.font = '600 18px system-ui, sans-serif';
  rows.forEach(([label, text], i) => {
    const y = 286 + i * 38;
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.cyan;
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.fillText(label, VIEW_W / 2 - 196, y);
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.text;
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.fillText(text, VIEW_W / 2 - 172, y);
  });

  if (game.best) {
    ctx.textAlign = 'center';
    ctx.font = '700 16px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`Best full run: ${formatTime(game.best.seconds)} · ${game.best.steps} steps`, VIEW_W / 2, 530);
  }
  drawButton(ctx, START_BUTTON, 'Light the lantern  ▶', game.hoverStart);
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.muted;
  ctx.textAlign = 'center';
  ctx.fillText('or press Enter', VIEW_W / 2, START_BUTTON.y + START_BUTTON.h + 24);
}

function drawClear(ctx, game) {
  const { world } = game;
  const finalDepth = world.levelIndex >= 4;
  ctx.fillStyle = 'rgba(5, 12, 24, 0.52)';
  ctx.fillRect(0, HUD_H, VIEW_W, VIEW_H - HUD_H);
  panel(ctx, VIEW_W / 2 - 360, 128, 720, 492, 'rgba(8, 20, 38, 0.95)');
  ctx.textAlign = 'center';
  ctx.font = '800 54px Georgia, serif';
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fillText(finalDepth ? 'The Crown is Yours!' : 'Depth Cleared!', VIEW_W / 2, 206);
  ctx.font = '600 19px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.parchment;
  ctx.fillText(finalDepth
    ? 'All five depths escaped. The lantern can rest.'
    : `${world.level.name} is behind you. Deeper dark waits.`, VIEW_W / 2, 242);

  const timeBonus = Math.max(0, Math.round((world.maze.parSeconds - world.elapsed) * 10));
  const stats = finalDepth
    ? [
      ['Total time', formatTime(game.totals.seconds)],
      ['Total steps', String(game.totals.steps)],
      ['Ember shards', String(game.totals.shards)],
      ['Wisp hits', String(game.totals.penalties)],
      ['Final score', String(game.carriedScore)],
      ['Keeper grade', game.grade],
    ]
    : [
      ['Time', `${formatTime(world.elapsed)}  (par ${formatTime(world.maze.parSeconds)})`],
      ['Steps', String(world.steps)],
      ['Map explored', `${exploredPercent(world)}%`],
      ['Shards', `${world.shardsTaken}/${world.maze.shards.length}`],
      ['Time bonus', `+${timeBonus}`],
      ['Score so far', String(game.carriedScore)],
    ];
  stats.forEach(([label, value], i) => {
    const y = 296 + i * 38;
    ctx.textAlign = 'right';
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(label, VIEW_W / 2 - 24, y);
    ctx.textAlign = 'left';
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.fillStyle = i === stats.length - 1 ? PALETTE.goldBright : PALETTE.text;
    ctx.fillText(value, VIEW_W / 2 + 8, y);
  });

  drawButton(ctx, NEXT_BUTTON, finalDepth ? 'Play again  ↻' : 'Descend deeper  ▼', game.hoverNext);
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.muted;
  ctx.textAlign = 'center';
  ctx.fillText('or press Enter', VIEW_W / 2, NEXT_BUTTON.y + NEXT_BUTTON.h + 24);
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(5, 12, 24, 0.6)';
  ctx.fillRect(0, HUD_H, VIEW_W, VIEW_H - HUD_H);
  panel(ctx, VIEW_W / 2 - 230, 262, 460, 176, 'rgba(8, 20, 38, 0.95)');
  ctx.textAlign = 'center';
  ctx.font = '800 44px Georgia, serif';
  ctx.fillStyle = PALETTE.goldBright;
  ctx.fillText('Paused', VIEW_W / 2, 332);
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.text;
  ctx.fillText('P or Esc — resume · R — restart depth · M — mute', VIEW_W / 2, 376);
}

export function drawGame(ctx, game) {
  const { world } = game;
  const cam = cameraFor(world);
  ctx.fillStyle = PALETTE.ink;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawFloorAndWalls(ctx, world, cam, game.time);
  drawRoute(ctx, world, cam, game.time);
  drawExitGate(ctx, world, cam, game.time);
  drawPickups(ctx, world, cam, game.time);
  for (const wisp of world.wisps) drawWisp(ctx, wisp, cam, game.time);
  drawKeeper(ctx, world, cam, game.time);
  drawParticles(ctx, world, cam);
  drawDarkness(ctx, world, cam);
  // The gate and keys keep a glint through the dark: worth finding, never hidden.
  drawHud(ctx, game);
  drawMinimap(ctx, game);
  if (game.state === 'playing') drawObjectiveAndControls(ctx, game);
  if (game.state === 'title') drawTitle(ctx, game);
  if (game.state === 'clear' || game.state === 'complete') drawClear(ctx, game);
  if (game.state === 'paused') drawPaused(ctx);
}
