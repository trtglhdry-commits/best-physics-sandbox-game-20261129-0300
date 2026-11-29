// parts.js — every buildable part in Timberworks.
// Each factory adds particles + constraints to the world and returns a
// part record {kind, particles, constraints, ...} the game can move, erase
// or score. Parts combine: beams pin to crates, ropes tie wheels to beams,
// bombs break whatever is near them.

import { Particle, Constraint, GravityZone } from './physics.js';

export const PART_COST = { beam: 1, ball: 2, crate: 2, wheel: 3, rope: 1, bomb: 2, zone: 2 };

function link(world, a, b, kind, breakStrain) {
  const c = new Constraint(a, b, kind, breakStrain);
  world.addConstraint(c);
  return c;
}

export function spawnBeam(world, x1, y1, x2, y2, pinnedStart) {
  const a = world.addParticle(new Particle(x1, y1, 7, 2, !!pinnedStart));
  const b = world.addParticle(new Particle(x2, y2, 7, 2, false));
  const mid = world.addParticle(new Particle((x1 + x2) / 2, (y1 + y2) / 2, 5, 1, false));
  const cs = [
    link(world, a, mid, 'beam', 0.55),
    link(world, mid, b, 'beam', 0.55),
    link(world, a, b, 'beam', 0.55),
  ];
  return { kind: 'beam', particles: [a, mid, b], constraints: cs, x1, y1, x2, y2 };
}

export function spawnBall(world, x, y, radius) {
  const r = radius || 16;
  const p = world.addParticle(new Particle(x, y, r, 3, false));
  p.role = 'ball';
  return { kind: 'ball', particles: [p], constraints: [], radius: r };
}

export function spawnCrate(world, x, y, size) {
  const s = (size || 44) / 2;
  const pts = [
    world.addParticle(new Particle(x - s, y - s, 7, 2, false)),
    world.addParticle(new Particle(x + s, y - s, 7, 2, false)),
    world.addParticle(new Particle(x + s, y + s, 7, 2, false)),
    world.addParticle(new Particle(x - s, y + s, 7, 2, false)),
  ];
  for (const p of pts) p.role = 'crate';
  const cs = [
    link(world, pts[0], pts[1], 'crate', 0.6),
    link(world, pts[1], pts[2], 'crate', 0.6),
    link(world, pts[2], pts[3], 'crate', 0.6),
    link(world, pts[3], pts[0], 'crate', 0.6),
    link(world, pts[0], pts[2], 'crate', 0.6),
    link(world, pts[1], pts[3], 'crate', 0.6),
  ];
  return { kind: 'crate', particles: pts, constraints: cs, size: size || 44 };
}

export function spawnWheel(world, x, y, radius) {
  const r = radius || 26;
  const hub = world.addParticle(new Particle(x, y, 6, 2, false));
  hub.role = 'wheel-hub';
  const rim = [];
  const N = 8;
  for (let i = 0; i < N; i++) {
    const ang = (i / N) * Math.PI * 2;
    const p = world.addParticle(new Particle(x + Math.cos(ang) * r, y + Math.sin(ang) * r, 6, 1, false));
    p.role = 'wheel-rim';
    rim.push(p);
  }
  const cs = [];
  for (let i = 0; i < N; i++) {
    // Wheels never shatter: their rim and spokes hold no matter the load,
    // so only timber joints and beams break.
    cs.push(link(world, hub, rim[i], 'spoke', Infinity));
    cs.push(link(world, rim[i], rim[(i + 1) % N], 'rim', Infinity));
  }
  return { kind: 'wheel', particles: [hub, ...rim], constraints: cs, radius: r, hub };
}

export function spawnRope(world, x1, y1, x2, y2) {
  const dist = Math.hypot(x2 - x1, y2 - y1);
  const n = Math.max(3, Math.min(14, Math.round(dist / 18)));
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = world.addParticle(new Particle(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, 4, 0.6, false));
    p.role = 'rope';
    pts.push(p);
  }
  const cs = [];
  for (let i = 0; i < n; i++) cs.push(link(world, pts[i], pts[i + 1], 'rope', Infinity));
  return { kind: 'rope', particles: pts, constraints: cs };
}

export function spawnBomb(world, x, y) {
  const p = world.addParticle(new Particle(x, y, 12, 2, false));
  p.role = 'bomb';
  const bomb = { particle: p, fuse: 2.5, exploded: false, radius: 150 };
  world.bombs.push(bomb);
  return { kind: 'bomb', particles: [p], constraints: [], bomb };
}

export function spawnGravityZone(world, x, y, w, h, strength) {
  const zone = new GravityZone(x, y, w, h, strength);
  world.addGravityZone(zone);
  return { kind: 'zone', particles: [], constraints: [], zone };
}

// Snap two nearby free particles together with a joint, so a beam end
// pinned onto a crate corner or another beam end holds as one structure.
export function weldNearbyParticles(world, part, radius) {
  const made = [];
  for (const p of part.particles) {
    if (p.pinned) continue;
    for (const q of world.particles) {
      if (q === p || part.particles.includes(q)) continue;
      if (q.role === 'rope') continue;
      if (Math.hypot(q.x - p.x, q.y - p.y) < (radius || 14)) {
        const joint = link(world, p, q, 'joint', Infinity);
        joint.breakAbs = 8; // a weld holds while the two points stay close
        made.push(joint);
      }
    }
  }
  part.constraints.push(...made);
  return made;
}

export function removePart(world, part) {
  for (const c of part.constraints) c.broken = true;
  world.constraints = world.constraints.filter((c) => !part.constraints.includes(c));
  for (const p of part.particles) {
    const i = world.particles.indexOf(p);
    if (i >= 0) world.particles.splice(i, 1);
  }
  if (part.bomb) {
    const i = world.bombs.indexOf(part.bomb);
    if (i >= 0) world.bombs.splice(i, 1);
  }
  if (part.zone) {
    const i = world.zones.indexOf(part.zone);
    if (i >= 0) world.zones.splice(i, 1);
  }
}

// ---- preset structures (used by the demo scene and the level setups) ----

export function buildTower(world, baseX, baseY, floors, width) {
  const parts = [];
  const w = width || 90;
  let prevLeft = null, prevRight = null;
  const floorH = 52;
  for (let f = 0; f < floors; f++) {
    const y = baseY - f * floorH;
    const left = world.addParticle(new Particle(baseX - w / 2, y, 7, 2, false));
    const right = world.addParticle(new Particle(baseX + w / 2, y, 7, 2, false));
    if (f === 0) { left.pinned = false; }
    const cs = [];
    if (prevLeft) {
      cs.push(link(world, prevLeft, left, 'beam', 0.55));
      cs.push(link(world, prevRight, right, 'beam', 0.55));
      cs.push(link(world, prevLeft, right, 'beam', 0.55));
      cs.push(link(world, prevRight, left, 'beam', 0.55));
    }
    cs.push(link(world, left, right, 'beam', 0.55));
    parts.push({ kind: 'tower-floor', particles: [left, right], constraints: cs });
    prevLeft = left; prevRight = right;
  }
  return parts;
}

export function buildBridge(world, x1, x2, y, segments) {
  const parts = [];
  const n = segments || 6;
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const x = x1 + ((x2 - x1) * i) / n;
    const pinned = i === 0 || i === n;
    const p = world.addParticle(new Particle(x, y, 7, 2, pinned));
    pts.push(p);
  }
  const cs = [];
  for (let i = 0; i < n; i++) cs.push(link(world, pts[i], pts[i + 1], 'beam', 0.5));
  parts.push({ kind: 'bridge', particles: pts, constraints: cs });
  return parts;
}

export function buildCart(world, x, y) {
  const wheelA = spawnWheel(world, x - 34, y, 24);
  const wheelB = spawnWheel(world, x + 34, y, 24);
  // Deck ends sit directly above the wheel hubs so the weld catches them
  // and the cart holds together as one vehicle.
  const deck = spawnBeam(world, x - 34, y - 34, x + 34, y - 34, false);
  // Weld each deck end to its wheel's hub (the centre, which never moves
  // relative to the deck), not to rim particles: rims roll away and any
  // weld to them snaps the moment the wheel turns.
  for (const [end, wheel] of [[deck.particles[0], wheelA], [deck.particles[2], wheelB]]) {
    const joint = link(world, end, wheel.hub, 'joint', Infinity);
    joint.breakAbs = 8;
    deck.constraints.push(joint);
  }
  return [wheelA, wheelB, deck];
}
