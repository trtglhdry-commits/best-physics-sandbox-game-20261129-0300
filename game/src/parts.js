// Timberworks parts: every thing the player can build or spawn.
// Each factory adds particles and constraints to the world and returns them.
// Long beams are split into short spans so they bend and break in pieces.

import { addConstraint, addParticle } from './physics.js';

let nextBeamId = 1;

function beamId() {
  return nextBeamId++;
}

/**
 * A timber beam between two points. Long beams are split into spans of at
 * most 36 px joined at mid particles, so a long span sags instead of acting
 * like one rigid rod — and the beads sit close enough that a rolling ball
 * cannot slip between them. `counted` marks beams the player placed (levels use
 * it for the star rating).
 */
export function makeBeam(world, x1, y1, x2, y2, opts = {}) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const spans = Math.max(1, Math.ceil(len / 36));
  const id = beamId();
  const pts = [];
  for (let i = 0; i <= spans; i++) {
    const t = i / spans;
    pts.push(
      addParticle(world, x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, {
        r: 5,
        mass: 0.6,
        kind: 'beam',
        beamId: id,
      }),
    );
  }
  const cons = [];
  for (let i = 0; i < spans; i++) {
    cons.push(
      addConstraint(world, pts[i], pts[i + 1], {
        kind: 'beam',
        breakStrain: 0.5,
        beamId: id,
      }),
    );
  }
  // Second-neighbour braces: a beam is a plank, not a rope. Without them a
  // chain of spans buckles sideways under compression and a whole truss
  // sags until its joints tear apart; with them the beam holds its line.
  for (let i = 0; i + 2 <= spans; i++) {
    cons.push(
      addConstraint(world, pts[i], pts[i + 2], {
        kind: 'brace',
        breakStrain: 0.5,
        beamId: id,
      }),
    );
  }
  if (opts.pinEnds) anchorBeamEnds(world, pts);
  if (opts.counted) world.stats.beamsPlaced++;
  world.stats.partsAdded++;
  return { particles: pts, constraints: cons, beamId: id };
}

/**
 * Anchor a fresh beam's ends: an end near a static surface pins to it, and
 * an end near another beam's bead welds to it, so spans join into one
 * structure instead of falling as loose sticks. Without this a bridge
 * dragged between two cliffs would simply drop into the gap.
 */
export function anchorBeamEnds(world, pts) {
  for (const end of [pts[0], pts[pts.length - 1]]) {
    for (const s of world.statics) {
      const dx = s.x2 - s.x1;
      const dy = s.y2 - s.y1;
      const len2 = dx * dx + dy * dy;
      let t = len2 === 0 ? 0 : ((end.x - s.x1) * dx + (end.y - s.y1) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const cx = s.x1 + dx * t;
      const cy = s.y1 + dy * t;
      if (Math.hypot(end.x - cx, end.y - cy) < 16) {
        end.pinned = true;
        end.invMass = 0;
        break;
      }
    }
    if (end.pinned) continue;
    for (const p of world.particles) {
      if (p === end || p.dead || p.pinned) continue;
      if (p.kind !== 'beam' && p.kind !== 'crate') continue;
      if (p.beamId === end.beamId) continue;
      if (Math.hypot(p.x - end.x, p.y - end.y) < 10) {
        weld(world, end, p);
        break;
      }
    }
  }
}

/** A heavy steel ball that rolls, bounces and knocks things over. */
export function makeBall(world, x, y, r = 16) {
  const p = addParticle(world, x, y, { r, mass: (r * r) / 64, kind: 'ball' });
  world.stats.spawned++;
  world.stats.partsAdded++;
  return p;
}

/** A wooden crate: four corners, plank edges and two diagonal braces. */
export function makeCrate(world, x, y, size = 36) {
  const h = size / 2;
  const id = beamId();
  const corners = [
    addParticle(world, x - h, y - h, { r: 4, mass: 0.7, kind: 'crate', beamId: id }),
    addParticle(world, x + h, y - h, { r: 4, mass: 0.7, kind: 'crate', beamId: id }),
    addParticle(world, x + h, y + h, { r: 4, mass: 0.7, kind: 'crate', beamId: id }),
    addParticle(world, x - h, y + h, { r: 4, mass: 0.7, kind: 'crate', beamId: id }),
  ];
  const cons = [];
  for (let i = 0; i < 4; i++) {
    cons.push(
      addConstraint(world, corners[i], corners[(i + 1) % 4], {
        kind: 'beam',
        breakStrain: 0.35,
        beamId: id,
      }),
    );
  }
  cons.push(addConstraint(world, corners[0], corners[2], { kind: 'brace', breakStrain: 0.5, beamId: id }));
  cons.push(addConstraint(world, corners[1], corners[3], { kind: 'brace', breakStrain: 0.5, beamId: id }));
  world.stats.spawned++;
  world.stats.partsAdded++;
  return { particles: corners, constraints: cons };
}

/**
 * A wheel: a hub, eight rim beads and spokes. Rim and spokes never break —
 * a wheel that shatters under its own load is no wheel at all.
 */
export function makeWheel(world, x, y, r = 26) {
  const hub = addParticle(world, x, y, { r: 6, mass: 1.2, kind: 'hub' });
  const rim = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    rim.push(
      addParticle(world, x + Math.cos(a) * r, y + Math.sin(a) * r, {
        r: 5,
        mass: 0.5,
        kind: 'rim',
      }),
    );
  }
  const cons = [];
  for (let i = 0; i < 8; i++) {
    cons.push(addConstraint(world, rim[i], rim[(i + 1) % 8], { kind: 'rim', unbreakable: true }));
    cons.push(addConstraint(world, hub, rim[i], { kind: 'spoke', unbreakable: true }));
  }
  world.stats.spawned++;
  world.stats.partsAdded++;
  return { hub, rim, constraints: cons };
}

/** A rope: a chain of beads that pulls but never pushes. */
export function makeRope(world, x1, y1, x2, y2) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const n = Math.max(2, Math.ceil(len / 14));
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push(
      addParticle(world, x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, {
        r: 3,
        mass: 0.25,
        kind: 'rope',
        pinned: i === 0,
      }),
    );
  }
  const cons = [];
  for (let i = 0; i < n; i++) {
    cons.push(
      addConstraint(world, pts[i], pts[i + 1], {
        kind: 'rope',
        rope: true,
        breakStrain: 0.6,
      }),
    );
  }
  world.stats.partsAdded++;
  return { particles: pts, constraints: cons };
}

/** A bomb: sits where dropped, ticks for a little over a second, then pops. */
export function makeBomb(world, x, y) {
  const p = addParticle(world, x, y, { r: 10, mass: 1.5, kind: 'bomb' });
  world.bombs.push({ p, fuse: 1.2 });
  world.stats.spawned++;
  world.stats.partsAdded++;
  return p;
}

/** A gravity zone: a rectangle inside which gravity points somewhere else. */
export function makeGravityZone(world, x, y, w, h, gx = 0, gy = -500) {
  const z = { x, y, w, h, gx, gy };
  world.zones.push(z);
  world.stats.partsAdded++;
  return z;
}

/**
 * A weld: pins two particles together with an absolute break limit. Welds
 * use an absolute stretch limit instead of a ratio, because a weld whose
 * rest length is near zero would snap under any ratio at all.
 */
export function weld(world, a, b) {
  return addConstraint(world, a, b, { kind: 'weld', breakAbs: 20 });
}

/** A cart: two wheels and a timber deck welded to the hubs, not the rims. */
export function makeCart(world, x, y) {
  const front = makeWheel(world, x + 34, y, 24);
  const back = makeWheel(world, x - 34, y, 24);
  const deck = makeBeam(world, x - 52, y - 34, x + 52, y - 34, {});
  weld(world, deck.particles[0], back.hub);
  weld(world, deck.particles[deck.particles.length - 1], front.hub);
  return { front, back, deck };
}

/**
 * Erase whatever part sits nearest a point: the particle and every
 * constraint touching it (and a bomb's fuse with it). Returns true if
 * anything was removed.
 */
export function removePartAt(world, x, y, radius = 26) {
  let best = null;
  let bestD = radius;
  for (const p of world.particles) {
    if (p.dead || p.pinned) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  if (!best) return false;
  best.dead = true;
  for (const c of world.constraints) {
    if (c.a === best || c.b === best) c.dead = true;
  }
  world.bombs = world.bombs.filter((b) => b.p !== best);
  return true;
}
