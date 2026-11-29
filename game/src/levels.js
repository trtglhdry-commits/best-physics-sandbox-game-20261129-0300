// Timberworks levels: four challenges and a free-play yard.
// Each level builds its own statics and starter parts into a cleared world
// and names how the win is checked. Nothing here draws or listens.

import { addStatic, clearWorld } from './physics.js';
import { makeBall, makeBeam, makeCart, makeCrate, makeRope, makeWheel } from './parts.js';

/** A tiny deterministic random source, so a level builds the same every run. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function ground(world) {
  addStatic(world, 0, 760, 1280, 760, 'ground');
}

function ballSpeed(ball) {
  return Math.hypot(ball.x - ball.px, ball.y - ball.py) * 60;
}

function ballInGoal(world) {
  const g = world.goal;
  const ball = world.levelData?.ball;
  if (!g || !ball || ball.dead) return false;
  return Math.hypot(ball.x - g.x, ball.y - g.y) < g.r && ballSpeed(ball) < 80;
}

export const LEVELS = [
  {
    id: 'bridge',
    name: '1 · Bridge the Gap',
    hint: 'Beam across the gap (drag), then fling the ball across with Select (1) — drag fast to throw. A backstop past the ring catches it.',
    build(world) {
      ground(world);
      addStatic(world, 0, 620, 400, 620, 'cliff');
      addStatic(world, 880, 620, 1280, 620, 'cliff');
      addStatic(world, 400, 620, 400, 760, 'cliff');
      addStatic(world, 880, 620, 880, 760, 'cliff');
      addStatic(world, 1140, 536, 1140, 620, 'backstop');
      const ball = makeBall(world, 200, 560, 16);
      world.goal = { x: 1100, y: 584, r: 44 };
      return { ball };
    },
    check(world) {
      if (!ballInGoal(world)) return null;
      const n = world.stats.beamsPlaced;
      return { stars: n <= 8 ? 3 : n <= 14 ? 2 : 1 };
    },
  },
  {
    id: 'topple',
    name: '2 · Topple the Tower',
    hint: 'Drop balls and bombs (click to spawn) and knock tower pieces into the marked zone.',
    build(world, rng) {
      ground(world);
      addStatic(world, 820, 640, 1240, 640, 'platform');
      const jitter = () => (rng() - 0.5) * 6;
      makeCrate(world, 1000 + jitter(), 622, 36);
      makeCrate(world, 1000 + jitter(), 586, 36);
      makeCrate(world, 1000 + jitter(), 550, 36);
      makeBeam(world, 950, 532, 1050, 532, {});
      makeBeam(world, 960, 528, 1000, 470, {});
      makeBeam(world, 1040, 528, 1000, 470, {});
      world.targetZone = { x: 820, y: 660, w: 420, h: 100 };
      return {};
    },
    check(world) {
      const z = world.targetZone;
      if (!z) return null;
      let inside = 0;
      for (const p of world.particles) {
        if (p.dead || p.kind !== 'crate') continue;
        if (p.x >= z.x && p.x <= z.x + z.w && p.y >= z.y && p.y <= z.y + z.h) inside++;
      }
      if (inside < 4) return null;
      const n = world.stats.spawned;
      return { stars: n <= 3 ? 3 : n <= 5 ? 2 : 1 };
    },
  },
  {
    id: 'rollhome',
    name: '3 · Roll Home',
    hint: 'Build a ramp from the ledge across the pit so the ball rolls down into the golden ring. Fling the ball with Select (1) to set it rolling.',
    build(world) {
      addStatic(world, 0, 760, 640, 760, 'ground');
      addStatic(world, 900, 760, 1280, 760, 'ground');
      addStatic(world, 0, 180, 260, 180, 'ledge');
      addStatic(world, 480, 520, 700, 520, 'ledge');
      addStatic(world, 1100, 600, 1100, 760, 'backstop');
      const ball = makeBall(world, 120, 130, 16);
      world.goal = { x: 1050, y: 716, r: 48 };
      return { ball };
    },
    check(world) {
      if (!ballInGoal(world)) return null;
      const n = world.stats.beamsPlaced;
      return { stars: n <= 6 ? 3 : n <= 12 ? 2 : 1 };
    },
  },
  {
    id: 'cart',
    name: '4 · Cart Run',
    hint: 'The cart is built. Add beams, balls or bombs to push it past the checkered line.',
    build(world) {
      ground(world);
      makeCart(world, 180, 736);
      makeCrate(world, 620, 742, 36);
      makeCrate(world, 660, 742, 36);
      world.finishX = 1100;
      return {};
    },
    check(world) {
      for (const p of world.particles) {
        if (!p.dead && p.kind === 'hub' && p.x > (world.finishX ?? Infinity)) {
          const n = world.stats.partsAdded;
          return { stars: n <= 6 ? 3 : n <= 12 ? 2 : 1 };
        }
      }
      return null;
    },
  },
];

export const FREE_PLAY = {
  id: 'free',
  name: 'Free Play',
  hint: 'No goal, no timer — build whatever holds together, then break it.',
  build(world) {
    ground(world);
    makeCrate(world, 900, 742, 36);
    makeCrate(world, 900, 706, 36);
    makeCrate(world, 900, 670, 36);
    makeBeam(world, 850, 652, 950, 652, {});
    makeRope(world, 300, 8, 300, 230);
    makeBall(world, 300, 250, 16);
    makeWheel(world, 520, 734, 26);
    makeBall(world, 620, 700, 16);
    makeBall(world, 660, 700, 14);
    return {};
  },
  check() {
    return null;
  },
};

/** Clear the world and build a level (or free play) into it. */
export function loadLevel(world, def, seed = 1337) {
  clearWorld(world);
  const rng = mulberry32(seed);
  world.levelData = def.build(world, rng) ?? {};
  world.levelData.def = def;
  return world.levelData;
}
