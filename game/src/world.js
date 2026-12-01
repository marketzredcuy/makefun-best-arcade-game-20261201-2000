// CINDERDEEP — world.js
// One job: the VEINRUNNER engine. A seeded procedural crystal-vein generator
// builds the tunnel, the cart physics (3 rails + hop) moves through it, and
// the adaptive hazard spawner escalates every shift. Pure logic: no drawing,
// no sound, no DOM — so the same world can be played live, simulated by the
// screenshot autopilot, and unit-tested in Node.
//
// Screens: title -> play -> complete (quota met) -> play (next shift) -> over.
// Deaths: rock, stalactite, bat, gap, cave-in (timer). Every death is counted
// by cause, so the game-over screen can diagnose it with numbers.

import { VIEW, LANES, FLOOR_Y, CART, SHIFTS, QUOTA_STEP_AFTER_FOUR, SHIFT_BONUS,
  START_LIVES, MAX_LIVES, SCORE, COMBO_WINDOW_SECONDS, COMBO_MAX, SPAWN,
  CAVE_IN_WARNING_SECONDS } from './config.js';
import { makeRng, rollInt, rollFloat, rollPick } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_COMPLETE = 'complete';
export const SCREEN_OVER = 'over';

export const EVENT_OVER = 1;
export const EVENT_SHIFT_COMPLETE = 2;
export const EVENT_HIT = 4;

const HOP_VELOCITY = 620;
const GRAVITY = 1500;
const LANE_SPEED = 1400; // px/s the cart slides between rails
const CART_X = 300; // the cart's fixed horizontal anchor; rails converge on it
const SPAWN_X = VIEW.width + 140;
const DESPAWN_X = -180;
const COLLIDE_DX = 78;
const COLLECT_DX = 72;
const INVULNERABLE_SECONDS = 1.6;

/** The shift contract for shift n (0-based): quota grows +5 after shift 4. */
export function shiftSpec(n) {
  if (n < SHIFTS.length) return { ...SHIFTS[n] };
  const base = SHIFTS[SHIFTS.length - 1];
  return { ...base, name: `Cave-In Rush ${n - 2}`, quota: base.quota + (n - 3) * QUOTA_STEP_AFTER_FOUR, speed: base.speed + (n - 3) * 12 };
}

/** A fresh world. Seed fixes the whole tunnel: same seed, same game. */
export function makeWorld(seed) {
  const rng = makeRng(seed);
  const world = {
    rng, seed,
    screen: SCREEN_TITLE,
    shift: 0, score: 0, lives: START_LIVES,
    crystals: 0, gold: 0, hearts: 0,
    combo: 0, comboTimer: 0, bestCombo: 0,
    distancePx: 0, time: 0, caveInLeft: shiftSpec(0).seconds,
    cart: { lane: 1, x: CART_X, y: LANES[1], hopY: 0, vy: 0, jumping: false },
    entities: [], particles: [],
    log: [], stats: { crystals: 0, gold: 0, nearMiss: 0, dodged: 0, deaths: { rock: 0, stalactite: 0, bat: 0, gap: 0, caveIn: 0 }, shiftsCleared: 0 },
    lastDeath: null, invulnerable: 0, shake: 0,
    sinceCrystal: 0, sinceHazard: 0, sinceGold: 0, sinceHeart: 0,
    crystalsSpawned: 0, hazardsSpawned: 0,
    bgOffset: 0, flash: 0,
  };
  seedVeins(world);
  return world;
}

/** Pre-fill the tunnel ahead of the cart so the first frame is already rich. */
function seedVeins(world) {
  let x = 500;
  while (x < SPAWN_X) {
    world.entities.push(makeCrystal(world, x, rollInt(world.rng, 0, 2)));
    x += rollInt(world.rng, 150, 320);
  }
}

function makeCrystal(world, x, lane) {
  world.crystalsSpawned += 1;
  return { kind: 'crystal', lane, x, taken: false, bob: rollFloat(world.rng, 0, 6.28), risky: false };
}
function makeGold(world, x, lane) {
  return { kind: 'gold', lane, x, taken: false, bob: rollFloat(world.rng, 0, 6.28) };
}
function makeHeart(world, x, lane) {
  return { kind: 'heart', lane, x, taken: false, bob: rollFloat(world.rng, 0, 6.28) };
}
function makeHazard(world, kind, x, lane) {
  world.hazardsSpawned += 1;
  return { kind, lane, x, taken: false, bob: rollFloat(world.rng, 0, 6.28), hit: false, passed: false };
}

export function logEvent(world, text) {
  world.log.unshift({ t: world.time, text });
  if (world.log.length > 5) world.log.length = 5;
}

/** Start a run from the title screen. */
export function startGame(world) {
  world.screen = SCREEN_PLAY;
  world.score = 0; world.lives = START_LIVES; world.shift = 0;
  world.crystals = 0; world.gold = 0; world.hearts = 0;
  world.combo = 0; world.bestCombo = 0; world.distancePx = 0; world.time = 0;
  world.stats = { crystals: 0, gold: 0, nearMiss: 0, dodged: 0, deaths: { rock: 0, stalactite: 0, bat: 0, gap: 0, caveIn: 0 }, shiftsCleared: 0 };
  world.lastDeath = null; world.log = [];
  resetShift(world);
  logEvent(world, 'SHIFT 1 — FIRST LIGHT: quota 12 crystals');
}

/** Reset the per-shift state (timer, quota progress, entities) keeping score. */
export function resetShift(world) {
  const spec = shiftSpec(world.shift);
  world.caveInLeft = spec.seconds;
  world.crystals = 0;
  world.entities = [];
  world.sinceCrystal = 0; world.sinceHazard = 0; world.sinceGold = 0; world.sinceHeart = 0;
  world.invulnerable = 0;
  seedVeins(world);
}

/** Move to the next shift after a quota is met. */
export function nextShift(world) {
  world.shift += 1;
  world.stats.shiftsCleared += 1;
  world.screen = SCREEN_PLAY;
  resetShift(world);
  const spec = shiftSpec(world.shift);
  logEvent(world, `SHIFT ${world.shift + 1} — ${spec.name.toUpperCase()}: quota ${spec.quota} crystals`);
}

/** The cart slides toward a rail (0, 1, 2). */
export function moveLane(world, dir) {
  const cart = world.cart;
  cart.lane = Math.max(0, Math.min(2, cart.lane + dir));
}

/** The cart hops: the only way over a rail gap or a fallen rock. */
export function hop(world) {
  const cart = world.cart;
  if (!cart.jumping && world.screen === SCREEN_PLAY) {
    cart.jumping = true;
    cart.vy = -HOP_VELOCITY;
  }
}

function killPlayer(world, cause) {
  world.lives -= 1;
  world.stats.deaths[cause] += 1;
  world.lastDeath = cause;
  world.combo = 0; world.comboTimer = 0;
  world.shake = 14; world.flash = 0.5;
  world.invulnerable = INVULNERABLE_SECONDS;
  const causeText = { rock: 'FALLING ROCK', stalactite: 'STALACTITE', bat: 'CAVE BAT', gap: 'RAIL GAP', caveIn: 'CAVE-IN — TIME OUT' }[cause];
  logEvent(world, `LOST 1 LIFE — ${causeText}`);
  if (world.lives <= 0) {
    world.screen = SCREEN_OVER;
    logEvent(world, `GAME OVER — FINAL SCORE ${world.score.toLocaleString('en-US')}`);
    return EVENT_OVER;
  }
  return EVENT_HIT;
}

function collectCrystal(world, e) {
  e.taken = true;
  const nearHazard = world.entities.some((o) => !o.taken && o.x > e.x - 130 && o.x < e.x + 130 &&
    (o.kind === 'rock' || o.kind === 'bat' || o.kind === 'stalactite' || o.kind === 'gap'));
  const base = nearHazard ? SCORE.crystalRisky : SCORE.crystal;
  world.combo = Math.min(COMBO_MAX, world.combo + 1);
  world.comboTimer = COMBO_WINDOW_SECONDS;
  world.bestCombo = Math.max(world.bestCombo, world.combo);
  const gained = base * world.combo;
  world.score += gained;
  world.crystals += 1;
  world.stats.crystals += 1;
  spawnSpark(world, e.x, LANES[e.lane] - 40, nearHazard ? 10 : 6);
  logEvent(world, `CRYSTAL +${gained}${world.combo > 1 ? ` (COMBO x${world.combo})` : ''} — ${world.crystals}/${shiftSpec(world.shift).quota}`);
}

function collectGold(world, e) {
  e.taken = true;
  world.score += SCORE.gold;
  world.gold += 1; world.stats.gold += 1;
  spawnSpark(world, e.x, LANES[e.lane] - 40, 12);
  logEvent(world, `GOLD NUGGET +${SCORE.gold} — ${world.gold} found`);
}

function collectHeart(world, e) {
  e.taken = true;
  world.lives = Math.min(MAX_LIVES, world.lives + 1);
  world.hearts += 1;
  spawnSpark(world, e.x, LANES[e.lane] - 40, 12);
  logEvent(world, `HEART +1 LIFE — ${world.lives} lives`);
}

function spawnSpark(world, x, y, n) {
  for (let i = 0; i < n; i += 1) {
    world.particles.push({
      x: x + rollFloat(world.rng, -14, 14), y: y + rollFloat(world.rng, -14, 14),
      vx: rollFloat(world.rng, -90, 90), vy: rollFloat(world.rng, -160, -20),
      life: rollFloat(world.rng, 0.3, 0.8), maxLife: 0.8,
      size: rollFloat(world.rng, 2, 5), color: rollPick(world.rng, ['#ffd23e', '#ff7a1a', '#fff3b0']),
    });
  }
}

/** Spawn the next stretch of tunnel ahead of the cart. */
function spawnAhead(world, spec) {
  const step = spec.speed * 0.016;
  world.sinceCrystal += step; world.sinceHazard += step;
  world.sinceGold += step; world.sinceHeart += step;
  const density = 1 + world.distancePx / 9000; // the deeper the shift, the denser
  if (world.sinceCrystal > rollFloat(world.rng, SPAWN.crystalGapMin, SPAWN.crystalGapMax)) {
    world.sinceCrystal = 0;
    const lane = rollInt(world.rng, 0, 2);
    const c = makeCrystal(world, SPAWN_X, lane);
    const hazardNear = world.entities.some((o) => o.x > SPAWN_X - 260 && (o.kind === 'rock' || o.kind === 'bat'));
    c.risky = hazardNear;
    world.entities.push(c);
    // Veins run in clusters of 2-3 crystals on neighbouring rails.
    if (world.rng() < 0.4) world.entities.push(makeCrystal(world, SPAWN_X + 70, (lane + 1) % 3));
    if (world.rng() < 0.15) world.entities.push(makeCrystal(world, SPAWN_X + 140, (lane + 2) % 3));
  }
  if (world.sinceHazard > rollFloat(world.rng, SPAWN.hazardGapMin, SPAWN.hazardGapMax) / density) {
    world.sinceHazard = 0;
    const lane = rollInt(world.rng, 0, 2);
    const kinds = ['rock'];
    if (spec.bats) kinds.push('bat');
    if (spec.stalactites) kinds.push('stalactite');
    if (spec.gaps) kinds.push('gap');
    const kind = rollPick(world.rng, kinds);
    world.entities.push(makeHazard(world, kind, SPAWN_X, lane));
    if (world.rng() < 0.3) world.entities.push(makeHazard(world, 'rock', SPAWN_X + 90, (lane + 1) % 3));
  }
  if (world.sinceGold > SPAWN.goldEveryMetres) {
    world.sinceGold = 0;
    world.entities.push(makeGold(world, SPAWN_X, rollInt(world.rng, 0, 2)));
  }
  if (world.sinceHeart > SPAWN.heartEveryMetres) {
    world.sinceHeart = 0;
    world.entities.push(makeHeart(world, SPAWN_X, rollInt(world.rng, 0, 2)));
  }
}

/**
 * Advance the world one fixed step (dt seconds). `input` is -1, 0 or 1 for
 * lane movement; hop is a separate call. Returns an event bitmask.
 */
export function stepWorld(world, dt, input) {
  world.time += dt;
  const spec = shiftSpec(world.shift);
  const cart = world.cart;

  // The cart slides toward its rail (up/down between the three rows).
  const targetY = LANES[cart.lane];
  const dy = targetY - cart.y;
  const move = Math.max(-LANE_SPEED * dt, Math.min(LANE_SPEED * dt, dy));
  cart.y += move;
  // Hop physics: up fast, down with gravity, land back on the rail.
  if (cart.jumping) {
    cart.vy += GRAVITY * dt;
    cart.hopY -= cart.vy * dt;
    if (cart.hopY <= 0) { cart.hopY = 0; cart.vy = 0; cart.jumping = false; }
  }
  if (world.invulnerable > 0) world.invulnerable -= dt;
  if (world.shake > 0) world.shake = Math.max(0, world.shake - 40 * dt);
  if (world.flash > 0) world.flash = Math.max(0, world.flash - 1.4 * dt);
  if (world.comboTimer > 0) {
    world.comboTimer -= dt;
    if (world.comboTimer <= 0) world.combo = 0;
  }

  if (world.screen === SCREEN_TITLE) {
    // Attract mode: the tunnel drifts past behind the title.
    world.bgOffset += 40 * dt;
    for (const e of world.entities) e.x -= 40 * dt;
    world.entities = world.entities.filter((e) => e.x > DESPAWN_X);
    if (world.entities.length < 6) seedVeins(world);
    updateParticles(world, dt);
    return 0;
  }
  if (world.screen !== SCREEN_PLAY) { updateParticles(world, dt); return 0; }

  const speed = spec.speed;
  world.distancePx += speed * dt;
  world.bgOffset += speed * dt;
  world.caveInLeft -= dt;

  // Cave-in: the shift's timer is the real enemy.
  if (world.caveInLeft <= 0) {
    const ev = killPlayer(world, 'caveIn');
    if (world.screen === SCREEN_OVER) return EVENT_OVER;
    resetShift(world);
    logEvent(world, 'SHIFT RESTARTED — the tunnel held, barely');
    return ev;
  }

  spawnAhead(world, spec);

  let events = 0;
  for (const e of world.entities) {
    e.x -= speed * dt;
    if (e.kind === 'bat') e.bob += dt * 6;
    if (e.taken || e.x < DESPAWN_X) continue;
    const sameLane = e.lane === cart.lane;
    const closeX = Math.abs(e.x - CART_X) < COLLIDE_DX;
    const cartHigh = cart.hopY > 46;
    if (e.kind === 'crystal' || e.kind === 'gold' || e.kind === 'heart') {
      if (sameLane && Math.abs(e.x - CART_X) < COLLECT_DX) {
        if (e.kind === 'crystal') collectCrystal(world, e);
        else if (e.kind === 'gold') collectGold(world, e);
        else collectHeart(world, e);
      }
      continue;
    }
    // Hazards.
    if (!e.passed && e.x < CART_X - COLLIDE_DX) {
      e.passed = true;
      if (sameLane) {
        world.stats.dodged += 1;
        world.score += SCORE.batDodge;
        logEvent(world, `DODGED ${e.kind.toUpperCase()} +${SCORE.batDodge}`);
      }
    }
    if (world.invulnerable > 0) continue;
    if (!sameLane || !closeX) continue;
    if (e.kind === 'rock' || e.kind === 'gap') {
      if (cartHigh) {
        if (!e.passed) { e.passed = true; world.stats.nearMiss += 1; world.score += SCORE.nearMiss; logEvent(world, `NEAR MISS +${SCORE.nearMiss} — jumped the ${e.kind}`); }
        continue;
      }
      events |= killPlayer(world, e.kind);
      if (world.screen === SCREEN_OVER) return EVENT_OVER;
      break;
    }
    if (e.kind === 'bat' || e.kind === 'stalactite') {
      events |= killPlayer(world, e.kind);
      if (world.screen === SCREEN_OVER) return EVENT_OVER;
      break;
    }
  }
  world.entities = world.entities.filter((e) => e.x > DESPAWN_X && !e.taken);

  // Quota met: the shift is done.
  if (world.crystals >= spec.quota) {
    world.score += SHIFT_BONUS;
    world.screen = SCREEN_COMPLETE;
    logEvent(world, `SHIFT ${world.shift + 1} COMPLETE — QUOTA MET +${SHIFT_BONUS}`);
    return events | EVENT_SHIFT_COMPLETE;
  }

  updateParticles(world, dt);
  return events;
}

function updateParticles(world, dt) {
  for (const p of world.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; p.life -= dt;
  }
  world.particles = world.particles.filter((p) => p.life > 0);
}

/** The diagnosis the game-over screen shows: what failed, with numbers. */
export function diagnose(world) {
  const d = world.stats.deaths;
  const entries = Object.entries(d).sort((a, b) => b[1] - a[1]);
  const [worstCause, worstCount] = entries[0];
  const total = entries.reduce((s, [, n]) => s + n, 0);
  const tips = {
    rock: 'FIX: hop (SPACE) the moment a rock drops onto your rail — or switch rails early.',
    stalactite: 'FIX: stalactites hang over one rail only — change rails when you see the glint.',
    bat: 'FIX: bats sweep across rails — stay on the rail with the crystal, move at the last beat.',
    gap: 'FIX: gaps eat carts that dawdle — hop (SPACE) as soon as the broken rail shows.',
    caveIn: 'FIX: the cave-in timer is the boss — grab crystals in clusters, skip the gold.',
  };
  return {
    worstCause, worstCount, totalDeaths: total,
    causeText: { rock: 'FALLING ROCK', stalactite: 'STALACTITE', bat: 'CAVE BAT', gap: 'RAIL GAP', caveIn: 'CAVE-IN TIMER' }[worstCause],
    tip: tips[worstCause],
    deaths: d,
  };
}

/** Numbers the HUD and the job sheet show, all with units. */
export function hudNumbers(world) {
  const spec = shiftSpec(world.shift);
  return {
    score: world.score, lives: world.lives, shift: world.shift + 1,
    shiftName: spec.name, quota: spec.quota, crystals: world.crystals,
    speedMs: (spec.speed / 50).toFixed(1),
    distanceM: Math.floor(world.distancePx / 10),
    timeS: world.time.toFixed(1),
    caveInS: Math.max(0, world.caveInLeft).toFixed(0),
    caveInWarn: world.caveInLeft <= CAVE_IN_WARNING_SECONDS,
    combo: world.combo, gold: world.gold, hearts: world.hearts,
    quotaPct: Math.min(100, Math.round((world.crystals / spec.quota) * 100)),
  };
}
