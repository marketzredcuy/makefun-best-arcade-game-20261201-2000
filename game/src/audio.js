// CINDERDEEP — audio.js
// One job: every sound the game makes, synthesized with WebAudio inside the
// code. No audio files, no network: a pickup blip, a crash clang, a shift
// fanfare, a hop tick and a low cave rumble. Created lazily on the first user
// gesture, so browsers allow it; a mute toggle lives on the M key.

let ctx = null;
let muted = false;

function ensure() {
  if (!ctx) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    } catch {
      ctx = null;
    }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type, vol, slideTo) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const t = ac.currentTime;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur);
}

/** A crystal pickup: a bright two-note blip that rises with the combo. */
export function playPickup(combo) {
  const base = 660 + Math.min(combo, 5) * 60;
  tone(base, 0.09, 'sine', 0.16);
  setTimeout(() => tone(base * 1.5, 0.12, 'sine', 0.14), 60);
}

/** A gold nugget: a warm three-note chime. */
export function playGold() {
  tone(523, 0.1, 'triangle', 0.18);
  setTimeout(() => tone(659, 0.1, 'triangle', 0.18), 70);
  setTimeout(() => tone(784, 0.16, 'triangle', 0.18), 140);
}

/** A heart: a soft rising fifth. */
export function playHeart() {
  tone(440, 0.12, 'sine', 0.16, 660);
}

/** A hop: a short airy tick. */
export function playHop() {
  tone(300, 0.08, 'square', 0.06, 520);
}

/** A hit: a low metallic clang plus a thud. */
export function playCrash() {
  tone(140, 0.3, 'sawtooth', 0.22, 60);
  tone(90, 0.25, 'square', 0.16, 45);
}

/** A shift complete: a four-note fanfare in a major key. */
export function playFanfare() {
  const notes = [523, 659, 784, 1047];
  notes.forEach((f, i) => setTimeout(() => tone(f, 0.22, 'triangle', 0.2), i * 110));
}

/** The cave-in warning: a low rumble when the timer hits its last seconds. */
export function playRumble() {
  tone(55, 0.5, 'sawtooth', 0.12, 40);
}

/** Unlock audio on the first gesture; call from any input handler. */
export function unlockAudio() {
  ensure();
}

/** Toggle mute; returns the new state. */
export function toggleMute() {
  muted = !muted;
  return muted;
}
