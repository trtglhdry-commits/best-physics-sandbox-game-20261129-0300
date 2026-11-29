// input.js — mouse and keyboard control for Timberworks.
// One tool at a time from the toolbar: beam (drag two points), ball,
// crate, wheel, rope (drag two points), bomb, gravity zone (drag a
// rectangle), grab (drag any part), erase (click a part to remove it).
// Placement snaps to a 20 px grid when snapping is on, and a beam's ends
// weld to nearby joints so structures hold together.

export const TOOLS = [
  { id: 'beam', label: '🪵 Beam', hint: 'Drag between two points to lay a timber beam' },
  { id: 'ball', label: '⚪ Ball', hint: 'Click to drop a heavy steel ball' },
  { id: 'crate', label: '📦 Crate', hint: 'Click to drop a wooden crate' },
  { id: 'wheel', label: '🛞 Wheel', hint: 'Click to drop a rolling wheel' },
  { id: 'rope', label: '🪢 Rope', hint: 'Drag between two points to hang a rope' },
  { id: 'bomb', label: '💣 Bomb', hint: 'Click to plant a bomb — it blows in 2.5 s' },
  { id: 'zone', label: '🌀 Gravity', hint: 'Drag a rectangle: low-g lifts, heavy-g pulls' },
  { id: 'grab', label: '✋ Grab', hint: 'Drag any part to move it, fling it, shake it loose' },
  { id: 'erase', label: '🧽 Erase', hint: 'Click a part to remove it' },
];

export class InputManager {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.cb = callbacks; // {onDown,onMove,onUp,onWheel}
    this.down = false;
    this.startX = 0; this.startY = 0;
    this.x = 0; this.y = 0;
    canvas.addEventListener('pointerdown', (e) => {
      const p = this.toCanvas(e);
      this.down = true; this.startX = p.x; this.startY = p.y; this.x = p.x; this.y = p.y;
      canvas.setPointerCapture(e.pointerId);
      this.cb.onDown(p.x, p.y, e);
    });
    canvas.addEventListener('pointermove', (e) => {
      const p = this.toCanvas(e);
      this.x = p.x; this.y = p.y;
      this.cb.onMove(p.x, p.y, this.down, e);
    });
    canvas.addEventListener('pointerup', (e) => {
      const p = this.toCanvas(e);
      this.down = false;
      this.cb.onUp(p.x, p.y, e);
    });
    canvas.addEventListener('pointerleave', () => {
      this.cb.onMove(this.x, this.y, false, null);
    });
    window.addEventListener('keydown', (e) => this.cb.onKey(e));
  }

  toCanvas(e) {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) * (this.canvas.width / r.width),
      y: (e.clientY - r.top) * (this.canvas.height / r.height),
    };
  }

  static snap(value, grid, on) {
    return on ? Math.round(value / grid) * grid : value;
  }
}

// Find the part whose particle sits closest to (x, y) within radius.
export function partAt(parts, x, y, radius) {
  let best = null, bestD = radius;
  for (const part of parts) {
    for (const p of part.particles) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { bestD = d; best = part; }
    }
  }
  return best;
}

// Find the single nearest free particle (for grabbing).
export function particleAt(world, x, y, radius) {
  let best = null, bestD = radius;
  for (const p of world.particles) {
    if (p.invMass === 0) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}
