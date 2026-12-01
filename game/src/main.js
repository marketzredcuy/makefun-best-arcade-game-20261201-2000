// CINDERDEEP — main.js
// One job: the game loop and the wiring. It owns the canvas, the fixed-step
// clock, the screen transitions and the screenshot hook (?shot=...&seed=...).
// The rules live in world.js, the drawing in render.js, the sound in audio.js.

import { VIEW } from './config.js';
import { makeWorld, startGame, stepWorld, moveLane, hop, nextShift,
  SCREEN_TITLE, SCREEN_PLAY, SCREEN_COMPLETE, SCREEN_OVER } from './world.js';
import { render } from './render.js';
import { makeInput } from './input.js';
import { stageShot } from './shots.js';
import { playPickup, playGold, playHeart, playHop, playCrash, playFanfare,
  playRumble, unlockAudio, toggleMute } from './audio.js';

const STEP = 1 / 60;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || '7');

let world;
if (shotName) {
  // Screenshot mode: stage a deterministic scene, draw it once, and tell the
  // capture script the frame is ready.
  world = stageShot(shotName, seed);
  render(ctx, world);
  document.title = 'shot-ready';
} else {
  world = makeWorld(seed);
  runLive(world);
}

function runLive(world) {
  let lastScore = 0;
  let lastLives = 3;
  let lastCrystals = 0;
  let lastGold = 0;
  let lastHearts = 0;
  let lastCaveIn = 99;
  let acc = 0;
  let last = performance.now();

  const input = makeInput(canvas, {
    onLane(dir) {
      if (world.screen === SCREEN_PLAY) moveLane(world, dir);
    },
    onHop() {
      if (world.screen === SCREEN_PLAY) { hop(world); playHop(); }
    },
    onRailPick(lane) {
      if (world.screen !== SCREEN_PLAY) return;
      while (world.cart.lane < lane) moveLane(world, 1);
      while (world.cart.lane > lane) moveLane(world, -1);
    },
    onConfirm() {
      if (world.screen === SCREEN_TITLE) startGame(world);
      else if (world.screen === SCREEN_COMPLETE) { nextShift(world); playFanfare(); }
    },
    onRestart() {
      if (world.screen === SCREEN_OVER) { world = makeWorld(seed); startGame(world); resetSoundTrackers(); }
    },
    onMute() { toggleMute(); },
    onFirstGesture() { unlockAudio(); },
  });

  function resetSoundTrackers() {
    lastScore = 0; lastLives = 3; lastCrystals = 0; lastGold = 0; lastHearts = 0; lastCaveIn = 99;
  }

  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    acc += dt;
    while (acc >= STEP) {
      acc -= STEP;
      const prevScreen = world.screen;
      stepWorld(world, STEP, 0);
      if (world.screen !== prevScreen) {
        if (world.screen === SCREEN_COMPLETE) playFanfare();
        if (world.screen === SCREEN_OVER) playCrash();
      }
      // Sound cues from state changes, not from the render.
      if (world.score > lastScore) {
        if (world.crystals > lastCrystals) playPickup(world.combo);
        else if (world.gold > lastGold) playGold();
      }
      if (world.hearts > lastHearts) playHeart();
      if (world.lives < lastLives) playCrash();
      if (world.caveInLeft < 10 && Math.ceil(world.caveInLeft) < lastCaveIn) playRumble();
      lastScore = world.score; lastLives = world.lives;
      lastCrystals = world.crystals; lastGold = world.gold; lastHearts = world.hearts;
      lastCaveIn = Math.ceil(world.caveInLeft);
    }
    input.consume();
    render(ctx, world);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // Clicking the title or the complete screen also confirms it.
  canvas.addEventListener('click', () => {
    if (world.screen === SCREEN_TITLE) startGame(world);
    else if (world.screen === SCREEN_COMPLETE) { nextShift(world); playFanfare(); }
  });
}
