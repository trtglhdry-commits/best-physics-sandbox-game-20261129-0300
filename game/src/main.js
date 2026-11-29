// Timberworks: the game itself. Wires the physics, parts, levels, input,
// sound and rendering into a playable sandbox with a fixed timestep loop.
//
// Tools (keys 1–9): select, beam, ball, crate, wheel, rope, bomb, gravity, erase.
// Space pauses, R restarts the level, M mutes.

import { createWorld, DT, stepWorld, sweepWorld, WORLD_HEIGHT, WORLD_WIDTH } from './physics.js';
import { makeBall, makeBeam, makeBomb, makeCrate, makeGravityZone, makeRope, makeWheel, removePartAt } from './parts.js';
import { FREE_PLAY, LEVELS, loadLevel } from './levels.js';
import { bindInput } from './input.js';
import { drawWorld } from './render.js';
import { createAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const audio = createAudio();
const world = createWorld(WORLD_WIDTH, WORLD_HEIGHT);

const game = {
  world,
  audio,
  tool: 'beam',
  paused: false,
  won: false,
  stars: 0,
  ghost: null,
  grabbed: null,
  levelIndex: 0,
  levelDef: LEVELS[0],

  setTool(tool) {
    this.tool = tool;
    this.ghost = null;
    document.querySelectorAll('#toolbar button').forEach((b) => {
      b.classList.toggle('active', b.dataset.tool === tool);
    });
    document.getElementById('toolName').textContent = tool;
    audio.click();
  },
  setGhost(ghost) {
    this.ghost = ghost;
  },
  spawnAt(tool, x, y) {
    if (tool === 'ball') makeBall(world, x, y, 16);
    else if (tool === 'crate') makeCrate(world, x, y, 36);
    else if (tool === 'wheel') makeWheel(world, x, y, 26);
    else if (tool === 'bomb') makeBomb(world, x, y);
    audio.click();
  },
  dragBeam(x1, y1, x2, y2) {
    // Player beams anchor to the world and to each other, so a span the
    // player drags between two cliffs stays up instead of dropping.
    makeBeam(world, x1, y1, x2, y2, { counted: true, pinEnds: true });
    audio.click();
  },
  dragRope(x1, y1, x2, y2) {
    makeRope(world, x1, y1, x2, y2);
    audio.click();
  },
  dragZone(x1, y1, x2, y2) {
    const x = Math.min(x1, x2);
    const y = Math.min(y1, y2);
    const w = Math.abs(x2 - x1);
    const h = Math.abs(y2 - y1);
    if (w < 30 || h < 30) return;
    // A fresh zone lifts things up; hold Shift while dragging to push down.
    makeGravityZone(world, x, y, w, h, 0, -500);
    audio.click();
  },
  eraseAt(x, y) {
    if (removePartAt(world, x, y, 26)) audio.click();
  },
  grabAt(x, y) {
    let best = null;
    let bestD = 24;
    for (const p of world.particles) {
      if (p.dead || p.pinned) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    this.grabbed = best;
    return !!best;
  },
  moveGrabbed(x, y) {
    if (!this.grabbed) return;
    // A flick throws: the previous pointer spot becomes the previous
    // position, so the drag's speed becomes the part's speed (capped).
    const vx = Math.max(-10, Math.min(10, x - this.grabbed.x));
    const vy = Math.max(-10, Math.min(10, y - this.grabbed.y));
    this.grabbed.x = x;
    this.grabbed.y = y;
    this.grabbed.px = x - vx;
    this.grabbed.py = y - vy;
  },
  releaseGrabbed() {
    this.grabbed = null;
  },
  togglePause() {
    this.paused = !this.paused;
    document.getElementById('pauseBtn').textContent = this.paused ? '▶ Resume' : '⏸ Pause';
  },
  toggleMute() {
    const muted = audio.toggleMute();
    document.getElementById('muteBtn').textContent = muted ? '🔇 Muted' : '🔊 Sound';
  },
  resetLevel() {
    this.won = false;
    this.stars = 0;
    loadLevel(world, this.levelDef);
    this.showMessage(this.levelDef.hint);
    document.getElementById('winBanner').hidden = true;
  },
  loadLevelAt(index) {
    this.levelIndex = index;
    this.levelDef = index < 0 ? FREE_PLAY : LEVELS[index];
    this.won = false;
    this.stars = 0;
    loadLevel(world, this.levelDef);
    this.showMessage(this.levelDef.hint);
    document.getElementById('winBanner').hidden = true;
    document.querySelectorAll('#levels button').forEach((b, i) => {
      b.classList.toggle('active', index < 0 ? i === LEVELS.length : i === index);
    });
  },
  showMessage(text) {
    document.getElementById('message').textContent = text;
  },
  checkWin() {
    if (this.won || this.levelDef === FREE_PLAY) return;
    const result = this.levelDef.check(world);
    if (!result) return;
    this.won = true;
    this.stars = result.stars;
    const banner = document.getElementById('winBanner');
    document.getElementById('winStars').textContent = '★'.repeat(result.stars) + '☆'.repeat(3 - result.stars);
    banner.hidden = false;
    this.showMessage(`Challenge complete! ${result.stars} of 3 stars — press R to replay.`);
    audio.win();
  },
};

function buildToolbar() {
  const tools = [
    ['select', '✥ Select', '1'],
    ['beam', '🪵 Beam', '2'],
    ['ball', '● Ball', '3'],
    ['crate', '▦ Crate', '4'],
    ['wheel', '◉ Wheel', '5'],
    ['rope', '〰 Rope', '6'],
    ['bomb', '💣 Bomb', '7'],
    ['zone', '⇅ Gravity', '8'],
    ['erase', '⌫ Erase', '9'],
  ];
  const bar = document.getElementById('toolbar');
  for (const [tool, label, key] of tools) {
    const b = document.createElement('button');
    b.dataset.tool = tool;
    b.innerHTML = `${label} <kbd>${key}</kbd>`;
    b.addEventListener('click', () => game.setTool(tool));
    bar.appendChild(b);
  }
  const levelBar = document.getElementById('levels');
  [...LEVELS, FREE_PLAY].forEach((def, i) => {
    const b = document.createElement('button');
    b.textContent = def.name;
    b.addEventListener('click', () => game.loadLevelAt(i < LEVELS.length ? i : -1));
    levelBar.appendChild(b);
  });
  document.getElementById('pauseBtn').addEventListener('click', () => game.togglePause());
  document.getElementById('muteBtn').addEventListener('click', () => game.toggleMute());
  document.getElementById('resetBtn').addEventListener('click', () => game.resetLevel());
  document.getElementById('winNext').addEventListener('click', () => {
    const next = (game.levelIndex + 1) % (LEVELS.length + 1);
    game.loadLevelAt(next >= LEVELS.length ? -1 : next);
  });
}

/** Scene setups for screenshots: the same factories, arranged, then physics runs. */
function applyScene(scene) {
  if (scene === 'build') {
    game.loadLevelAt(0);
    // A braced truss across the gap, one top span left out: a bridge
    // visibly still being built, anchored at both cliffs.
    const B = (x1, y1, x2, y2) => makeBeam(world, x1, y1, x2, y2, { pinEnds: true });
    B(400, 620, 520, 604);
    B(520, 604, 640, 612);
    B(640, 612, 760, 604);
    B(400, 620, 520, 660);
    B(520, 660, 640, 648);
    B(640, 648, 760, 660);
    B(760, 660, 880, 620);
    B(520, 604, 520, 660);
    B(640, 612, 640, 648);
    B(760, 604, 760, 660);
    B(520, 660, 640, 612);
    B(640, 648, 760, 604);
  } else if (scene === 'collapse') {
    game.loadLevelAt(1);
    makeBomb(world, 965, 668, 0);
    const bomb = world.bombs[world.bombs.length - 1];
    if (bomb) bomb.fuse = 0.9;
    makeBall(world, 500, 200, 16);
  } else if (scene === 'goal') {
    game.loadLevelAt(2);
    // A ramp the ball can actually roll down: anchored at the ledge edges.
    const B = (x1, y1, x2, y2) => makeBeam(world, x1, y1, x2, y2, { pinEnds: true });
    B(260, 180, 480, 520);
    B(480, 520, 700, 520);
    B(700, 520, 900, 640);
    B(900, 640, 1040, 680);
    // Set the ball rolling so the shot catches the win, not the wait.
    const ball = world.levelData.ball;
    if (ball) ball.px = ball.x - 150 * DT;
  } else if (scene === 'sandbox') {
    game.loadLevelAt(-1);
    makeBall(world, 640, 200, 16);
    makeBomb(world, 420, 700, 0);
    const bomb = world.bombs[world.bombs.length - 1];
    if (bomb) bomb.fuse = 2.5;
  }
}

function drainEvents() {
  for (const e of world.events) {
    if (e.type === 'thud') audio.thud(e.v);
    else if (e.type === 'snap') audio.snap();
    else if (e.type === 'boom') audio.boom();
  }
  world.events.length = 0;
}

let last = performance.now();
let acc = 0;

function frame(now) {
  const elapsed = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!game.paused) {
    acc += elapsed;
    while (acc >= DT) {
      stepWorld(world, DT);
      acc -= DT;
    }
    if (world.time > 0) sweepWorld(world);
    drainEvents();
    game.checkWin();
  }
  drawWorld(ctx, world, game.ghost);
  document.getElementById('brokenCount').textContent = `Broken ${world.broken}`;
  requestAnimationFrame(frame);
}

buildToolbar();
bindInput(canvas, game);
game.setTool('beam');
const scene = new URLSearchParams(location.search).get('scene');
if (scene) applyScene(scene);
else game.loadLevelAt(0);
requestAnimationFrame(frame);

// A hook for automated play-testing: the world, the game and the win flag.
window.__timberworks = { game, world };
