// main.js — Timberworks: build, break, rebuild.
// Owns the game state, the fixed-timestep loop, the toolbar and level UI,
// the win/fail flow, and the scripted ?shot= scenes the screenshots are
// taken from. The simulation itself lives in physics.js; the parts in
// parts.js; the levels in levels.js; the drawing in render.js.

import { PhysicsWorld, GravityZone } from './physics.js';
import {
  spawnBeam, spawnBall, spawnCrate, spawnWheel, spawnRope, spawnBomb,
  spawnGravityZone, weldNearbyParticles, removePart, buildTower, buildBridge,
  buildCart, PART_COST,
} from './parts.js';
import { LEVELS, groundSegmentsFor, starsFor } from './levels.js';
import { Renderer } from './render.js';
import { AudioSys, SFX, Music } from './audio.js';
import { TOOLS, InputManager, partAt, particleAt } from './input.js';

const W = 1280, H = 720;
const STEP = 1 / 60;
const GRID = 20;

const canvas = document.getElementById('game');
canvas.width = W; canvas.height = H;
const renderer = new Renderer(canvas);

const params = new URLSearchParams(location.search);
const shotMode = params.get('shot') || null;
const seed = parseInt(params.get('seed') || '20261129', 10);

const game = {
  world: null,
  parts: [],
  tool: 'beam',
  snapOn: true,
  paused: false,
  mode: 'sandbox', // 'sandbox' | 'level'
  levelIndex: 0,
  level: null,
  levelState: 'playing', // 'playing' | 'won' | 'lost'
  elapsed: 0,
  time: 0,
  partsUsed: 0,
  partsBudget: 0,
  brokenCount: 0,
  score: 0,
  drag: null, // {x1,y1} for beam/rope/zone
  grabbed: null,
  preview: { visible: false },
  grassTufts: [],
  dirtSpecks: [],
  flagX: 0, flagY: 0, goalX: 0, goalY: 0, goalR: 0,
  testBall: null, starParts: null,
  stillTimer: 0, restTimer: 0,
  resultShown: false,
  musicStarted: false,
};

// ---------- scene setup ----------

function makeWorld(levelId) {
  const world = new PhysicsWorld(W, H, seed);
  for (const [x1, y1, x2, y2] of groundSegmentsFor(levelId, W, H)) world.addSegment(x1, y1, x2, y2);
  world.onBreak = (c) => {
    game.brokenCount++;
    SFX.crack();
    renderer.addShake(3);
    const mx = (c.a.x + c.b.x) / 2, my = (c.a.y + c.b.y) / 2;
    renderer.bursts.spawnSeeded(mx, my, 10, '#c98f3d', 120, game.world.stepCount * 7 + 3);
    if (c.stress > 0.5) SFX.creak();
  };
  world.onExplode = (x, y, r) => {
    SFX.explosion();
    renderer.addShake(14);
    renderer.addFlash('#ffdd88', 0.35);
    renderer.bursts.spawnSeeded(x, y, 42, '#ff9a3c', 320, game.world.stepCount * 13 + 5);
    renderer.bursts.spawnSeeded(x, y, 24, '#5b564e', 200, game.world.stepCount * 17 + 9);
  };
  world.onLand = (p, speed) => { if (speed > 12) SFX.thud(speed); };
  return world;
}

function scatterDecor() {
  game.grassTufts = [];
  game.dirtSpecks = [];
  let s = seed;
  const rnd = () => {
    s |= 0; s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = 0; i < 40; i++) game.grassTufts.push(Math.floor(rnd() * W));
  for (let i = 0; i < 26; i++) game.dirtSpecks.push([Math.floor(rnd() * W), Math.floor(rnd() * 34)]);
}

function levelContext() {
  return {
    world: game.world, parts: game.parts, H, W,
    spawn: (kind, x, y, size) => spawnPart(kind, x, y, size, true),
    buildTower: (x, y, floors, w) => buildTower(game.world, x, y, floors, w),
    get testBall() { return game.testBall; },
    set testBall(v) { game.testBall = v; },
    get starParts() { return game.starParts; },
    set starParts(v) { game.starParts = v; },
    get flagX() { return game.flagX; },
    set flagX(v) { game.flagX = v; },
    get flagY() { return game.flagY; },
    set flagY(v) { game.flagY = v; },
    get goalX() { return game.goalX; },
    set goalX(v) { game.goalX = v; },
    get goalY() { return game.goalY; },
    set goalY(v) { game.goalY = v; },
    get goalR() { return game.goalR; },
    set goalR(v) { game.goalR = v; },
    get elapsed() { return game.elapsed; },
    get stillTimer() { return game.stillTimer; },
    set stillTimer(v) { game.stillTimer = v; },
    get restTimer() { return game.restTimer; },
    set restTimer(v) { game.restTimer = v; },
  };
}

function startLevel(index) {
  game.mode = 'level';
  game.levelIndex = index;
  game.level = LEVELS[index];
  game.levelState = 'playing';
  game.resultShown = false;
  game.elapsed = 0;
  game.partsUsed = 0;
  game.partsBudget = game.level.budget;
  game.brokenCount = 0;
  game.testBall = null; game.starParts = null;
  game.flagX = 0; game.flagY = 0; game.goalX = 0; game.goalY = 0; game.goalR = 0;
  game.stillTimer = 0; game.restTimer = 0;
  game.world = makeWorld(game.level.id);
  game.parts = [];
  scatterDecor();
  game.level.setup(levelContext());
  game.paused = false;
  updateHud();
  showBanner(game.level.name, game.level.brief, '');
  SFX.click();
}

function startSandbox() {
  game.mode = 'sandbox';
  game.level = null;
  game.levelState = 'playing';
  game.resultShown = false;
  game.elapsed = 0;
  game.partsUsed = 0;
  game.partsBudget = 0;
  game.brokenCount = 0;
  game.testBall = null; game.starParts = null;
  game.world = makeWorld('sandbox');
  game.parts = [];
  scatterDecor();
  buildDemoScene();
  game.paused = false;
  updateHud();
  showBanner('Free Play Sandbox', 'Build anything. Beams, wheels, ropes, bombs and gravity zones — then break it all and rebuild it better.', '');
  SFX.click();
}

// The demo scene the sandbox opens on: a bridge, a tower with a cart on
// top, a hanging rope and a wheel already rolling, so the first frame is
// a built scene in motion, not an empty field.
function buildDemoScene() {
  const parts = game.parts;
  parts.push(...buildBridge(game.world, 120, 420, 560, 5));
  parts.push(...buildTower(game.world, 640, H - 60, 3, 100));
  parts.push(spawnBall(game.world, 240, 480, 16));
  parts.push(spawnCrate(game.world, 640, H - 60 - 3 * 52 - 30, 44));
  parts.push(...buildCart(game.world, 980, 560));
  const rope = spawnRope(game.world, 1060, 120, 1060, 300);
  parts.push(rope);
  parts.push(spawnBall(game.world, 1060, 320, 14));
  const zone = spawnGravityZone(game.world, 150, 150, 180, 130, -0.55);
  parts.push(zone);
  const zb = spawnBall(game.world, 240, 200, 13);
  parts.push(zb);
}

// ---------- spawning ----------

function spawnPart(kind, x, y, size, free) {
  let part = null;
  if (kind === 'beam') return null; // beams need two points; see placeBeam
  if (kind === 'ball') part = spawnBall(game.world, x, y, size || 16);
  else if (kind === 'crate') part = spawnCrate(game.world, x, y, size || 44);
  else if (kind === 'wheel') part = spawnWheel(game.world, x, y, size || 26);
  else if (kind === 'bomb') part = spawnBomb(game.world, x, y);
  else if (kind === 'zone') return null;
  if (!part) return null;
  game.parts.push(part);
  if (!free) {
    game.partsUsed += PART_COST[kind] || 1;
    game.score += 5;
  }
  weldNearbyParticles(game.world, part, 16);
  SFX.place();
  updateHud();
  return part;
}

function placeBeam(x1, y1, x2, y2) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 24) return;
  if (len > 320) {
    const t = 320 / len;
    x2 = x1 + (x2 - x1) * t; y2 = y1 + (y2 - y1) * t;
  }
  const part = spawnBeam(game.world, x1, y1, x2, y2, false);
  game.parts.push(part);
  // An end that lands on a cliff corner, ledge end or other static edge
  // pins there: a bridge deck anchored to both cliffs holds, a ramp
  // hung from a ledge stays put. An end resting on a static surface
  // (the ground, a cliff wall) pins to it too, so a beam can anchor a
  // structure instead of swinging from one pinned end like a pendulum.
  for (const end of [part.particles[0], part.particles[2]]) {
    for (const s of game.world.segments) {
      let pinned = false;
      for (const [sx, sy] of [[s.x1, s.y1], [s.x2, s.y2]]) {
        if (Math.hypot(end.x - sx, end.y - sy) < 26) pinned = true;
      }
      const dx = s.x2 - s.x1, dy = s.y2 - s.y1;
      const len2 = dx * dx + dy * dy || 1;
      let t = ((end.x - s.x1) * dx + (end.y - s.y1) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      if (Math.hypot(end.x - (s.x1 + dx * t), end.y - (s.y1 + dy * t)) < 14) pinned = true;
      if (pinned) {
        end.pinned = true; end.invMass = 0; end.px = end.x; end.py = end.y;
      }
    }
  }
  weldNearbyParticles(game.world, part, 16);
  game.partsUsed += PART_COST.beam;
  game.score += 10;
  SFX.snap();
  updateHud();
}

function placeRope(x1, y1, x2, y2) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 30) return;
  const part = spawnRope(game.world, x1, y1, x2, y2);
  game.parts.push(part);
  weldNearbyParticles(game.world, part, 16);
  game.partsUsed += PART_COST.rope;
  game.score += 8;
  SFX.snap();
  updateHud();
}

function placeZone(x1, y1, x2, y2) {
  const x = Math.min(x1, x2), y = Math.min(y1, y2);
  const w = Math.abs(x2 - x1), h = Math.abs(y2 - y1);
  if (w < 40 || h < 40) return;
  const strength = document.getElementById('zone-mode').value === 'heavy' ? 0.8 : -0.55;
  const part = spawnGravityZone(game.world, x, y, w, h, strength);
  game.parts.push(part);
  game.partsUsed += PART_COST.zone;
  game.score += 8;
  SFX.place();
  updateHud();
}

// ---------- input wiring ----------

function snapXY(x, y) {
  return {
    x: InputManager.snap(x, GRID, game.snapOn),
    y: InputManager.snap(y, GRID, game.snapOn),
  };
}

const input = new InputManager(canvas, {
  onDown(x, y) {
    AudioSys.unlock();
    startMusicOnce();
    const s = snapXY(x, y);
    if (game.tool === 'beam' || game.tool === 'rope' || game.tool === 'zone') {
      game.drag = { x1: s.x, y1: s.y };
      game.preview = { visible: true, kind: game.tool, x1: s.x, y1: s.y, x2: s.x, y2: s.y, x: s.x, y: s.y };
    } else if (game.tool === 'grab') {
      const p = particleAt(game.world, x, y, 30);
      if (p) { game.grabbed = p; p.grabbed = true; }
    } else if (game.tool === 'erase') {
      const part = partAt(game.parts, x, y, 26);
      if (part) {
        removePart(game.world, part);
        game.parts = game.parts.filter((q) => q !== part);
        SFX.click();
        renderer.bursts.spawnSeeded(x, y, 8, '#9aa0a6', 90, 42);
        updateHud();
      }
    } else {
      spawnPart(game.tool, s.x, s.y);
    }
  },
  onMove(x, y, down) {
    const s = snapXY(x, y);
    if (game.grabbed) {
      game.grabbed.x = x; game.grabbed.y = y;
      game.grabbed.px = x; game.grabbed.py = y;
    }
    if (down && game.drag) {
      game.preview = {
        visible: true, kind: game.tool,
        x1: game.drag.x1, y1: game.drag.y1, x2: s.x, y2: s.y,
        x: s.x, y: s.y,
        w: Math.abs(s.x - game.drag.x1), h: Math.abs(s.y - game.drag.y1),
        radius: game.tool === 'ball' ? 16 : game.tool === 'wheel' ? 26 : 16,
      };
    } else if (!down) {
      game.preview = { visible: true, kind: game.tool, x: s.x, y: s.y, radius: game.tool === 'ball' ? 16 : game.tool === 'wheel' ? 26 : 16 };
    }
  },
  onUp(x, y) {
    const s = snapXY(x, y);
    if (game.grabbed) { game.grabbed.grabbed = false; game.grabbed = null; }
    if (game.drag) {
      if (game.tool === 'beam') placeBeam(game.drag.x1, game.drag.y1, s.x, s.y);
      else if (game.tool === 'rope') placeRope(game.drag.x1, game.drag.y1, s.x, s.y);
      else if (game.tool === 'zone') placeZone(game.drag.x1, game.drag.y1, s.x, s.y);
      game.drag = null;
    }
    game.preview.visible = false;
  },
  onKey(e) {
    AudioSys.unlock();
    if (e.key === 'm' || e.key === 'M') { toggleMute(); return; }
    if (e.key === ' ') { e.preventDefault(); togglePause(); return; }
    if (e.key === 'r' || e.key === 'R') { resetScene(); return; }
    if (e.key === 'g' || e.key === 'G') { game.snapOn = !game.snapOn; updateHud(); return; }
    const idx = ['1', '2', '3', '4', '5', '6', '7', '8', '9'].indexOf(e.key);
    if (idx >= 0 && idx < TOOLS.length) selectTool(TOOLS[idx].id);
  },
});

function startMusicOnce() {
  if (game.musicStarted) return;
  game.musicStarted = true;
  Music.start('build');
}

// ---------- HUD / DOM ----------

const $ = (id) => document.getElementById(id);

function buildToolbar() {
  const bar = $('toolbar');
  TOOLS.forEach((t, i) => {
    const b = document.createElement('button');
    b.className = 'tool';
    b.dataset.tool = t.id;
    b.textContent = `${i + 1} ${t.label}`;
    b.title = t.hint;
    b.addEventListener('click', () => { AudioSys.unlock(); startMusicOnce(); selectTool(t.id); });
    bar.appendChild(b);
  });
  selectTool('beam');
}

function selectTool(id) {
  game.tool = id;
  document.querySelectorAll('.tool').forEach((b) => b.classList.toggle('active', b.dataset.tool === id));
  $('tool-hint').textContent = TOOLS.find((t) => t.id === id).hint;
  SFX.click();
}

function showBanner(title, text, kind) {
  const b = $('banner');
  b.querySelector('.banner-title').textContent = title;
  b.querySelector('.banner-text').textContent = text;
  b.className = 'banner show' + (kind ? ' ' + kind : '');
  clearTimeout(showBanner._t);
  showBanner._t = setTimeout(() => b.classList.remove('show'), 5200);
}

function updateHud() {
  $('score').textContent = `Score ${game.score}`;
  $('parts-used').textContent = game.mode === 'level'
    ? `Parts ${game.partsUsed}/${game.partsBudget}`
    : `Parts ${game.partsUsed}`;
  $('broken').textContent = `Broken ${game.brokenCount}`;
  $('snap-state').textContent = game.snapOn ? 'Snap ON (G)' : 'Snap OFF (G)';
  $('pause-btn').textContent = game.paused ? '▶ Resume' : '⏸ Pause';
  $('level-name').textContent = game.mode === 'level' ? game.level.name : 'Free Play Sandbox';
  $('level-brief').textContent = game.mode === 'level' ? game.level.brief : 'No budget, no timer — just build, break and rebuild.';
  const over = game.mode === 'level' && game.partsUsed > game.partsBudget;
  $('parts-used').classList.toggle('over', over);
}

function togglePause() {
  game.paused = !game.paused;
  updateHud();
  SFX.click();
}

function toggleMute() {
  const m = AudioSys.toggleMute();
  $('mute-btn').textContent = m ? '🔇 Muted' : '🔊 Sound';
}

function resetScene() {
  if (game.mode === 'level') startLevel(game.levelIndex);
  else startSandbox();
}

function clearScene() {
  game.world.clearDynamic();
  game.parts = [];
  game.partsUsed = 0;
  game.brokenCount = 0;
  game.testBall = null;
  game.levelState = 'playing';
  game.resultShown = false;
  // Re-add the level's fixed test pieces.
  if (game.mode === 'level') startLevel(game.levelIndex);
  updateHud();
  SFX.click();
}

function showResult(won) {
  game.resultShown = true;
  const overlay = $('result');
  const title = $('result-title');
  const text = $('result-text');
  const stars = $('result-stars');
  if (won) {
    const n = starsFor(game.level, game.partsUsed);
    title.textContent = '★ Challenge Complete! ★';
    text.textContent = `${game.level.name} — ${game.level.par} You used ${game.partsUsed} parts.`;
    stars.textContent = '★'.repeat(n) + '☆'.repeat(3 - n);
    game.score += n * 100;
    SFX.win();
    Music.stop();
  } else {
    title.textContent = 'It fell apart!';
    text.textContent = `${game.level.name} — the build failed. Change the design and try again.`;
    stars.textContent = '☆☆☆';
    SFX.lose();
  }
  overlay.classList.add('show');
  updateHud();
}

function hideResult() { $('result').classList.remove('show'); }

function wireButtons() {
  $('pause-btn').addEventListener('click', () => { AudioSys.unlock(); togglePause(); });
  $('reset-btn').addEventListener('click', () => { AudioSys.unlock(); resetScene(); });
  $('clear-btn').addEventListener('click', () => { AudioSys.unlock(); clearScene(); });
  $('mute-btn').addEventListener('click', () => { AudioSys.unlock(); startMusicOnce(); toggleMute(); });
  $('retry-btn').addEventListener('click', () => { hideResult(); resetScene(); });
  $('next-btn').addEventListener('click', () => {
    hideResult();
    if (game.levelIndex + 1 < LEVELS.length) startLevel(game.levelIndex + 1);
    else startSandbox();
  });
  $('sandbox-btn').addEventListener('click', () => { hideResult(); startSandbox(); });
  document.querySelectorAll('.level-btn').forEach((b) => {
    b.addEventListener('click', () => { hideResult(); startLevel(parseInt(b.dataset.level, 10)); });
  });
  if (AudioSys.isMuted()) $('mute-btn').textContent = '🔇 Muted';
}

function buildLevelButtons() {
  const wrap = $('level-list');
  LEVELS.forEach((lv, i) => {
    const b = document.createElement('button');
    b.className = 'level-btn';
    b.dataset.level = String(i);
    b.textContent = lv.name;
    wrap.appendChild(b);
  });
}

// ---------- scripted shots ----------
// ?shot=collapse|build|goal|sandbox — deterministic staged scenes so the
// screenshots show the game at its most dramatic, not an empty field.

function applyShotPreset() {
  if (!shotMode) return;
  hideResult();
  if (shotMode === 'collapse') {
    startSandbox();
    // A tall tower, a wrecking ball on a rope, a bomb about to go off:
    // advance the sim so the frame catches the collapse mid-fall.
    game.parts.push(...buildTower(game.world, 760, H - 60, 5, 110));
    const ball = spawnBall(game.world, 420, 180, 22);
    game.parts.push(ball);
    const rope = spawnRope(game.world, 420, 60, 420, 158);
    game.parts.push(rope);
    const bomb = spawnBomb(game.world, 700, 480);
    game.parts.push(bomb);
    bomb.bomb.fuse = 0.4;
    runSteps(150);
    game.paused = true;
    document.querySelector('.tool[data-tool="bomb"]').classList.add('active');
    showBanner('Mid-collapse!', 'The tower is coming down — beams snapping, joints glowing red.', 'bad');
  } else if (shotMode === 'build') {
    startLevel(0);
    // Deck beams anchored to the cliff tops (y=660 is ground level), with
    // diagonal struts braced to the cliff walls: the two triangles hold
    // the deck level instead of letting it swing down into the gap.
    placeBeam(430, 660, 560, 660);
    placeBeam(560, 660, 690, 660);
    placeBeam(560, 660, 430, 760);
    placeBeam(690, 660, 850, 760);
    game.preview = { visible: true, kind: 'beam', x1: 690, y1: 660, x2: 850, y2: 660, x: 850, y: 660 };
    runSteps(30);
    game.paused = true;
    selectTool('beam');
    showBanner('Bridge the Gap', 'Struts braced, two deck beams down — snap the last beam across the gap.', '');
  } else if (shotMode === 'goal') {
    startLevel(3);
    // Pre-build a trestle ramp: slope segments hung from the ledge
    // corner, each joint carried by a vertical support pinned to the
    // ground. Give the ball a nudge off the ledge and let the simulation
    // itself roll it home — the win overlay only appears when the
    // level's own win check fires.
    placeBeam(220, 300, 360, 390);
    placeBeam(360, 390, 500, 480);
    placeBeam(500, 480, 640, 570);
    placeBeam(640, 570, 780, 640);
    placeBeam(360, 390, 360, 660);
    placeBeam(500, 480, 500, 660);
    placeBeam(640, 570, 640, 660);
    const ball = game.testBall;
    ball.px = ball.x - 9; ball.py = ball.y;
    let won = false;
    for (let i = 0; i < 900 && !won; i++) {
      game.world.step(STEP);
      game.time += STEP;
      game.elapsed += STEP;
      if (game.level.checkWin(levelContext()) === 'won') won = true;
    }
    game.paused = true;
    if (won) { game.levelState = 'won'; showResult(true); }
    else showBanner('4 · Roll It Home', 'The ball is rolling down the ramp toward the goal ring.', '');
  } else if (shotMode === 'sandbox') {
    startSandbox();
    runSteps(120);
    game.paused = true;
    showBanner('Free Play Sandbox', 'A cart rolls, a rope swings, a low-g zone floats the ball — build anything.', '');
  }
  updateHud();
}

function runSteps(n) {
  for (let i = 0; i < n; i++) {
    game.world.step(STEP);
    game.time += STEP;
    game.elapsed += STEP;
  }
}

// ---------- main loop ----------

let last = performance.now();
let acc = 0;

function frame(now) {
  const frameMs = Math.min(now - last, 250);
  last = now;
  if (!game.paused) {
    acc += frameMs;
    while (acc >= STEP * 1000) {
      game.world.step(STEP);
      game.time += STEP;
      game.elapsed += STEP;
      acc -= STEP * 1000;
      if (game.mode === 'level' && game.levelState === 'playing') {
        const verdict = game.level.checkWin(levelContext());
        if (verdict === 'won') { game.levelState = 'won'; showResult(true); }
        else if (verdict === 'lost') { game.levelState = 'lost'; showResult(false); }
      }
    }
  }
  renderer.drawScene({
    world: game.world, parts: game.parts, level: game.level,
    time: game.time, W, H,
    preview: game.preview, snapOn: game.snapOn,
    grassTufts: game.grassTufts, dirtSpecks: game.dirtSpecks,
    flagX: game.flagX, flagY: game.flagY,
    goalX: game.goalX, goalY: game.goalY, goalR: game.goalR,
    testBall: game.testBall,
  });
  requestAnimationFrame(frame);
}

// ---------- boot ----------

// Debug hook: lets a headless probe read the live simulation state
// (broken-joint counts by kind, particle positions) without touching play.
window.TIMBERWORKS_DEBUG = game;

buildToolbar();
buildLevelButtons();
wireButtons();
if (shotMode) {
  applyShotPreset();
} else {
  startSandbox();
}
requestAnimationFrame(frame);
