// Timberworks input: mouse, touch and keyboard for the nine tools.
// Pointer work is translated into game calls; this file holds no rules.

export const TOOLS = ['select', 'beam', 'ball', 'crate', 'wheel', 'rope', 'bomb', 'zone', 'erase'];

const TOOL_KEYS = { 1: 'select', 2: 'beam', 3: 'ball', 4: 'crate', 5: 'wheel', 6: 'rope', 7: 'bomb', 8: 'zone', 9: 'erase' };

/**
 * Bind the canvas and keyboard to a game object. The game supplies:
 * setTool, spawnAt(tool,x,y), dragBeam(x1,y1,x2,y2), dragRope(...),
 * dragZone(...), eraseAt(x,y), grabAt(x,y), moveGrabbed(x,y), releaseGrabbed(),
 * setGhost(ghost|null), togglePause(), resetLevel(), toggleMute(), audio.
 */
export function bindInput(canvas, game) {
  let drag = null;
  let grabbed = false;

  function posOf(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    game.audio.unlock();
    const p = posOf(e);
    const tool = game.tool;
    if (tool === 'beam' || tool === 'rope' || tool === 'zone') {
      drag = { tool, x1: p.x, y1: p.y, x2: p.x, y2: p.y };
      game.setGhost({ kind: tool, x1: p.x, y1: p.y, x2: p.x, y2: p.y });
    } else if (tool === 'select') {
      grabbed = game.grabAt(p.x, p.y);
    } else if (tool === 'erase') {
      game.eraseAt(p.x, p.y);
    } else {
      game.spawnAt(tool, p.x, p.y);
      game.setGhost({ kind: 'circle', x1: p.x, y1: p.y, r: tool === 'ball' ? 16 : tool === 'wheel' ? 26 : 10 });
      setTimeout(() => game.setGhost(null), 120);
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    const p = posOf(e);
    if (drag) {
      drag.x2 = p.x;
      drag.y2 = p.y;
      game.setGhost({ kind: drag.tool, x1: drag.x1, y1: drag.y1, x2: p.x, y2: p.y });
    } else if (grabbed) {
      game.moveGrabbed(p.x, p.y);
    }
  });

  function endDrag(e) {
    if (drag) {
      const p = posOf(e);
      const d = drag;
      drag = null;
      game.setGhost(null);
      const len = Math.hypot(p.x - d.x1, p.y - d.y1);
      if (len < 18) return;
      if (d.tool === 'beam') game.dragBeam(d.x1, d.y1, p.x, p.y);
      else if (d.tool === 'rope') game.dragRope(d.x1, d.y1, p.x, p.y);
      else if (d.tool === 'zone') game.dragZone(d.x1, d.y1, p.x, p.y);
    }
    if (grabbed) {
      grabbed = false;
      game.releaseGrabbed();
    }
  }

  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.code === 'Space') {
      e.preventDefault();
      game.togglePause();
    } else if (e.code === 'KeyR') {
      game.resetLevel();
    } else if (e.code === 'KeyM') {
      game.toggleMute();
    } else if (TOOL_KEYS[e.key]) {
      game.setTool(TOOL_KEYS[e.key]);
    }
  });
}
