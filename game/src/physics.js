// Timberworks physics core: a small verlet particle engine.
// One job: move particles, solve constraints, collide with the world.
// No DOM, no audio, no game rules here — levels and tools live elsewhere.

export const DT = 1 / 60;
export const WORLD_WIDTH = 1280;
export const WORLD_HEIGHT = 800;

/** A fresh, empty simulation. */
export function createWorld(width = WORLD_WIDTH, height = WORLD_HEIGHT) {
  return {
    width,
    height,
    gravity: { x: 0, y: 900 },
    particles: [],
    constraints: [],
    statics: [],
    zones: [],
    bombs: [],
    goal: null,
    finishX: null,
    targetZone: null,
    effects: [],
    events: [],
    broken: 0,
    time: 0,
    stats: { beamsPlaced: 0, spawned: 0, partsAdded: 0 },
  };
}

/** Remove every particle, constraint, static and marker from a world, keeping its size. */
export function clearWorld(world) {
  world.particles.length = 0;
  world.constraints.length = 0;
  world.statics.length = 0;
  world.zones.length = 0;
  world.bombs.length = 0;
  world.goal = null;
  world.finishX = null;
  world.targetZone = null;
  world.effects.length = 0;
  world.events.length = 0;
  world.broken = 0;
  world.time = 0;
  world.stats = { beamsPlaced: 0, spawned: 0, partsAdded: 0 };
}

export function addParticle(world, x, y, opts = {}) {
  const p = {
    x,
    y,
    px: x,
    py: y,
    r: opts.r ?? 4,
    invMass: opts.pinned ? 0 : 1 / (opts.mass ?? 1),
    pinned: !!opts.pinned,
    kind: opts.kind ?? 'point',
    beamId: opts.beamId ?? 0,
    dead: false,
    lastThud: -10,
  };
  world.particles.push(p);
  return p;
}

export function addConstraint(world, a, b, opts = {}) {
  const rest = opts.rest ?? Math.hypot(b.x - a.x, b.y - a.y);
  const c = {
    a,
    b,
    rest,
    kind: opts.kind ?? 'beam',
    breakStrain: opts.breakStrain ?? null,
    breakAbs: opts.breakAbs ?? null,
    unbreakable: !!opts.unbreakable,
    rope: !!opts.rope,
    beamId: opts.beamId ?? 0,
    dead: false,
  };
  world.constraints.push(c);
  return c;
}

export function addStatic(world, x1, y1, x2, y2, kind = 'ground') {
  const s = { x1, y1, x2, y2, kind };
  world.statics.push(s);
  return s;
}

function breakConstraint(world, c, x, y) {
  if (c.dead) return;
  c.dead = true;
  world.broken++;
  world.effects.push({ kind: 'dust', x, y, t: 0, life: 0.6, r: 10 });
  world.events.push({ type: 'snap', x, y });
}

/** A radial blast: throws particles, snaps nearby breakable constraints, leaves a flash. */
export function explodeAt(world, x, y, radius, power) {
  for (const p of world.particles) {
    if (p.dead || p.pinned) continue;
    const dx = p.x - x;
    const dy = p.y - y;
    const d = Math.hypot(dx, dy);
    if (d >= radius || d < 0.001) continue;
    const fall = 1 - d / radius;
    const vx = (dx / d) * power * fall;
    const vy = (dy / d) * power * fall - power * fall * 0.35;
    p.px = p.x - vx * DT;
    p.py = p.y - vy * DT;
  }
  for (const c of world.constraints) {
    if (c.dead || c.unbreakable) continue;
    const mx = (c.a.x + c.b.x) / 2;
    const my = (c.a.y + c.b.y) / 2;
    if (Math.hypot(mx - x, my - y) < radius * 0.9) breakConstraint(world, c, mx, my);
  }
  world.effects.push({ kind: 'flash', x, y, t: 0, life: 0.45, r: radius });
  world.events.push({ type: 'boom', x, y });
}

function gravityAt(world, p) {
  for (const z of world.zones) {
    if (p.x >= z.x && p.x <= z.x + z.w && p.y >= z.y && p.y <= z.y + z.h) {
      return z;
    }
  }
  return world.gravity;
}

function closestOnSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return { x: x1 + dx * t, y: y1 + dy * t, t };
}

function collideParticleStatic(world, p) {
  for (const s of world.statics) {
    const c = closestOnSegment(p.x, p.y, s.x1, s.y1, s.x2, s.y2);
    let dx = p.x - c.x;
    let dy = p.y - c.y;
    let d = Math.hypot(dx, dy);
    if (d >= p.r) continue;
    if (d < 0.001) {
      dx = 0;
      dy = -1;
      d = 1;
    }
    const nx = dx / d;
    const ny = dy / d;
    const push = p.r - d;
    p.x += nx * push;
    p.y += ny * push;
    // Rolling friction: damp the velocity along the surface tangent.
    const vx = p.x - p.px;
    const vy = p.y - p.py;
    const vn = vx * nx + vy * ny;
    let tx = vx - vn * nx;
    let ty = vy - vn * ny;
    const damp = p.kind === 'ball' ? 0.995 : 0.985;
    tx *= damp;
    ty *= damp;
    const speed = Math.hypot(vx, vy);
    if (speed > 170 && world.time - p.lastThud > 0.15) {
      p.lastThud = world.time;
      world.events.push({ type: 'thud', x: p.x, y: p.y, v: speed });
    }
    p.px = p.x - (vn * nx + tx);
    p.py = p.y - (vn * ny + ty);
    if (vn < 0) {
      p.px = p.x - tx;
      p.py = p.y - ty;
    }
  }
}

function collideParticles(world) {
  const ps = world.particles;
  for (let i = 0; i < ps.length; i++) {
    const a = ps[i];
    if (a.dead) continue;
    for (let j = i + 1; j < ps.length; j++) {
      const b = ps[j];
      if (b.dead) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const min = a.r + b.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2);
      if (d < 1) continue; // Coincident particles: no direction to push along.
      const overlap = (min - d) / d;
      const wSum = a.invMass + b.invMass;
      if (wSum === 0) continue;
      const wa = a.invMass / wSum;
      const wb = b.invMass / wSum;
      a.x -= dx * overlap * wa;
      a.y -= dy * overlap * wa;
      b.x += dx * overlap * wb;
      b.y += dy * overlap * wb;
    }
  }
}

function collideBeamStatics(world) {
  for (const c of world.constraints) {
    if (c.dead || (c.kind !== 'beam' && c.kind !== 'brace')) continue;
    for (const s of world.statics) {
      // Closest approach between the beam segment and the static segment,
      // checked through the four endpoint-to-segment distances.
      const ends = [
        closestOnSegment(c.a.x, c.a.y, s.x1, s.y1, s.x2, s.y2),
        closestOnSegment(c.b.x, c.b.y, s.x1, s.y1, s.x2, s.y2),
        closestOnSegment(s.x1, s.y1, c.a.x, c.a.y, c.b.x, c.b.y),
        closestOnSegment(s.x2, s.y2, c.a.x, c.a.y, c.b.x, c.b.y),
      ];
      let best = null;
      let bestD = Infinity;
      for (let k = 0; k < ends.length; k++) {
        const e = ends[k];
        const px = k === 0 ? c.a.x : k === 1 ? c.b.x : k === 2 ? s.x1 : s.x2;
        const py = k === 0 ? c.a.y : k === 1 ? c.b.y : k === 2 ? s.y1 : s.y2;
        const d = Math.hypot(px - e.x, py - e.y);
        if (d < bestD) {
          bestD = d;
          best = { px, py, cx: e.x, cy: e.y };
        }
      }
      if (!best || bestD < 2 || bestD >= 7) continue; // Degenerate or clear: leave it alone.
      let nx = best.px - best.cx;
      let ny = best.py - best.cy;
      const n = Math.hypot(nx, ny);
      if (n < 0.001) continue;
      nx /= n;
      ny /= n;
      const push = (7 - bestD) / 2;
      const wSum = c.a.invMass + c.b.invMass;
      if (wSum === 0) continue;
      c.a.x += nx * push * (c.a.invMass / wSum);
      c.a.y += ny * push * (c.a.invMass / wSum);
      c.b.x += nx * push * (c.b.invMass / wSum);
      c.b.y += ny * push * (c.b.invMass / wSum);
    }
  }
}

/** Balls roll on beams as capsules, not as beads: a ball resting on a beam
 *  touches the plank's whole span, so it can never slip between two beads. */
function collideBallBeams(world) {
  for (const p of world.particles) {
    if (p.dead || p.pinned || p.kind !== 'ball') continue;
    for (const c of world.constraints) {
      if (c.dead || (c.kind !== 'beam' && c.kind !== 'brace')) continue;
      const closest = closestOnSegment(p.x, p.y, c.a.x, c.a.y, c.b.x, c.b.y);
      const dx = p.x - closest.x;
      const dy = p.y - closest.y;
      const min = p.r + 4;
      const d = Math.hypot(dx, dy);
      if (d >= min || d < 0.001) continue;
      const nx = dx / d;
      const ny = dy / d;
      p.x += nx * (min - d);
      p.y += ny * (min - d);
      const vx = p.x - p.px;
      const vy = p.y - p.py;
      const vn = vx * nx + vy * ny;
      const tx = (vx - vn * nx) * 0.99;
      const ty = (vy - vn * ny) * 0.99;
      p.px = p.x - (vn * nx + tx);
      p.py = p.y - (vn * ny + ty);
      if (vn < 0) {
        p.px = p.x - tx;
        p.py = p.y - ty;
      }
    }
  }
}

function solveConstraints(world) {
  for (const c of world.constraints) {
    if (c.dead) continue;
    const dx = c.b.x - c.a.x;
    const dy = c.b.y - c.a.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.001) continue;
    if (c.rope && d < c.rest) continue; // A rope never pushes: slack is free.
    const diff = (d - c.rest) / d;
    if (!c.unbreakable) {
      if (c.breakAbs !== null && Math.abs(d - c.rest) > c.breakAbs) {
        breakConstraint(world, c, (c.a.x + c.b.x) / 2, (c.a.y + c.b.y) / 2);
        continue;
      }
      if (c.breakStrain !== null && Math.abs(d - c.rest) / c.rest > c.breakStrain) {
        breakConstraint(world, c, (c.a.x + c.b.x) / 2, (c.a.y + c.b.y) / 2);
        continue;
      }
    }
    const wSum = c.a.invMass + c.b.invMass;
    if (wSum === 0) continue;
    const wa = c.a.invMass / wSum;
    const wb = c.b.invMass / wSum;
    c.a.x += dx * diff * wa;
    c.a.y += dy * diff * wa;
    c.b.x -= dx * diff * wb;
    c.b.y -= dy * diff * wb;
  }
}

/** Advance the simulation one fixed step. */
export function stepWorld(world, dt = DT) {
  world.time += dt;

  for (const bomb of [...world.bombs]) {
    bomb.fuse -= dt;
    if (bomb.fuse <= 0) {
      world.bombs.splice(world.bombs.indexOf(bomb), 1);
      if (!bomb.p.dead) {
        bomb.p.dead = true;
        explodeAt(world, bomb.p.x, bomb.p.y, 150, 620);
      }
    }
  }

  for (const p of world.particles) {
    if (p.dead || p.pinned) continue;
    const g = gravityAt(world, p);
    const vx = (p.x - p.px) * 0.999;
    const vy = (p.y - p.py) * 0.999;
    p.px = p.x;
    p.py = p.y;
    p.x += vx + g.x * dt * dt;
    p.y += vy + g.y * dt * dt;
  }

  for (let i = 0; i < 12; i++) solveConstraints(world);

  for (const p of world.particles) {
    if (p.dead || p.pinned) continue;
    collideParticleStatic(world, p);
    if (p.x < p.r) p.x = p.r;
    if (p.x > world.width - p.r) p.x = world.width - p.r;
    if (p.y > world.height - p.r) p.y = world.height - p.r;
    if (p.y < p.r) p.y = p.r;
  }
  collideParticles(world);
  collideBeamStatics(world);
  collideBallBeams(world);

  for (const e of world.effects) e.t += dt;
  world.effects = world.effects.filter((e) => e.t < e.life);
}

/** Drop finished particles and constraints from the arrays. */
export function sweepWorld(world) {
  world.particles = world.particles.filter((p) => !p.dead);
  world.constraints = world.constraints.filter((c) => !c.dead);
}
