// Timberworks rendering: one canvas, plain 2D drawing, no images.
// Materials are drawn, not loaded — wood grain, steel shine and rope are
// strokes and gradients, so the game needs no asset files at all.

const WOOD = '#b07a3f';
const WOOD_DARK = '#7d5426';
const WOOD_LIGHT = '#d09a58';

function drawBackground(ctx, w, h, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#22355c');
  sky.addColorStop(0.55, '#3a2f4d');
  sky.addColorStop(1, '#54402e');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  // A low sun and a few slow clouds, for depth.
  ctx.fillStyle = 'rgba(255, 196, 110, 0.85)';
  ctx.beginPath();
  ctx.arc(1090, 130, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
  for (let i = 0; i < 4; i++) {
    const cx = ((i * 340 + time * 6) % (w + 240)) - 120;
    ctx.beginPath();
    ctx.ellipse(cx, 90 + i * 46, 90, 18, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Distant timber hills.
  ctx.fillStyle = '#2c2118';
  ctx.beginPath();
  ctx.moveTo(0, 760);
  for (let x = 0; x <= w; x += 80) {
    ctx.lineTo(x, 700 - Math.sin(x / 260) * 40 - Math.cos(x / 130) * 14);
  }
  ctx.lineTo(w, 760);
  ctx.closePath();
  ctx.fill();
}

function drawStatics(ctx, world) {
  for (const s of world.statics) {
    if (s.kind === 'ground') {
      ctx.fillStyle = '#4a3220';
      ctx.fillRect(0, s.y1, world.width, world.height - s.y1);
      ctx.fillStyle = '#6b4a2c';
      ctx.fillRect(0, s.y1, world.width, 10);
      ctx.fillStyle = '#7d5a35';
      for (let x = 24; x < world.width; x += 72) {
        ctx.fillRect(x, s.y1 + 16, 26, 5);
      }
      continue;
    }
    ctx.strokeStyle = s.kind === 'backstop' ? '#8a5a2b' : '#6b4a2c';
    ctx.lineWidth = s.kind === 'backstop' ? 12 : 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 220, 160, 0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1 - 2);
    ctx.lineTo(s.x2, s.y2 - 2);
    ctx.stroke();
  }
}

function drawZones(ctx, world) {
  for (const z of world.zones) {
    ctx.fillStyle = 'rgba(150, 90, 255, 0.14)';
    ctx.strokeStyle = 'rgba(190, 140, 255, 0.8)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(z.x, z.y, z.w, z.h);
    ctx.setLineDash([]);
    ctx.fillRect(z.x, z.y, z.w, z.h);
    ctx.fillStyle = 'rgba(220, 190, 255, 0.9)';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GRAVITY', z.x + z.w / 2, z.y + 20);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText(z.gy < 0 ? '↑' : '↓', z.x + z.w / 2, z.y + z.h / 2 + 8);
  }
}

function drawGoal(ctx, world) {
  const g = world.goal;
  if (!g) return;
  const pulse = 1 + Math.sin(world.time * 3) * 0.05;
  ctx.strokeStyle = '#ffd34d';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(g.x, g.y, g.r * pulse, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 211, 77, 0.4)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(g.x, g.y, (g.r + 8) * pulse, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffd34d';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('GOAL', g.x, g.y - g.r - 12);
}

function drawMarkers(ctx, world) {
  if (world.targetZone) {
    const z = world.targetZone;
    ctx.fillStyle = 'rgba(255, 90, 90, 0.12)';
    ctx.strokeStyle = 'rgba(255, 120, 120, 0.85)';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 6]);
    ctx.strokeRect(z.x, z.y, z.w, z.h);
    ctx.setLineDash([]);
    ctx.fillRect(z.x, z.y, z.w, z.h);
    ctx.fillStyle = 'rgba(255, 150, 150, 0.95)';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DROP ZONE', z.x + z.w / 2, z.y + 22);
  }
  if (world.finishX !== null && world.finishX !== undefined) {
    const x = world.finishX;
    for (let y = 560; y < 760; y += 20) {
      ctx.fillStyle = (y / 20) % 2 === 0 ? '#f5f5f5' : '#222';
      ctx.fillRect(x - 4, y, 8, 20);
    }
    ctx.fillStyle = '#ffd34d';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FINISH', x, 548);
  }
}

function drawConstraint(ctx, c) {
  if (c.kind === 'rope') {
    ctx.strokeStyle = '#c9b18a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(c.a.x, c.a.y);
    ctx.lineTo(c.b.x, c.b.y);
    ctx.stroke();
    return;
  }
  if (c.kind === 'rim') {
    return; // The rim ring is drawn with the wheel.
  }
  if (c.kind === 'spoke') {
    ctx.strokeStyle = '#5c5c66';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(c.a.x, c.a.y);
    ctx.lineTo(c.b.x, c.b.y);
    ctx.stroke();
    return;
  }
  if (c.kind === 'weld') {
    ctx.fillStyle = '#3a3a40';
    ctx.beginPath();
    ctx.arc((c.a.x + c.b.x) / 2, (c.a.y + c.b.y) / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  // Beam or brace: a timber plank with a grain line.
  const w = c.kind === 'brace' ? 5 : 8;
  ctx.strokeStyle = WOOD_DARK;
  ctx.lineWidth = w + 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(c.a.x, c.a.y);
  ctx.lineTo(c.b.x, c.b.y);
  ctx.stroke();
  ctx.strokeStyle = WOOD;
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.moveTo(c.a.x, c.a.y);
  ctx.lineTo(c.b.x, c.b.y);
  ctx.stroke();
  ctx.strokeStyle = WOOD_LIGHT;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(c.a.x, c.a.y - 1);
  ctx.lineTo(c.b.x, c.b.y - 1);
  ctx.stroke();
}

function drawParticle(ctx, p, world) {
  if (p.kind === 'beam' || p.kind === 'rope' || p.kind === 'crate') return; // Drawn by constraints.
  if (p.kind === 'rim') {
    ctx.strokeStyle = '#3c3c44';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.stroke();
    return;
  }
  if (p.kind === 'hub') {
    ctx.fillStyle = '#2c2c32';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8a8a96';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  if (p.kind === 'ball') {
    const g = ctx.createRadialGradient(p.x - 5, p.y - 6, 2, p.x, p.y, p.r);
    g.addColorStop(0, '#9fb4d8');
    g.addColorStop(0.6, '#5a76a8');
    g.addColorStop(1, '#33456b');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.arc(p.x - 5, p.y - 6, 3.5, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  if (p.kind === 'bomb') {
    ctx.fillStyle = '#1c1c20';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c9a35a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - p.r);
    ctx.quadraticCurveTo(p.x + 6, p.y - p.r - 8, p.x + 10, p.y - p.r - 6);
    ctx.stroke();
    const bomb = world.bombs.find((b) => b.p === p);
    if (bomb && bomb.fuse < 0.6) {
      ctx.fillStyle = '#ffcf4d';
      ctx.beginPath();
      ctx.arc(p.x + 10, p.y - p.r - 6, 3 + Math.random() * 2, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }
  ctx.fillStyle = '#8a8a96';
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
  ctx.fill();
}

function drawWheelRings(ctx, world) {
  // One circle per wheel, through its rim beads, so the wheel reads as a wheel.
  const hubs = world.particles.filter((p) => !p.dead && p.kind === 'hub');
  for (const hub of hubs) {
    const rim = world.particles.filter((p) => !p.dead && p.kind === 'rim');
    let r = 0;
    for (const p of rim) {
      const d = Math.hypot(p.x - hub.x, p.y - hub.y);
      if (d > 10 && d < 60) r = Math.max(r, d);
    }
    if (r > 0) {
      ctx.strokeStyle = '#3c3c44';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(hub.x, hub.y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawEffects(ctx, world) {
  for (const e of world.effects) {
    const k = 1 - e.t / e.life;
    if (e.kind === 'dust') {
      ctx.fillStyle = `rgba(200, 180, 150, ${0.5 * k})`;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r * (1 + (1 - k) * 1.5), 0, Math.PI * 2);
      ctx.fill();
    } else if (e.kind === 'flash') {
      ctx.strokeStyle = `rgba(255, 180, 60, ${0.8 * k})`;
      ctx.lineWidth = 6 * k + 1;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r * (1 - k * 0.7), 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = `rgba(255, 220, 120, ${0.35 * k})`;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r * 0.5 * k, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawGhost(ctx, ghost) {
  if (!ghost) return;
  ctx.save();
  ctx.setLineDash([6, 5]);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 2;
  if (ghost.kind === 'beam' || ghost.kind === 'rope') {
    ctx.beginPath();
    ctx.moveTo(ghost.x1, ghost.y1);
    ctx.lineTo(ghost.x2, ghost.y2);
    ctx.stroke();
  } else if (ghost.kind === 'zone') {
    ctx.strokeRect(
      Math.min(ghost.x1, ghost.x2),
      Math.min(ghost.y1, ghost.y2),
      Math.abs(ghost.x2 - ghost.x1),
      Math.abs(ghost.y2 - ghost.y1),
    );
  } else if (ghost.kind === 'circle') {
    ctx.beginPath();
    ctx.arc(ghost.x1, ghost.y1, ghost.r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** Paint one frame of the world. */
export function drawWorld(ctx, world, ghost) {
  ctx.clearRect(0, 0, world.width, world.height);
  drawBackground(ctx, world.width, world.height, world.time);
  drawZones(ctx, world);
  drawStatics(ctx, world);
  drawMarkers(ctx, world);
  drawGoal(ctx, world);
  for (const c of world.constraints) {
    if (!c.dead) drawConstraint(ctx, c);
  }
  drawWheelRings(ctx, world);
  for (const p of world.particles) {
    if (!p.dead) drawParticle(ctx, p, world);
  }
  drawEffects(ctx, world);
  drawGhost(ctx, ghost);
}
