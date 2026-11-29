// physics.js — the simulation core of Timberworks.
// A small deterministic verlet engine: point masses, distance constraints
// (beams, ropes, crate edges), circle collisions and static segments.
// One fixed timestep, one seeded PRNG: the same inputs always replay the
// same collapse. No Math.random, no Date.now anywhere in here.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Particle {
  constructor(x, y, radius, mass, pinned) {
    this.x = x; this.y = y;
    this.px = x; this.py = y;
    this.radius = radius;
    this.mass = mass;
    this.invMass = pinned ? 0 : 1 / mass;
    this.pinned = !!pinned;
    this.grabbed = false;
    this.resting = 0;
  }
}

export class Constraint {
  // A distance link between two particles. breakStrain is the stretch
  // ratio (current/rest) at which the joint snaps; Infinity never breaks.
  constructor(a, b, kind, breakStrain) {
    this.a = a; this.b = b;
    this.kind = kind || 'beam';
    this.rest = Math.hypot(b.x - a.x, b.y - a.y);
    this.breakStrain = breakStrain === undefined ? Infinity : breakStrain;
    this.broken = false;
    this.strain = 0;
    this.stress = 0; // smoothed strain, for the creak colour
  }
}

export class GravityZone {
  constructor(x, y, w, h, strength, label) {
    this.x = x; this.y = y; this.w = w; this.h = h;
    this.strength = strength; // negative = lifts, positive = extra pull
    this.label = label || (strength < 0 ? 'LOW-G' : 'HEAVY-G');
    this.phase = 0;
  }
  contains(px, py) {
    return px >= this.x && px <= this.x + this.w && py >= this.y && py <= this.y + this.h;
  }
}

export class PhysicsWorld {
  constructor(width, height, seed) {
    this.width = width;
    this.height = height;
    this.gravity = 980; // px / s^2
    this.particles = [];
    this.constraints = [];
    this.segments = []; // static {x1,y1,x2,y2} collision edges
    this.zones = [];
    this.bombs = []; // {particle, fuse, exploded}
    this.rng = mulberry32(seed || 12345);
    this.stepCount = 0;
    this.onBreak = null; // (constraint) => void
    this.onExplode = null; // (x, y, radius) => void
    this.onLand = null; // (particle, speed) => void
    this.iterations = 6;
    this.airDrag = 0.999;
  }

  addParticle(p) { this.particles.push(p); return p; }
  addConstraint(c) { this.constraints.push(c); return c; }

  addSegment(x1, y1, x2, y2) {
    const s = { x1, y1, x2, y2 };
    this.segments.push(s);
    return s;
  }

  addGravityZone(zone) { this.zones.push(zone); return zone; }

  clearDynamic() {
    this.particles.length = 0;
    this.constraints.length = 0;
    this.zones.length = 0;
    this.bombs.length = 0;
  }

  particleInZone(p) {
    for (const z of this.zones) if (z.contains(p.x, p.y)) return z;
    return null;
  }

  step(dt) {
    this.stepCount++;
    const g = this.gravity * dt * dt;
    for (const p of this.particles) {
      if (p.invMass === 0 || p.grabbed) { p.px = p.x; p.py = p.y; continue; }
      const vx = (p.x - p.px) * this.airDrag;
      const vy = (p.y - p.py) * this.airDrag;
      p.px = p.x; p.py = p.y;
      let gy = g;
      const zone = this.particleInZone(p);
      if (zone) gy = g * (1 + zone.strength);
      p.x += vx;
      p.y += vy + gy;
    }
    for (let i = 0; i < this.iterations; i++) this.solveConstraints();
    this.collideParticles();
    this.collideSegments();
    this.collideBeamSurfaces();
    this.constrainToBounds();
    this.updateBombs(dt);
    for (const z of this.zones) z.phase += dt;
  }

  solveConstraints() {
    for (const c of this.constraints) {
      if (c.broken) continue;
      const a = c.a, b = c.b;
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      const strain = c.breakAbs !== undefined
        ? Math.abs(dist - c.rest) / c.breakAbs
        : Math.abs(dist - c.rest) / c.rest;
      c.strain = strain;
      c.stress = c.stress * 0.9 + Math.min(strain * 6, 1) * 0.1;
      // Welds break on absolute stretch (px), not ratio: two particles
      // welded at the same spot have a rest length near zero, where a
      // ratio would read any separation as infinite strain.
      if (c.breakAbs !== undefined) {
        if (Math.abs(dist - c.rest) > c.breakAbs) {
          c.broken = true;
          if (this.onBreak) this.onBreak(c);
          continue;
        }
      } else if (c.breakStrain !== Infinity && strain > c.breakStrain) {
        c.broken = true;
        if (this.onBreak) this.onBreak(c);
        continue;
      }
      const diff = (dist - c.rest) / dist;
      const wSum = a.invMass + b.invMass;
      if (wSum === 0) continue;
      const wa = a.invMass / wSum, wb = b.invMass / wSum;
      const ox = dx * diff, oy = dy * diff;
      a.x += ox * wa; a.y += oy * wa;
      b.x -= ox * wb; b.y -= oy * wb;
    }
  }

  collideParticles() {
    const ps = this.particles;
    for (let i = 0; i < ps.length; i++) {
      const a = ps[i];
      for (let j = i + 1; j < ps.length; j++) {
        const b = ps[j];
        if (a.invMass === 0 && b.invMass === 0) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const min = a.radius + b.radius;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2);
        // Particles welded to the same spot sit ~0 apart: never let the
        // (min-d)/d push explode them — below 1 px they are one joint,
        // not a collision.
        if (d < 1) continue;
        const overlap = (min - d) / d;
        const wSum = a.invMass + b.invMass;
        const wa = a.invMass / wSum, wb = b.invMass / wSum;
        a.x -= dx * overlap * wa; a.y -= dy * overlap * wa;
        b.x += dx * overlap * wb; b.y += dy * overlap * wb;
      }
    }
  }

  // Beams, crates and bridges are solid surfaces: a ball or crate resting
  // on a beam collides with the beam's edge, not just its joints, so
  // ramps and decks actually carry weight.
  collideBeamSurfaces() {
    const solid = new Set(['beam', 'crate', 'bridge', 'tower-floor']);
    for (const c of this.constraints) {
      if (c.broken || !solid.has(c.kind)) continue;
      const a = c.a, b = c.b;
      const dx = b.x - a.x, dy = b.y - a.y;
      const len2 = dx * dx + dy * dy || 1;
      for (const p of this.particles) {
        if (p === a || p === b || p.invMass === 0) continue;
        if (p.role === 'rope' || p.role === 'wheel-rim') continue;
        // A particle welded to either end of this beam is part of the
        // beam: the surface must not shove it off.
        let weldedHere = false;
        for (const j of this.constraints) {
          if (j.kind !== 'joint' || j.broken) continue;
          if ((j.a === p && (j.b === a || j.b === b)) || (j.b === p && (j.a === a || j.a === b))) { weldedHere = true; break; }
        }
        if (weldedHere) continue;
        let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const cx = a.x + dx * t, cy = a.y + dy * t;
        const ox = p.x - cx, oy = p.y - cy;
        const d = Math.hypot(ox, oy);
        const min = p.radius + 5;
        // A beam's own middle particle sits exactly on its beam: never
        // push it off, or the beam fights itself apart.
        if (d < 2) continue;
        if (d < min) {
          const push = (min - d) / d;
          p.x += ox * push; p.y += oy * push;
        } else if (d <= 0.0001) {
          p.y = cy - min;
        }
      }
    }
  }

  collideSegments() {
    for (const p of this.particles) {
      if (p.invMass === 0) continue;
      for (const s of this.segments) {
        const dx = s.x2 - s.x1, dy = s.y2 - s.y1;
        const len2 = dx * dx + dy * dy || 1;
        let t = ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const cx = s.x1 + dx * t, cy = s.y1 + dy * t;
        const ox = p.x - cx, oy = p.y - cy;
        const d = Math.hypot(ox, oy);
        if (d < p.radius && d > 0.0001) {
          const push = (p.radius - d) / d;
          p.x += ox * push; p.y += oy * push;
          const impact = Math.hypot(p.x - p.px, p.y - p.py);
          if (impact > 9 && this.onLand) this.onLand(p, impact);
          // Rolling friction on a surface: bleed off horizontal speed
          // so a ball that rolls home actually stops in the goal ring
          // instead of sailing past it.
          p.px = p.x - (p.x - p.px) * 0.94;
        } else if (d <= 0.0001) {
          p.y = cy - p.radius;
        }
      }
    }
  }

  constrainToBounds() {
    for (const p of this.particles) {
      if (p.invMass === 0) continue;
      if (p.x < p.radius) p.x = p.radius;
      if (p.x > this.width - p.radius) p.x = this.width - p.radius;
      if (p.y > this.height - p.radius) {
        p.y = this.height - p.radius;
        const impact = Math.hypot(p.x - p.px, p.y - p.py);
        if (impact > 9 && this.onLand) this.onLand(p, impact);
        p.px = p.x - (p.x - p.px) * 0.94;
      }
      if (p.y < p.radius) p.y = p.radius;
    }
  }

  updateBombs(dt) {
    for (const bomb of this.bombs) {
      if (bomb.exploded) continue;
      bomb.fuse -= dt;
      if (bomb.fuse <= 0) this.detonateBomb(bomb);
    }
  }

  detonateBomb(bomb) {
    bomb.exploded = true;
    const p = bomb.particle;
    const R = bomb.radius;
    for (const q of this.particles) {
      if (q === p || q.invMass === 0) continue;
      const dx = q.x - p.x, dy = q.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < R) {
        const force = (1 - d / R) * 26;
        q.x += (dx / d) * force;
        q.y += (dy / d) * force - 4;
      }
    }
    for (const c of this.constraints) {
      const mx = (c.a.x + c.b.x) / 2, my = (c.a.y + c.b.y) / 2;
      if (Math.hypot(mx - p.x, my - p.y) < R * 0.7 && !c.broken) {
        c.broken = true;
        if (this.onBreak) this.onBreak(c);
      }
    }
    if (this.onExplode) this.onExplode(p.x, p.y, R);
  }

  // How far the structure has sagged / moved: used by level win checks.
  maxParticleSpeed() {
    let m = 0;
    for (const p of this.particles) {
      const s = Math.hypot(p.x - p.px, p.y - p.py);
      if (s > m) m = s;
    }
    return m;
  }

  countIntactConstraints() {
    let n = 0;
    for (const c of this.constraints) if (!c.broken) n++;
    return n;
  }
}
