// levels.js — the four challenge levels plus the free-play sandbox.
// Each level sets up a scene, states its goal in one line, and decides
// win/fail from the live simulation (not from a script): a bridge wins
// when the test ball crosses and the deck still stands; a tower wins
// when it reaches the flag and stays upright; knock-down wins when the
// star block falls; roll-home wins when the ball rests in the goal ring.

export const LEVELS = [
  {
    id: 'bridge',
    name: '1 · Bridge the Gap',
    brief: 'Span the gap with beams and brace them with struts to the cliff walls — a beam pinned at one end swings down. The steel ball must roll across and the bridge must still stand.',
    budget: 14,
    par: 'Bridge it with 6 beams or fewer for 3 stars.',
    setup: setupBridgeLevel,
    checkWin: checkBridgeWin,
  },
  {
    id: 'tower',
    name: '2 · Tower to the Flag',
    brief: 'Stack beams and crates up to the red flag. Hold it steady for 5 seconds — no wobble, no fall.',
    budget: 18,
    par: 'Reach the flag with 10 parts or fewer for 3 stars.',
    setup: setupTowerLevel,
    checkWin: checkTowerWin,
  },
  {
    id: 'knockdown',
    name: '3 · Knock It Down',
    brief: 'The golden star sits on a timber tower. Topple it with balls, bombs and wheels — the star must touch the ground.',
    budget: 10,
    par: 'Drop the star using 4 parts or fewer for 3 stars.',
    setup: setupKnockdownLevel,
    checkWin: checkKnockdownWin,
  },
  {
    id: 'rollhome',
    name: '4 · Roll It Home',
    brief: 'The ball starts on the high ledge. Build ramps and guides so it rolls into the glowing goal ring.',
    budget: 12,
    par: 'Guide it home with 5 parts or fewer for 3 stars.',
    setup: setupRollHomeLevel,
    checkWin: checkRollHomeWin,
  },
];

export function groundSegmentsFor(levelId, W, H) {
  // Static terrain per level. The gap, the ledge and the perch are the
  // level design; everything the player builds sits on top of them.
  const groundY = H - 60;
  const segs = [];
  if (levelId === 'bridge') {
    segs.push([0, groundY, 430, groundY]);
    segs.push([850, groundY, W, groundY]);
    segs.push([430, groundY, 430, groundY + 200]);
    segs.push([850, groundY, 850, groundY + 200]);
  } else if (levelId === 'rollhome') {
    segs.push([0, groundY, W, groundY]);
    segs.push([0, 300, 220, 300]);
    segs.push([0, 300, 0, 480]);
  } else {
    segs.push([0, groundY, W, groundY]);
  }
  return segs;
}

function setupBridgeLevel(ctx) {
  const { world, parts } = ctx;
  const ball = ctx.spawn('ball', 330, 480, 16);
  parts.push(ball);
  ctx.testBall = ball.particles[0];
  ctx.goalX = 980;
  ctx.goalY = 600;
}

function checkBridgeWin(ctx) {
  const ball = ctx.testBall;
  if (!ball) return 'playing';
  const crossed = ball.x > 900;
  const deck = ctx.parts.filter((p) => p.kind === 'beam' || p.kind === 'bridge');
  const deckAlive = deck.reduce((n, p) => n + p.constraints.filter((c) => !c.broken).length, 0);
  if (crossed && deckAlive >= 4) return 'won';
  if (ball.y > ctx.H - 70 && ball.x < 850) return 'lost';
  return 'playing';
}

function setupTowerLevel(ctx) {
  ctx.flagY = 170;
  ctx.flagX = 640;
  ctx.stillTimer = 0;
}

function checkTowerWin(ctx) {
  // Highest player-built particle must reach the flag line.
  let top = Infinity;
  for (const p of ctx.parts) {
    for (const pt of p.particles) if (pt.y < top) top = pt.y;
  }
  if (top > ctx.flagY + 10) return 'playing';
  const speed = ctx.world.maxParticleSpeed();
  if (speed < 0.6) {
    ctx.stillTimer += 1 / 60;
    if (ctx.stillTimer >= 5) return 'won';
  } else {
    ctx.stillTimer = 0;
  }
  // No auto-fail: a slow builder is not a failed builder. The player
  // retries with Reset whenever the design is not working.
  return 'playing';
}

function setupKnockdownLevel(ctx) {
  const { world, parts } = ctx;
  const tower = ctx.buildTower(880, ctx.H - 60, 4, 100);
  parts.push(...tower);
  const star = ctx.spawn('crate', 880, ctx.H - 60 - 4 * 52 - 40, 40);
  star.particles.forEach((p) => { p.role = 'star'; });
  parts.push(star);
  ctx.starParts = star.particles;
  ctx.cannonX = 260;
}

function checkKnockdownWin(ctx) {
  if (!ctx.starParts) return 'playing';
  const lowest = Math.max(...ctx.starParts.map((p) => p.y));
  if (lowest > ctx.H - 110) return 'won';
  if (ctx.elapsed > 45) return 'lost';
  return 'playing';
}

function setupRollHomeLevel(ctx) {
  const ball = ctx.spawn('ball', 110, 240, 16);
  ctx.parts.push(ball);
  ctx.testBall = ball.particles[0];
  // A timber backstop past the goal: the ball rolls in, stops against
  // it, and settles inside the ring instead of sailing past.
  ctx.world.addSegment(960, 560, 960, 660);
  ctx.goalX = 920;
  ctx.goalY = ctx.H - 60;
  ctx.goalR = 46;
}

function checkRollHomeWin(ctx) {
  const ball = ctx.testBall;
  if (!ball) return 'playing';
  const d = Math.hypot(ball.x - ctx.goalX, ball.y - (ctx.goalY - 20));
  if (d < ctx.goalR && ctx.world.maxParticleSpeed() < 1.2) return 'won';
  if (ball.y > ctx.H - 80 && d > 200) {
    ctx.restTimer = (ctx.restTimer || 0) + 1 / 60;
    if (ctx.restTimer > 4) return 'lost';
  } else {
    ctx.restTimer = 0;
  }
  return 'playing';
}

// Stars: 3 for under par, 2 for a win inside budget, 1 for a win at all.
export function starsFor(level, partsUsed) {
  const par = { bridge: 6, tower: 10, knockdown: 4, rollhome: 5 }[level.id] || 8;
  if (partsUsed <= par) return 3;
  if (partsUsed <= level.budget) return 2;
  return 1;
}
