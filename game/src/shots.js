// CINDERDEEP — shots.js
// One job: the four screenshot scenes behind ?shot=title|action|complete|over.
// Each scene plays the real rules forward from a fresh seeded world for a
// fixed number of steps, steered by a simple autopilot (chase the nearest
// crystal on the safest rail, hop over gaps and rocks in the way), so every
// frame is what a short real game looks like — and the same seed always gives
// the same frame. No hand-placed props: the tunnel is generated, then played.

import { LANES } from './config.js';
import { makeWorld, startGame, stepWorld, moveLane, hop, nextShift,
  SCREEN_TITLE, SCREEN_PLAY, SCREEN_COMPLETE, SCREEN_OVER } from './world.js';

const STEP = 1 / 60;
const TITLE_SECONDS = 4;
const ACTION_SECONDS = 24;
const COMPLETE_SECONDS = 40;
const OVER_LIMIT_SECONDS = 600;

// How far ahead, in seconds, the autopilot looks for danger. The action
// scene's pilot looks well ahead and keeps its lives; the game-over scene's
// looks only a moment ahead, so it is caught out once the tunnel speeds up,
// the way a hurried player is.
const HORIZON_ACTION = 0.8;
const HORIZON_OVER = 0.22;

/** Seconds until the cart, staying on `lane`, meets a hazard; Infinity if safe. */
function timeToHit(world, lane, horizon) {
  const cartY = LANES[lane];
  for (let t = STEP; t <= horizon; t += STEP) {
    for (const e of world.entities) {
      if (e.taken) continue;
      if (e.kind !== 'rock' && e.kind !== 'bat' && e.kind !== 'stalactite' && e.kind !== 'gap') continue;
      if (e.lane !== lane) continue;
      const x = e.x - shiftSpeed(world) * t;
      if (Math.abs(x - world.cart.x) < 78) return t;
    }
  }
  return Infinity;
}

function shiftSpeed(world) {
  return [300, 345, 395, 445][Math.min(world.shift, 3)];
}

/** The nearest crystal ahead, or null: the pilot chases it. */
function nearestCrystal(world) {
  let best = null;
  for (const e of world.entities) {
    if (e.kind !== 'crystal' || e.taken) continue;
    if (e.x < world.cart.x) continue;
    if (!best || e.x < best.x) best = e;
  }
  return best;
}

/** Pick a lane: toward the nearest crystal when that lane is safe, else the safest. */
function autopilot(world, horizon) {
  const crystal = nearestCrystal(world);
  const wanted = crystal ? crystal.lane : 1;
  let best = wanted;
  let bestTime = timeToHit(world, wanted, horizon);
  for (let lane = 0; lane < 3; lane += 1) {
    const t = timeToHit(world, lane, horizon);
    if (t > bestTime) { bestTime = t; best = lane; }
  }
  return best;
}

/** Hop when a gap or rock is about to arrive on the cart's rail. */
function shouldHop(world) {
  if (world.cart.jumping) return false;
  for (const e of world.entities) {
    if (e.taken) continue;
    if (e.kind !== 'rock' && e.kind !== 'gap') continue;
    if (e.lane !== world.cart.lane) continue;
    const dx = e.x - world.cart.x;
    if (dx > 40 && dx < 190) return true;
  }
  return false;
}

function playSteps(world, seconds, horizon) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (world.screen === SCREEN_OVER) break;
    if (world.screen === SCREEN_COMPLETE) break;
    const lane = autopilot(world, horizon);
    while (world.cart.lane < lane) moveLane(world, 1);
    while (world.cart.lane > lane) moveLane(world, -1);
    if (shouldHop(world)) hop(world);
    stepWorld(world, STEP, 0);
  }
}

/**
 * Stage the named scene on a fresh world and return the world, ready to
 * render. `seed` fixes the tunnel; the shots.json file pins seed 7.
 */
export function stageShot(name, seed) {
  const world = makeWorld(seed);
  if (name === 'title') {
    for (let i = 0; i < TITLE_SECONDS / STEP; i += 1) stepWorld(world, STEP, 0);
    world.screen = SCREEN_TITLE;
    return world;
  }
  startGame(world);
  if (name === 'action') {
    // Play into shift 2: finish shift 1 fast by steering well, then play on.
    playSteps(world, ACTION_SECONDS, HORIZON_ACTION);
    if (world.screen === SCREEN_COMPLETE) {
      nextShift(world);
      playSteps(world, 10, HORIZON_ACTION);
    } else {
      // Not through shift 1 yet: keep playing until the quota lands or 40 s.
      playSteps(world, COMPLETE_SECONDS, HORIZON_ACTION);
      if (world.screen === SCREEN_COMPLETE) {
        nextShift(world);
        playSteps(world, 8, HORIZON_ACTION);
      }
    }
    if (world.screen === SCREEN_COMPLETE) {
      // Shift 2 finished fast too: roll into shift 3 and keep playing, so the
      // action frame always shows gameplay, never the complete overlay.
      nextShift(world);
      playSteps(world, 6, HORIZON_ACTION);
    }
    if (world.screen === SCREEN_COMPLETE) {
      nextShift(world);
      playSteps(world, 4, HORIZON_ACTION);
    }
    world.invulnerable = 0;
    return world;
  }
  if (name === 'complete') {
    playSteps(world, COMPLETE_SECONDS, HORIZON_ACTION);
    if (world.screen !== SCREEN_COMPLETE) {
      // Force the quota over the line by playing on; the pilot rarely fails.
      playSteps(world, COMPLETE_SECONDS, HORIZON_ACTION);
    }
    world.invulnerable = 0;
    return world;
  }
  // over: a short-sighted pilot, so the tunnel catches it. Play in chunks:
  // a shift can complete mid-run, and a completed shift must roll on into
  // the next one — standing still on the complete screen never dies.
  let elapsed = 0;
  let horizon = HORIZON_OVER;
  while (world.screen !== SCREEN_OVER && elapsed < OVER_LIMIT_SECONDS) {
    if (world.screen === SCREEN_COMPLETE) nextShift(world);
    playSteps(world, 5, horizon);
    elapsed += 5;
    if (elapsed > 120) horizon = 0; // give up dodging entirely: the rocks win
  }
  if (world.screen !== SCREEN_OVER) {
    // Last resort: stand on the middle rail and let the tunnel do its work.
    for (let i = 0; i < OVER_LIMIT_SECONDS / STEP && world.screen !== SCREEN_OVER; i += 1) {
      if (world.screen === SCREEN_COMPLETE) nextShift(world);
      stepWorld(world, STEP, 0);
    }
  }
  world.invulnerable = 0;
  return world;
}
