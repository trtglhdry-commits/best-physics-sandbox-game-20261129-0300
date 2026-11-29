// render.js — everything the player sees.
// Canvas scene (sky, hills, terrain, zones, parts, particles, force
// effects) plus the pooled particle bursts and the screen shake. All
// drawing reads the fixed-step state only, so a replay draws identically.

export class ParticleBurst {
  constructor() {
    this.items = [];
    for (let i = 0; i < 240; i++) {
      this.items.push({ alive: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 2, color: '#fff' });
    }
  }
  spawn(x, y, count, color, speed, up) {
    let made = 0;
    for (const it of this.items) {
      if (made >= count) break;
      if (it.alive) continue;
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.4 + Math.random() * 0.8);
      it.alive = true;
      it.x = x; it.y = y;
      it.vx = Math.cos(a) * s; it.vy = Math.sin(a) * s - (up || 0);
      it.max = 0.5 + Math.random() * 0.6; it.life = it.max;
      it.size = 2 + Math.random() * 4;
      it.color = color;
      made++;
    }
  }
  // Deterministic variant for scripted shots: seeded angles, no Math.random.
  spawnSeeded(x, y, count, color, speed, seed) {
    let s = seed >>> 0;
    const rnd = () => {
      s |= 0; s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    let made = 0;
    for (const it of this.items) {
      if (made >= count) break;
      if (it.alive) continue;
      const a = rnd() * Math.PI * 2;
      const sp = speed * (0.4 + rnd() * 0.8);
      it.alive = true; it.x = x; it.y = y;
      it.vx = Math.cos(a) * sp; it.vy = Math.sin(a) * sp - 60;
      it.max = 0.5 + rnd() * 0.6; it.life = it.max;
      it.size = 2 + rnd() * 4; it.color = color;
      made++;
    }
  }
  update(dt) {
    for (const it of this.items) {
      if (!it.alive) continue;
      it.life -= dt;
      if (it.life <= 0) { it.alive = false; continue; }
      it.vy += 500 * dt;
      it.x += it.vx * dt; it.y += it.vy * dt;
    }
  }
  draw(ctx) {
    for (const it of this.items) {
      if (!it.alive) continue;
      ctx.globalAlpha = Math.max(0, it.life / it.max);
      ctx.fillStyle = it.color;
      ctx.fillRect(it.x - it.size / 2, it.y - it.size / 2, it.size, it.size);
    }
    ctx.globalAlpha = 1;
  }
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.shake = 0;
    this.flash = 0;
    this.flashColor = '#ffffff';
    this.bursts = new ParticleBurst();
    this.clouds = [
      { x: 120, y: 90, s: 1.2 }, { x: 480, y: 60, s: 0.9 },
      { x: 860, y: 110, s: 1.4 }, { x: 1120, y: 70, s: 0.8 },
    ];
  }

  addShake(amount) { this.shake = Math.min(18, this.shake + amount); }
  addFlash(color, amount) { this.flash = Math.max(this.flash, amount); this.flashColor = color; }

  drawScene(state) {
    const { ctx, canvas } = this;
    const W = canvas.width, H = canvas.height;
    ctx.save();
    if (this.shake > 0.3) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
      this.shake *= 0.88;
    }
    this.drawSky(ctx, W, H, state.time);
    this.drawTerrain(ctx, state);
    this.drawZones(ctx, state);
    this.drawGoalMarkers(ctx, state);
    this.drawConstraints(ctx, state);
    this.drawParticles(ctx, state);
    this.drawPreview(ctx, state);
    this.bursts.update(1 / 60);
    this.bursts.draw(ctx);
    ctx.restore();
    if (this.flash > 0.01) {
      ctx.globalAlpha = Math.min(0.5, this.flash);
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
      this.flash *= 0.85;
    }
  }

  drawSky(ctx, W, H, time) {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#7ec8f2');
    sky.addColorStop(0.55, '#bfe6f7');
    sky.addColorStop(1, '#fdf3d0');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    // Sun with a soft halo.
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath(); ctx.arc(1120, 90, 42, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,243,176,0.35)';
    ctx.beginPath(); ctx.arc(1120, 90, 64, 0, Math.PI * 2); ctx.fill();
    // Drifting clouds.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const c of this.clouds) {
      const cx = ((c.x + time * 6) % (W + 200)) - 100;
      ctx.beginPath();
      ctx.ellipse(cx, c.y, 56 * c.s, 18 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 34 * c.s, c.y + 6, 40 * c.s, 14 * c.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Distant hills.
    ctx.fillStyle = '#8fc98a';
    ctx.beginPath();
    ctx.moveTo(0, H - 180);
    ctx.quadraticCurveTo(220, H - 320, 480, H - 190);
    ctx.quadraticCurveTo(760, H - 300, 1040, H - 200);
    ctx.quadraticCurveTo(1180, H - 240, W, H - 190);
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6fb56a';
    ctx.beginPath();
    ctx.moveTo(0, H - 120);
    ctx.quadraticCurveTo(300, H - 220, 640, H - 130);
    ctx.quadraticCurveTo(960, H - 210, W, H - 120);
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
  }

  drawTerrain(ctx, state) {
    const groundY = state.H - 60;
    ctx.fillStyle = '#7a5230';
    ctx.fillRect(0, groundY, state.W, 60);
    ctx.fillStyle = '#5da24a';
    ctx.fillRect(0, groundY, state.W, 14);
    // Grass tufts and dirt speckles (seeded positions, fixed per level).
    ctx.fillStyle = '#4c8a3d';
    for (const gx of state.grassTufts) {
      ctx.fillRect(gx, groundY - 4, 3, 6);
      ctx.fillRect(gx + 4, groundY - 6, 3, 8);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    for (const d of state.dirtSpecks) ctx.fillRect(d[0], groundY + 18 + d[1], 4, 3);
    // Static segments (gap walls, ledge) drawn as timber.
    for (const s of state.world.segments) {
      if (s.y1 === groundY && s.y2 === groundY) continue;
      ctx.strokeStyle = '#6b4423';
      ctx.lineWidth = 10;
      ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke();
      ctx.strokeStyle = '#8a5a30';
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke();
    }
  }

  drawZones(ctx, state) {
    for (const z of state.world.zones) {
      const pulse = 0.10 + 0.05 * Math.sin(z.phase * 3);
      ctx.fillStyle = z.strength < 0 ? `rgba(120,180,255,${pulse + 0.08})` : `rgba(255,120,80,${pulse + 0.08})`;
      ctx.fillRect(z.x, z.y, z.w, z.h);
      ctx.strokeStyle = z.strength < 0 ? '#4a90e2' : '#e2583e';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(z.x, z.y, z.w, z.h);
      ctx.setLineDash([]);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(z.label + (z.strength < 0 ? '  ↑ floats' : '  ↓ heavy'), z.x + z.w / 2, z.y + 24);
      // Rising / falling motes show the force direction.
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      for (let i = 0; i < 6; i++) {
        const mx = z.x + ((i * 37 + 20) % z.w);
        const my = z.y + ((z.phase * 40 + i * 31) % z.h);
        ctx.beginPath(); ctx.arc(mx, z.strength < 0 ? z.y + z.h - ((z.phase * 40 + i * 31) % z.h) : my, 3, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  drawGoalMarkers(ctx, state) {
    const level = state.level;
    if (!level) return;
    if (level.id === 'tower' && state.flagX) {
      ctx.strokeStyle = '#8a5a30';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(state.flagX, state.flagY + 90); ctx.lineTo(state.flagX, state.flagY); ctx.stroke();
      ctx.fillStyle = '#e23b3b';
      ctx.beginPath();
      ctx.moveTo(state.flagX, state.flagY);
      ctx.lineTo(state.flagX + 44, state.flagY + 12);
      ctx.lineTo(state.flagX, state.flagY + 26);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#7a2e2e';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('FLAG — build up to here', state.flagX + 52, state.flagY + 16);
    }
    if (level.id === 'rollhome' && state.goalX) {
      const pulse = 1 + 0.06 * Math.sin(state.time * 4);
      ctx.strokeStyle = '#ffd23e';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(state.goalX, state.goalY - 22, state.goalR * pulse, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(255,210,62,0.25)';
      ctx.beginPath(); ctx.arc(state.goalX, state.goalY - 22, state.goalR * pulse, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7a5b00';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('GOAL', state.goalX, state.goalY - state.goalR - 10);
    }
    if (level.id === 'bridge' && state.testBall) {
      ctx.fillStyle = '#7a5b00';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('▼  ROLL THE BALL ACROSS  ▼', 640, 120);
    }
  }

  drawConstraints(ctx, state) {
    for (const c of state.world.constraints) {
      if (c.broken) continue;
      const a = c.a, b = c.b;
      if (c.kind === 'beam' || c.kind === 'crate' || c.kind === 'tower-floor' || c.kind === 'bridge') {
        const w = c.kind === 'crate' ? 9 : 11;
        ctx.strokeStyle = c.kind === 'crate' ? '#c98f3d' : '#a06a2c';
        ctx.lineWidth = w;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        // Wood grain + stress colour: a straining joint glows red.
        ctx.strokeStyle = c.stress > 0.45 ? `rgba(226,59,59,${0.4 + c.stress * 0.5})` : 'rgba(255,220,150,0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        // Bolts at the ends.
        ctx.fillStyle = '#5b3a17';
        ctx.beginPath(); ctx.arc(a.x, a.y, 3, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(b.x, b.y, 3, 0, Math.PI * 2); ctx.fill();
      } else if (c.kind === 'rope') {
        ctx.strokeStyle = '#8a6d3b';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      } else if (c.kind === 'spoke' || c.kind === 'rim') {
        ctx.strokeStyle = c.kind === 'spoke' ? '#7d7468' : '#3d3a35';
        ctx.lineWidth = c.kind === 'spoke' ? 3 : 6;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      } else if (c.kind === 'joint') {
        ctx.fillStyle = '#e23b3b';
        ctx.beginPath(); ctx.arc((a.x + b.x) / 2, (a.y + b.y) / 2, 4, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  drawParticles(ctx, state) {
    for (const p of state.world.particles) {
      if (p.role === 'rope' || p.role === 'wheel-rim' || p.role === 'wheel-hub') continue;
      if (p.role === 'ball') {
        this.drawSteelBall(ctx, p);
      } else if (p.role === 'bomb') {
        this.drawBomb(ctx, p, state);
      } else if (p.role === 'star') {
        this.drawStarBlock(ctx, p);
      } else if (p.role === 'crate') {
        this.drawCrateCorner(ctx, p);
      } else {
        // Beam / tower joints.
        ctx.fillStyle = '#8a5a30';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#c98f3d';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.radius - 3, 0, Math.PI * 2); ctx.fill();
      }
    }
    // Wheels drawn as whole discs over their rim particles.
    for (const part of state.parts) {
      if (part.kind !== 'wheel') continue;
      const hub = part.hub;
      ctx.fillStyle = '#3d3a35';
      ctx.beginPath(); ctx.arc(hub.x, hub.y, part.radius, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#5b564e';
      ctx.beginPath(); ctx.arc(hub.x, hub.y, part.radius - 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath(); ctx.arc(hub.x, hub.y, 6, 0, Math.PI * 2); ctx.fill();
    }
  }

  drawSteelBall(ctx, p) {
    const g = ctx.createRadialGradient(p.x - 5, p.y - 6, 2, p.x, p.y, p.radius);
    g.addColorStop(0, '#e8eef4');
    g.addColorStop(0.6, '#9fb0c0');
    g.addColorStop(1, '#5d6d7d');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3d4a56';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath(); ctx.arc(p.x - 5, p.y - 6, 4, 0, Math.PI * 2); ctx.fill();
  }

  drawBomb(ctx, p, state) {
    const bomb = state.world.bombs.find((b) => b.particle === p);
    const fuse = bomb && !bomb.exploded ? bomb.fuse : 0;
    const blink = bomb && fuse < 1 && Math.floor(state.time * 8) % 2 === 0;
    ctx.fillStyle = blink ? '#e23b3b' : '#2b2b2b';
    ctx.beginPath(); ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.radius - 3, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#8a6d3b';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(p.x, p.y - p.radius); ctx.quadraticCurveTo(p.x + 6, p.y - p.radius - 8, p.x + 10, p.y - p.radius - 4); ctx.stroke();
    if (bomb && fuse > 0) {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(fuse.toFixed(1), p.x, p.y - p.radius - 8);
    }
  }

  drawStarBlock(ctx, p) {
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    const r = 20;
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const rr = i % 2 === 0 ? r : r * 0.45;
      const x = p.x + Math.cos(ang) * rr, y = p.y + Math.sin(ang) * rr;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#b8860b';
    ctx.lineWidth = 2; ctx.stroke();
  }

  drawCrateCorner(ctx, p) {
    ctx.fillStyle = '#c98f3d';
    ctx.beginPath(); ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2); ctx.fill();
  }

  drawPreview(ctx, state) {
    const pv = state.preview;
    if (!pv || !pv.visible) return;
    ctx.save();
    ctx.globalAlpha = 0.75;
    if (pv.kind === 'beam' && pv.x2 !== undefined) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
      ctx.setLineDash([10, 6]);
      ctx.beginPath(); ctx.moveTo(pv.x1, pv.y1); ctx.lineTo(pv.x2, pv.y2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'left';
      const len = Math.hypot(pv.x2 - pv.x1, pv.y2 - pv.y1);
      ctx.fillText(`${Math.round(len)} px beam`, pv.x2 + 10, pv.y2 - 10);
    } else if (pv.kind === 'zone' && pv.w) {
      ctx.fillStyle = 'rgba(120,180,255,0.25)';
      ctx.fillRect(pv.x, pv.y, pv.w, pv.h);
      ctx.strokeStyle = '#fff';
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(pv.x, pv.y, pv.w, pv.h);
      ctx.setLineDash([]);
    } else if (pv.x !== undefined) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.arc(pv.x, pv.y, pv.radius || 16, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
    // Grid snap dots near the cursor.
    if (state.snapOn) {
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      const gx = Math.round((pv.x2 !== undefined ? pv.x2 : pv.x) / 20) * 20;
      const gy = Math.round((pv.y2 !== undefined ? pv.y2 : pv.y) / 20) * 20;
      ctx.beginPath(); ctx.arc(gx, gy, 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}
