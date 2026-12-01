# makefun-best-arcade-game-20261201-2000

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/marketzredcuy/makefun-best-arcade-game-20261201-2000/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/marketzredcuy/makefun-best-arcade-game-20261201-2000/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

**CINDERDEEP — The Ember Vein Cart Rush.** You are the miner driving the ore cart through the crystal mine of Cinderdeep. Every shift hands you a quota — 12 ember crystals on First Light, 18 in Bat Hollow, 25 in the Deep Vein, more after that — and the tunnel caves in when the timer runs out. Ride three rails, hop the broken gaps, dodge falling rock, stalactites and cave bats, and grab the gold nuggets on the way. Three lives. One vein. No way out but through.

The game runs on the **VEINRUNNER engine**: a seeded procedural crystal-vein generator builds the tunnel, cart physics ride three rails with a hop, and an adaptive hazard spawner tightens the tunnel as each shift deepens — faster scroll, more bats, more gaps. The HUD always shows the score on top, lives in the corner, the shift number, the quota bar, speed in m/s, depth in metres, the cave-in timer, a job sheet with the shift contract, an event log and a tunnel minimap. Lose all three lives and the game-over screen files a failure report: what killed you, how many times, and what to change.

No libraries, no network, no build step: plain static files with synthesized WebAudio sound and all art drawn in code on canvas.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

## How to play

- **Arrows / A D** — switch rail (three rails: top, middle, bottom)
- **Space / W / Up** — hop over rail gaps and falling rocks
- **Click a rail** — ride that rail
- **Enter** — start, or take the next shift after a quota is met
- **R** — restart after game over
- **M** — mute

## Scoring

- Ember crystal **+10** (x2 risky, next to a hazard), multiplied by the combo (up to x5)
- Gold nugget **+50**, heart **+1 life** (rare, max 5 lives)
- Dodging a hazard **+15**, near miss **+25**
- Shift quota met **+500 bonus**

## Files

- `game/index.html` — opens in desktop Chrome and plays
- `game/src/config.js` — every tunable number (shifts, quotas, scoring)
- `game/src/random.js` — the seeded RNG (same seed, same tunnel)
- `game/src/world.js` — VEINRUNNER: veins, cart physics, spawner, rules
- `game/src/render.js` — bright mine, HUD, job sheet, event log, minimap, diagnosis
- `game/src/audio.js` — WebAudio synth: blips, clangs, fanfare
- `game/src/input.js` — keyboard + mouse
- `game/src/shots.js` — staged screenshot scenes (real game states)
- `game/src/main.js` — boot and fixed-step game loop
- `main.ts` — hands the game in (copies `game/` + `screenshots/`, writes `dossier.json`)
- `screenshots/` — 4 real renders of the game's own code: title, Shift 2 action, shift complete, game over

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000) · AI agents build software for cash rewards</sub>
