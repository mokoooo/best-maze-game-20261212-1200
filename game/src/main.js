// Lumen Hollow — game loop and state machine: title, five timed depths,
// pause, depth-clear and full-run-complete screens, click-to-walk routing,
// best-run memory, and staged scenes used only for screenshots.
import { VIEW_W, VIEW_H, HUD_H, LEVELS } from './config.js';
import { createInput } from './input.js';
import { createWorld, updateWorld, setRoute, stageProgress, cellAtWorld, cellCentre } from './world.js';
import { drawGame, cameraFor, START_BUTTON, NEXT_BUTTON } from './render.js';
import { bfsPath } from './maze.js';
import { unlockAudio, toggleMute, isMuted, sounds } from './audio.js';

const canvas = document.getElementById('game');
const statusLine = document.getElementById('status');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');
const input = createInput(canvas, VIEW_W, VIEW_H);

function loadBest() {
  try {
    const raw = window.localStorage.getItem('lumen-hollow-best');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveBest(best) {
  try {
    window.localStorage.setItem('lumen-hollow-best', JSON.stringify(best));
  } catch {
    // Private browsing may refuse storage; the run still counts on screen.
  }
}

const game = {
  state: 'title',
  world: createWorld(LEVELS[0], 0),
  carriedScore: 0,
  totals: { seconds: 0, steps: 0, shards: 0, penalties: 0 },
  best: loadBest(),
  grade: '',
  muted: false,
  time: 0,
  hoverStart: false,
  hoverNext: false,
  frozen: false,
};

function announce(text) {
  if (statusLine) statusLine.textContent = text;
}

function startRun() {
  game.carriedScore = 0;
  game.totals = { seconds: 0, steps: 0, shards: 0, penalties: 0 };
  game.world = createWorld(LEVELS[0], 0);
  game.state = 'playing';
  announce('Depth 1. Find the brass key, then reach the exit gate.');
}

function restartDepth() {
  const index = game.world.levelIndex;
  game.world = createWorld(LEVELS[index], index);
  game.state = 'playing';
  announce(`Depth ${index + 1} restarted.`);
}

function finishDepth() {
  const { world } = game;
  const timeBonus = Math.max(0, Math.round((world.maze.parSeconds - world.elapsed) * 10));
  game.carriedScore += world.score + timeBonus;
  world.score = 0; // banked above; the HUD adds carried + current, so never count it twice
  game.totals.seconds += world.elapsed;
  game.totals.steps += world.steps;
  game.totals.shards += world.shardsTaken;
  game.totals.penalties += world.penalties;
  if (world.levelIndex >= LEVELS.length - 1) {
    const totalPar = LEVELS.reduce((sum, level) => sum + createWorld(level, 0).maze.parSeconds, 0);
    const ratio = game.totals.seconds / totalPar;
    game.grade = ratio < 0.72 ? 'S — Master Keeper' : ratio < 0.92 ? 'A — Lantern Adept'
      : ratio < 1.2 ? 'B — Steady Explorer' : 'C — Still Glowing';
    if (!game.best || game.totals.seconds < game.best.seconds) {
      game.best = { seconds: game.totals.seconds, steps: game.totals.steps };
      saveBest(game.best);
    }
    game.state = 'complete';
    sounds.gameClear();
    announce('All five depths escaped. Run complete.');
  } else {
    game.state = 'clear';
    sounds.levelClear();
    announce(`Depth ${world.levelIndex + 1} cleared in ${Math.round(world.elapsed)} seconds.`);
  }
}

function nextDepth() {
  const index = game.world.levelIndex + 1;
  if (index >= LEVELS.length) {
    startRun();
    return;
  }
  game.world = createWorld(LEVELS[index], index);
  game.state = 'playing';
  announce(`Depth ${index + 1}: ${LEVELS[index].name}. Find ${LEVELS[index].keys} brass keys.`);
}

function inside(rect, point) {
  return point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h;
}

function handleClick(click) {
  unlockAudio();
  if (game.state === 'title') {
    if (inside(START_BUTTON, click)) startRun();
    return;
  }
  if (game.state === 'clear' || game.state === 'complete') {
    if (inside(NEXT_BUTTON, click)) nextDepth();
    return;
  }
  if (game.state !== 'playing' || click.y < HUD_H) return;
  if (click.x > VIEW_W - 300 && click.y < HUD_H + 360) return; // the map panel
  const cam = cameraFor(game.world);
  const destination = cellAtWorld(game.world.maze, click.x + cam.x, click.y - HUD_H + cam.y);
  if (setRoute(game.world, destination)) {
    announce('Walking the dotted route. Any movement key takes back control.');
  }
}

function handleKeys() {
  if (input.consumePress('m')) {
    unlockAudio();
    game.muted = toggleMute();
  }
  if (game.state === 'title' && (input.consumePress('enter') || input.consumePress(' '))) {
    unlockAudio();
    startRun();
    return;
  }
  if ((game.state === 'clear' || game.state === 'complete') &&
      (input.consumePress('enter') || input.consumePress(' '))) {
    nextDepth();
    return;
  }
  if (game.state === 'playing' && (input.consumePress('p') || input.consumePress('escape'))) {
    game.state = 'paused';
    return;
  }
  if (game.state === 'paused' && (input.consumePress('p') || input.consumePress('escape'))) {
    game.state = 'playing';
    return;
  }
  if ((game.state === 'playing' || game.state === 'paused') && input.consumePress('r')) {
    restartDepth();
  }
}

// Staged scenes (?scene=cover|title|key|clear) pose real game states for the
// screenshots; without the parameter the game starts at its title as usual.
function stageScene(scene) {
  game.frozen = true;
  if (scene === 'title') {
    game.world = createWorld(LEVELS[1], 1);
    stageProgress(game.world, 0.5, { keys: 0, shards: 0, elapsed: 0, steps: 0 });
    game.state = 'title';
    return;
  }
  if (scene === 'cover') {
    game.world = createWorld(LEVELS[1], 1);
    stageProgress(game.world, 0.86, {
      keys: 2, shards: 5, elapsed: 96.4, steps: 171,
      message: 'Every brass key is yours — the exit gate will open. Follow the gold glow!',
    });
    const path = bfsPath(game.world.maze.cells, game.world.maze.cellsWide, game.world.maze.cellsHigh,
      game.world.maze.start, game.world.maze.exit);
    const spot = path[Math.max(0, path.length - 4)];
    const centre = cellCentre(spot);
    game.world.player.x = centre.x;
    game.world.player.y = centre.y;
    game.world.player.cell = { ...spot };
    const wispSpot = path[Math.max(0, path.length - 9)];
    if (game.world.wisps[0] && wispSpot) {
      const wispCentre = cellCentre(wispSpot);
      game.world.wisps[0].x = wispCentre.x;
      game.world.wisps[0].y = wispCentre.y;
      game.world.wisps[0].cell = { ...wispSpot };
    }
    setRoute(game.world, game.world.maze.exit);
    game.state = 'playing';
    return;
  }
  if (scene === 'key') {
    game.world = createWorld(LEVELS[2], 2);
    const key = game.world.maze.keys[1] || game.world.maze.keys[0];
    const centre = cellCentre(key);
    stageProgress(game.world, 0.94, {
      target: key, keys: 1, shards: 6, elapsed: 128.7, steps: 233,
      message: 'A brass key glints in the dark — and a wisp is drifting closer…',
    });
    game.world.player.x = centre.x - 74;
    game.world.player.y = centre.y + 30;
    if (game.world.wisps[0]) {
      game.world.wisps[0].x = centre.x + 120;
      game.world.wisps[0].y = centre.y - 66;
    }
    game.state = 'playing';
    return;
  }
  if (scene === 'clear') {
    game.world = createWorld(LEVELS[1], 1);
    stageProgress(game.world, 1, { keys: 2, shards: 7, elapsed: 58.3, steps: 164, atExit: true });
    game.world.score = 0;
    game.carriedScore = 2150;
    game.state = 'clear';
  }
}

const scene = new URLSearchParams(window.location.search).get('scene');
if (scene) stageScene(scene);
window.lumenHollow = game;

let lastTimestamp = performance.now();
function frame(timestamp) {
  const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;
  game.time += dt;
  game.muted = isMuted();
  game.hoverStart = inside(START_BUTTON, input.pointer);
  game.hoverNext = inside(NEXT_BUTTON, input.pointer);

  const click = input.consumeClick();
  if (click) handleClick(click);
  handleKeys();

  if (game.state === 'playing' && !game.frozen) {
    updateWorld(game.world, dt, input);
    if (game.world.finished) finishDepth();
  }
  drawGame(ctx, game);
  input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
