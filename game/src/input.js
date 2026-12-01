// CINDERDEEP — input.js
// One job: keyboard + mouse, and nothing else. Arrow keys / A D switch rails,
// Space / W / Up hops, Enter confirms, R restarts, M mutes, and a mouse click
// on a rail switches to it. Handlers attach once and report intents the game
// loop consumes; they never touch the world themselves.

export function makeInput(canvas, handlers) {
  const state = { laneDir: 0, hopQueued: false, confirmQueued: false, restartQueued: false };
  const keys = new Set();

  function onKeyDown(e) {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    unlockCheck();
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') { state.laneDir = -1; handlers.onLane(-1); }
    if (e.code === 'ArrowRight' || e.code === 'KeyD') { state.laneDir = 1; handlers.onLane(1); }
    if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'Space') { state.hopQueued = true; handlers.onHop(); }
    if (e.code === 'Enter') { state.confirmQueued = true; handlers.onConfirm(); }
    if (e.code === 'KeyR') { state.restartQueued = true; handlers.onRestart(); }
    if (e.code === 'KeyM') handlers.onMute();
  }
  function onKeyUp(e) {
    keys.delete(e.code);
  }
  function unlockCheck() {
    if (handlers.onFirstGesture) handlers.onFirstGesture();
  }

  // Click a rail to ride it: the click's height picks the nearest rail row.
  function onClick(e) {
    unlockCheck();
    const rect = canvas.getBoundingClientRect();
    const y = ((e.clientY - rect.top) / rect.height) * 720;
    const lanes = [400, 490, 580];
    let best = 0;
    for (let i = 1; i < 3; i += 1) {
      if (Math.abs(y - lanes[i]) < Math.abs(y - lanes[best])) best = i;
    }
    handlers.onRailPick(best);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('click', onClick);

  return {
    state,
    /** Release one-shot flags after the loop has consumed them. */
    consume() {
      state.hopQueued = false;
      state.confirmQueued = false;
      state.restartQueued = false;
      state.laneDir = 0;
    },
  };
}
