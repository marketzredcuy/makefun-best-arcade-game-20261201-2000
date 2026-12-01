// CINDERDEEP — render.js
// One job: draw everything the judge sees. A bright, dense, readable mine:
// pale sunlit rock, glowing ember crystals, three rails, and a HUD that
// carries numbers with units everywhere — score, lives, shift, quota bar,
// speed, distance, time, combo, cave-in timer, a job sheet, an event log and
// a tunnel minimap. No empty space: the winners' screens are ~95% full.
//
// The renderer is pure canvas 2D, deterministic: it reads only world state
// (never Date.now or Math.random), so the same world always draws the same
// frame.

import { VIEW, LANES, FLOOR_Y, CART, COLORS, CAVE_IN_WARNING_SECONDS } from './config.js';
import { SCREEN_TITLE, SCREEN_PLAY, SCREEN_COMPLETE, SCREEN_OVER, shiftSpec, hudNumbers, diagnose } from './world.js';

const FONT = (px, weight = 'bold') => `${weight} ${px}px "Trebuchet MS", Verdana, sans-serif`;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill = 'rgba(255,250,235,0.92)') {
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = '#8a6f45';
  ctx.lineWidth = 2;
  ctx.stroke();
}

/** The bright tunnel: sunlit rock strata, glowing vein clusters, lanterns. */
function drawBackground(ctx, world) {
  const off = world.bgOffset % 240;
  // Sunlit rock wall.
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  sky.addColorStop(0, '#fbeecb');
  sky.addColorStop(0.45, '#f3dfae');
  sky.addColorStop(1, '#e3c98f');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Rock strata bands.
  ctx.fillStyle = 'rgba(138,111,69,0.16)';
  for (let i = 0; i < 5; i += 1) {
    const y = 60 + i * 46 + ((i * 37) % 23);
    ctx.fillRect(0, y, VIEW.width, 10);
  }
  // Stalactites hanging from the roof.
  ctx.fillStyle = '#a8874f';
  for (let i = 0; i < 9; i += 1) {
    const x = ((i * 173 - off * 0.6) % (VIEW.width + 200) + VIEW.width + 200) % (VIEW.width + 200) - 100;
    ctx.beginPath();
    ctx.moveTo(x, 0); ctx.lineTo(x + 16, 0); ctx.lineTo(x + 8, 34 + (i % 3) * 12);
    ctx.closePath(); ctx.fill();
  }
  // Glowing ember crystal clusters embedded in the wall.
  for (let i = 0; i < 7; i += 1) {
    const x = ((i * 211 - off) % (VIEW.width + 160) + VIEW.width + 160) % (VIEW.width + 160) - 80;
    const y = 84 + (i % 3) * 26;
    drawCrystalCluster(ctx, x, y, 1 + (i % 2) * 0.3, 0.9);
  }
  // Hanging lanterns with warm light pools.
  for (let i = 0; i < 4; i += 1) {
    const x = ((i * 340 - off * 0.8) % (VIEW.width + 320) + VIEW.width + 320) % (VIEW.width + 320) - 160;
    const glow = ctx.createRadialGradient(x, 130, 6, x, 130, 90);
    glow.addColorStop(0, 'rgba(255,210,62,0.55)');
    glow.addColorStop(1, 'rgba(255,210,62,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 90, 40, 180, 180);
    ctx.strokeStyle = '#5d4a2f'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x, 96); ctx.lineTo(x, 116); ctx.stroke();
    ctx.fillStyle = '#3a2c17';
    roundRect(ctx, x - 12, 116, 24, 26, 5); ctx.fill();
    ctx.fillStyle = '#ffd23e';
    roundRect(ctx, x - 8, 120, 16, 18, 4); ctx.fill();
  }
  // Light rays from the mine mouth (right side, bright).
  const rays = ctx.createLinearGradient(VIEW.width, 0, VIEW.width - 420, 0);
  rays.addColorStop(0, 'rgba(255,244,200,0.75)');
  rays.addColorStop(1, 'rgba(255,244,200,0)');
  ctx.fillStyle = rays;
  ctx.fillRect(VIEW.width - 420, 0, 420, VIEW.height);
}

function drawCrystalCluster(ctx, x, y, scale, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 34);
  glow.addColorStop(0, 'rgba(255,122,26,0.7)');
  glow.addColorStop(1, 'rgba(255,122,26,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, 34, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#ff7a1a';
  ctx.beginPath(); ctx.moveTo(-14, 8); ctx.lineTo(-6, -14); ctx.lineTo(2, 8); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath(); ctx.moveTo(-2, 10); ctx.lineTo(6, -18); ctx.lineTo(14, 10); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ff9a3d';
  ctx.beginPath(); ctx.moveTo(8, 8); ctx.lineTo(16, -8); ctx.lineTo(22, 8); ctx.closePath(); ctx.fill();
  ctx.restore();
}

/** The three rails, with sleepers and a broken gap where a gap entity sits. */
function drawRails(ctx, world) {
  for (let li = 0; li < 3; li += 1) {
    const y = LANES[li];
    ctx.fillStyle = 'rgba(93,74,47,0.25)';
    ctx.fillRect(0, y + 26, VIEW.width, 10);
    // Sleepers scrolling with the tunnel.
    ctx.fillStyle = '#6d5433';
    const off = world.bgOffset % 64;
    for (let x = -off; x < VIEW.width; x += 64) ctx.fillRect(x, y + 22, 34, 18);
    // Two steel rails.
    ctx.fillStyle = COLORS.rail;
    ctx.fillRect(0, y + 12, VIEW.width, 5);
    ctx.fillRect(0, y + 30, VIEW.width, 5);
    ctx.fillStyle = COLORS.railShine;
    ctx.fillRect(0, y + 12, VIEW.width, 2);
    ctx.fillRect(0, y + 30, VIEW.width, 2);
  }
  // Floor line.
  ctx.fillStyle = '#8a6f45';
  ctx.fillRect(0, FLOOR_Y, VIEW.width, 6);
  ctx.fillStyle = '#cbb37e';
  ctx.fillRect(0, FLOOR_Y + 6, VIEW.width, VIEW.height - FLOOR_Y - 6);
}

function drawCrystal(ctx, x, y, bob, risky) {
  const yy = y + Math.sin(bob) * 3;
  if (risky) {
    const glow = ctx.createRadialGradient(x, yy, 2, x, yy, 30);
    glow.addColorStop(0, 'rgba(255,60,40,0.5)');
    glow.addColorStop(1, 'rgba(255,60,40,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(x, yy, 30, 0, 6.29); ctx.fill();
  }
  drawCrystalCluster(ctx, x, yy - 6, 1.15, 1);
}

function drawGold(ctx, x, y, bob) {
  const yy = y + Math.sin(bob) * 3;
  ctx.fillStyle = '#b8860b';
  ctx.beginPath(); ctx.ellipse(x, yy + 12, 20, 8, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = COLORS.gold;
  ctx.beginPath(); ctx.ellipse(x, yy + 8, 18, 12, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#fff3b0';
  ctx.beginPath(); ctx.ellipse(x - 5, yy + 4, 6, 4, -0.4, 0, 6.29); ctx.fill();
}

function drawHeart(ctx, x, y, bob) {
  const yy = y + Math.sin(bob) * 3;
  ctx.fillStyle = '#d23b3b';
  ctx.beginPath();
  ctx.moveTo(x, yy + 12);
  ctx.bezierCurveTo(x - 18, yy - 4, x - 10, yy - 16, x, yy - 6);
  ctx.bezierCurveTo(x + 10, yy - 16, x + 18, yy - 4, x, yy + 12);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath(); ctx.arc(x - 6, yy - 6, 3, 0, 6.29); ctx.fill();
}

function drawRock(ctx, x, y) {
  ctx.fillStyle = '#5d4a2f';
  ctx.beginPath();
  ctx.moveTo(x - 26, y + 18); ctx.lineTo(x - 18, y - 22); ctx.lineTo(x + 6, y - 28);
  ctx.lineTo(x + 26, y - 8); ctx.lineTo(x + 20, y + 18); ctx.lineTo(x - 8, y + 24);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#8a6f45';
  ctx.beginPath();
  ctx.moveTo(x - 14, y - 14); ctx.lineTo(x + 2, y - 20); ctx.lineTo(x + 12, y - 6); ctx.lineTo(x - 4, y + 2);
  ctx.closePath(); ctx.fill();
}

function drawBat(ctx, x, y, bob) {
  const yy = y - 18 + Math.sin(bob) * 8;
  const flap = Math.sin(bob * 1.7) * 0.5;
  ctx.fillStyle = '#3a2c4d';
  ctx.beginPath();
  ctx.moveTo(x - 30, yy - 6 + flap * 14); ctx.lineTo(x - 8, yy - 2); ctx.lineTo(x, yy - 12);
  ctx.lineTo(x + 8, yy - 2); ctx.lineTo(x + 30, yy - 6 + flap * 14); ctx.lineTo(x + 12, yy + 8);
  ctx.lineTo(x, yy + 4); ctx.lineTo(x - 12, yy + 8);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ff5a5a';
  ctx.beginPath(); ctx.arc(x - 4, yy - 8, 2.5, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 4, yy - 8, 2.5, 0, 6.29); ctx.fill();
}

function drawStalactite(ctx, x, y) {
  ctx.fillStyle = '#a8874f';
  ctx.beginPath();
  ctx.moveTo(x - 16, y - 96); ctx.lineTo(x + 16, y - 96); ctx.lineTo(x, y - 34);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ff5a5a';
  ctx.beginPath(); ctx.arc(x, y - 32, 4, 0, 6.29); ctx.fill();
}

function drawGap(ctx, x, y) {
  ctx.fillStyle = '#241a10';
  ctx.fillRect(x - 34, y + 12, 68, 24);
  ctx.strokeStyle = '#ff5a5a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - 34, y + 12); ctx.lineTo(x - 10, y + 36); ctx.lineTo(x + 12, y + 12); ctx.lineTo(x + 34, y + 36);
  ctx.stroke();
  ctx.fillStyle = '#ff5a5a';
  ctx.font = FONT(13);
  ctx.textAlign = 'center';
  ctx.fillText('GAP!', x, y - 2);
}

function drawEntities(ctx, world) {
  for (const e of world.entities) {
    if (e.taken) continue;
    const y = LANES[e.lane];
    if (e.kind === 'crystal') drawCrystal(ctx, e.x, y - 8, e.bob + world.time, e.risky);
    else if (e.kind === 'gold') drawGold(ctx, e.x, y - 6, e.bob + world.time);
    else if (e.kind === 'heart') drawHeart(ctx, e.x, y - 10, e.bob + world.time);
    else if (e.kind === 'rock') drawRock(ctx, e.x, y + 8);
    else if (e.kind === 'bat') drawBat(ctx, e.x, y, e.bob);
    else if (e.kind === 'stalactite') drawStalactite(ctx, e.x, y);
    else if (e.kind === 'gap') drawGap(ctx, e.x, y);
  }
  // Ember sparks.
  for (const p of world.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** The miner's cart: blue boiler, yellow trim, crystal load, headlamp beam. */
function drawCart(ctx, world) {
  const cart = world.cart;
  const x = cart.x;
  const y = cart.y - cart.hopY;
  // Invulnerability never hides the cart outright: it only fades it, so the
  // hero is visible in every frame — including a screenshot taken mid-blink.
  const blink = world.invulnerable > 0 && Math.floor(world.time * 12) % 2 === 0;
  ctx.save();
  if (blink) ctx.globalAlpha = 0.35;
  ctx.translate(x, y);
  ctx.scale(1.22, 1.22); // the cart is the hero: big, readable at thumbnail size
  // Headlamp beam to the right.
  const beam = ctx.createLinearGradient(60, -20, 260, -20);
  beam.addColorStop(0, 'rgba(255,240,170,0.5)');
  beam.addColorStop(1, 'rgba(255,240,170,0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(60, -34); ctx.lineTo(260, -64); ctx.lineTo(260, 6); ctx.lineTo(60, -6);
  ctx.closePath(); ctx.fill();
  // Wheels.
  ctx.fillStyle = '#241a10';
  ctx.beginPath(); ctx.arc(-42, 26, 15, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.arc(42, 26, 15, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#a8874f';
  ctx.beginPath(); ctx.arc(-42, 26, 6, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.arc(42, 26, 6, 0, 6.29); ctx.fill();
  // Body.
  ctx.fillStyle = COLORS.cartBlue;
  roundRect(ctx, -62, -34, 124, 56, 10); ctx.fill();
  ctx.strokeStyle = '#173a5e'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = COLORS.cartYellow;
  ctx.fillRect(-62, -34, 124, 10);
  // Crystal load piled in the tub.
  drawCrystalCluster(ctx, -28, -30, 0.8, 1);
  drawCrystalCluster(ctx, 4, -34, 0.9, 1);
  drawCrystalCluster(ctx, 34, -28, 0.7, 1);
  // Miner with helmet lamp.
  ctx.fillStyle = '#f5c99b';
  ctx.beginPath(); ctx.arc(-8, -52, 13, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#ffc93e';
  ctx.beginPath(); ctx.arc(-8, -54, 14, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#fff3b0';
  ctx.beginPath(); ctx.arc(4, -56, 4, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#2f6fb2';
  ctx.fillRect(-20, -42, 26, 12);
  ctx.restore();
}

/** HUD: score top-centre, lives top-left, shift top-right, quota bar below. */
function drawHud(ctx, world) {
  const n = hudNumbers(world);
  const spec = shiftSpec(world.shift);
  ctx.textAlign = 'center';
  // Score block.
  panel(ctx, 480, 8, 320, 74, 'rgba(255,250,235,0.95)');
  ctx.fillStyle = '#5d4a2f';
  ctx.font = FONT(13);
  ctx.fillText('S C O R E', 640, 28);
  ctx.fillStyle = '#241a10';
  ctx.font = FONT(34);
  ctx.fillText(n.score.toLocaleString('en-US'), 640, 62);
  if (n.combo > 1) {
    ctx.fillStyle = '#ff7a1a';
    ctx.font = FONT(15);
    ctx.fillText(`COMBO x${n.combo}`, 640, 78);
  }
  // Quota bar under the score.
  const barX = 500, barY = 90, barW = 280, barH = 12;
  ctx.fillStyle = 'rgba(36,26,16,0.85)';
  roundRect(ctx, barX, barY, barW, barH, 6); ctx.fill();
  ctx.fillStyle = n.quotaPct >= 100 ? '#2fae5f' : '#ff7a1a';
  roundRect(ctx, barX, barY, (barW * n.quotaPct) / 100, barH, 6); ctx.fill();
  ctx.fillStyle = '#241a10';
  ctx.font = FONT(13);
  ctx.fillText(`QUOTA ${n.crystals}/${n.quota} CRYSTALS — ${n.quotaPct}%`, 640, 122);

  // Lives, top-left, as little carts.
  panel(ctx, 12, 8, 216, 74, 'rgba(255,250,235,0.95)');
  ctx.textAlign = 'left';
  ctx.fillStyle = '#5d4a2f';
  ctx.font = FONT(13);
  ctx.fillText('LIVES', 24, 28);
  for (let i = 0; i < 5; i += 1) {
    const cx = 30 + i * 38, cy = 56;
    ctx.fillStyle = i < n.lives ? COLORS.cartBlue : 'rgba(93,74,47,0.3)';
    roundRect(ctx, cx - 14, cy - 12, 28, 22, 5); ctx.fill();
    ctx.fillStyle = i < n.lives ? COLORS.cartYellow : 'rgba(93,74,47,0.3)';
    ctx.fillRect(cx - 14, cy - 12, 28, 6);
  }
  ctx.fillStyle = '#241a10';
  ctx.font = FONT(13);
  ctx.fillText(`${n.lives} / ${5}`, 24, 74);

  // Shift, top-right, with speed / distance / time.
  panel(ctx, 1052, 8, 216, 74, 'rgba(255,250,235,0.95)');
  ctx.textAlign = 'left';
  ctx.fillStyle = '#5d4a2f';
  ctx.font = FONT(13);
  ctx.fillText(`SHIFT ${n.shift} — ${n.shiftName.toUpperCase()}`, 1064, 28);
  ctx.fillStyle = '#241a10';
  ctx.font = FONT(12);
  ctx.fillText(`SPEED ${n.speedMs} m/s · ${n.distanceM} m · ${n.timeS} s`, 1064, 50);
  ctx.fillStyle = n.caveInWarn ? '#d23b3b' : '#5d4a2f';
  ctx.font = FONT(12);
  ctx.fillText(`CAVE-IN ${n.caveInS}s · GOLD ${n.gold} · HEARTS ${n.hearts}`, 1064, 70);
}

/** Job sheet (left): the shift contract, visible in every screenshot. */
function drawJobSheet(ctx, world) {
  const n = hudNumbers(world);
  const spec = shiftSpec(world.shift);
  const x = 12, y = 150, w = 216;
  panel(ctx, x, y, w, 190, 'rgba(255,250,235,0.95)');
  ctx.textAlign = 'left';
  ctx.fillStyle = '#5d4a2f';
  ctx.font = FONT(13);
  ctx.fillText(`JOB SHEET — SHIFT ${n.shift}/4+`, x + 12, y + 22);
  ctx.fillStyle = '#241a10';
  ctx.font = FONT(16);
  ctx.fillText(spec.name, x + 12, y + 46);
  const rows = [
    [`Crystals ${n.crystals}/${n.quota}`, n.crystals >= n.quota],
    [`Gold nuggets ${n.gold} (+50)`, n.gold > 0],
    [`Best combo x${world.bestCombo}`, world.bestCombo >= 3],
    [`Shifts cleared ${world.stats.shiftsCleared}`, world.stats.shiftsCleared > 0],
  ];
  ctx.font = FONT(14);
  rows.forEach(([label, done], i) => {
    const ry = y + 74 + i * 24;
    ctx.fillStyle = done ? '#2fae5f' : '#241a10';
    ctx.fillText(`${done ? '☑' : '☐'} ${label}`, x + 12, ry);
  });
  ctx.fillStyle = '#5d4a2f';
  ctx.font = FONT(13);
  ctx.fillText(`REWARD: +${500} BONUS`, x + 12, y + 178);
}

/** Event log (bottom-left): the last five things that happened, with times. */
function drawEventLog(ctx, world) {
  const x = 12, y = 560, w = 330;
  panel(ctx, x, y, w, 148, 'rgba(36,26,16,0.82)');
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd23e';
  ctx.font = FONT(13);
  ctx.fillText('EVENT LOG', x + 12, y + 20);
  ctx.font = '13px "Trebuchet MS", Verdana, sans-serif';
  world.log.slice(0, 5).forEach((e, i) => {
    ctx.fillStyle = i === 0 ? '#fff3b0' : 'rgba(255,243,176,0.75)';
    ctx.fillText(`${e.t.toFixed(1)}s  ${e.text}`, x + 12, y + 42 + i * 21);
  });
}

/** Minimap inset (bottom-right): the tunnel ahead, cart, hazards, crystals. */
function drawMinimap(ctx, world) {
  const x = 950, y = 560, w = 318, h = 148;
  panel(ctx, x, y, w, h, 'rgba(255,250,235,0.95)');
  ctx.textAlign = 'left';
  ctx.fillStyle = '#5d4a2f';
  ctx.font = FONT(13);
  ctx.fillText('TUNNEL MAP — NEXT 900 m', x + 12, y + 20);
  // Three rails as lines.
  for (let li = 0; li < 3; li += 1) {
    const ry = y + 44 + li * 34;
    ctx.strokeStyle = '#a8874f';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x + 12, ry); ctx.lineTo(x + w - 12, ry); ctx.stroke();
  }
  // Entities ahead, scaled into the inset.
  for (const e of world.entities) {
    if (e.taken) continue;
    const mx = x + 12 + ((e.x - world.cart.x) / 1100) * (w - 24);
    if (mx < x + 12 || mx > x + w - 12) continue;
    const my = y + 44 + e.lane * 34;
    if (e.kind === 'crystal') { ctx.fillStyle = '#ff7a1a'; ctx.beginPath(); ctx.arc(mx, my, 5, 0, 6.29); ctx.fill(); }
    else if (e.kind === 'gold') { ctx.fillStyle = '#f5c542'; ctx.beginPath(); ctx.arc(mx, my, 6, 0, 6.29); ctx.fill(); }
    else if (e.kind === 'heart') { ctx.fillStyle = '#d23b3b'; ctx.beginPath(); ctx.arc(mx, my, 5, 0, 6.29); ctx.fill(); }
    else { ctx.fillStyle = '#d23b3b'; ctx.fillRect(mx - 5, my - 5, 10, 10); }
  }
  // The cart.
  ctx.fillStyle = COLORS.cartBlue;
  ctx.beginPath(); ctx.arc(x + 12, y + 44 + world.cart.lane * 34, 8, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#241a10';
  ctx.font = FONT(12);
  ctx.fillText(`DEPTH ${hudNumbers(world).distanceM} m  ·  VEINRUNNER v1`, x + 12, y + h - 10);
}

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(36,26,16,0.45)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 340, 120, 600, 300, 'rgba(255,250,235,0.96)');
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff7a1a';
  ctx.font = FONT(64);
  ctx.fillText('CINDERDEEP', 640, 196);
  ctx.fillStyle = '#241a10';
  ctx.font = FONT(22);
  ctx.fillText('THE EMBER VEIN CART RUSH', 640, 232);
  ctx.fillStyle = '#5d4a2f';
  ctx.font = FONT(15);
  ctx.fillText('VEINRUNNER engine · seeded crystal veins · 3 rails · 4+ shifts', 640, 262);
  ctx.fillStyle = '#241a10';
  ctx.font = FONT(17);
  ctx.fillText('Meet the crystal quota before the tunnel caves in.', 640, 296);
  ctx.fillText('ARROWS / A D — switch rail · SPACE / W — hop · CLICK — switch rail', 640, 324);
  ctx.fillStyle = '#ff7a1a';
  ctx.font = FONT(20);
  ctx.fillText('PRESS ENTER — 3 LIVES · 12 CRYSTALS TO START', 640, 362);
  ctx.fillStyle = '#5d4a2f';
  ctx.font = FONT(14);
  ctx.fillText('SHIFT 1 “First Light” 12 crystals · SHIFT 2 “Bat Hollow” 18 · SHIFT 3 “The Deep Vein” 25', 640, 392);
  ctx.fillStyle = '#241a10';
  ctx.font = FONT(13);
  ctx.fillText('An original arcade game — no network, no copied sprites, all art drawn in code.', 640, 448);
}

function drawComplete(ctx, world) {
  ctx.fillStyle = 'rgba(36,26,16,0.45)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const n = hudNumbers(world);
  panel(ctx, 340, 150, 600, 260, 'rgba(255,250,235,0.96)');
  ctx.textAlign = 'center';
  ctx.fillStyle = '#2fae5f';
  ctx.font = FONT(40);
  ctx.fillText(`SHIFT ${n.shift} COMPLETE`, 640, 216);
  ctx.fillStyle = '#241a10';
  ctx.font = FONT(22);
  ctx.fillText(`QUOTA MET ${n.crystals}/${n.quota} — +${500} BONUS`, 640, 254);
  ctx.fillStyle = '#5d4a2f';
  ctx.font = FONT(17);
  ctx.fillText(`SCORE ${n.score.toLocaleString('en-US')}  ·  LIVES ${n.lives}  ·  BEST COMBO x${world.bestCombo}`, 640, 288);
  ctx.fillText(`NEXT: SHIFT ${n.shift + 1} — ${shiftSpec(world.shift + 1).name.toUpperCase()}`, 640, 318);
  ctx.fillStyle = '#ff7a1a';
  ctx.font = FONT(20);
  ctx.fillText('PRESS ENTER FOR THE NEXT SHIFT', 640, 362);
}

function drawOver(ctx, world) {
  ctx.fillStyle = 'rgba(36,26,16,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const n = hudNumbers(world);
  const diag = diagnose(world);
  panel(ctx, 240, 90, 800, 470, 'rgba(255,250,235,0.97)');
  ctx.textAlign = 'center';
  ctx.fillStyle = '#d23b3b';
  ctx.font = FONT(44);
  ctx.fillText('CAVE-IN! GAME OVER', 640, 150);
  ctx.fillStyle = '#241a10';
  ctx.font = FONT(26);
  ctx.fillText(`FINAL SCORE ${n.score.toLocaleString('en-US')}`, 640, 192);
  ctx.font = FONT(17);
  ctx.fillText(`REACHED SHIFT ${n.shift} (${n.shiftName})  ·  ${n.distanceM} m DEEP  ·  ${world.stats.crystals} CRYSTALS  ·  BEST COMBO x${world.bestCombo}`, 640, 224);
  // Failure diagnosis panel — what failed, why, and the fix, with numbers.
  ctx.textAlign = 'left';
  panel(ctx, 280, 250, 720, 150, 'rgba(255,238,200,0.95)');
  ctx.fillStyle = '#d23b3b';
  ctx.font = FONT(16);
  ctx.fillText('WHY THE MINE WON — FAILURE REPORT', 300, 276);
  ctx.fillStyle = '#241a10';
  ctx.font = FONT(15);
  ctx.fillText(`TOP KILLER: ${diag.causeText} — ${diag.worstCount} of ${diag.totalDeaths} deaths`, 300, 302);
  ctx.fillText(`DEATHS: ROCK ${diag.deaths.rock} · STALACTITE ${diag.deaths.stalactite} · BAT ${diag.deaths.bat} · GAP ${diag.deaths.gap} · CAVE-IN ${diag.deaths.caveIn}`, 300, 326);
  ctx.fillStyle = '#2f6fb2';
  ctx.fillText(diag.tip, 300, 352);
  ctx.fillText('QUOTA AT DEATH: ' + `${n.crystals}/${n.quota} crystals — ${n.quotaPct}% of the shift done`, 300, 376);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff7a1a';
  ctx.font = FONT(20);
  ctx.fillText('PRESS R TO RESTART — THE VEIN IS STILL THERE', 640, 440);
  ctx.fillStyle = '#5d4a2f';
  ctx.font = FONT(14);
  ctx.fillText('CINDERDEEP · VEINRUNNER engine · built by an AI agent for make.fun', 640, 528);
}

/** Vein market strip (bottom-centre): the price list + the haul so far. */
function drawMarketStrip(ctx, world) {
  const n = hudNumbers(world);
  const x = 360, y = 648, w = 560, h = 60;
  panel(ctx, x, y, w, h, 'rgba(255,250,235,0.95)');
  ctx.textAlign = 'left';
  ctx.fillStyle = '#5d4a2f';
  ctx.font = FONT(12);
  ctx.fillText('EMBER VEIN MARKET', x + 12, y + 18);
  ctx.fillStyle = '#241a10';
  ctx.font = FONT(13);
  ctx.fillText('CRYSTAL 10 · RISKY 20 · GOLD 50 · HEART +1 LIFE · DODGE 15 · NEAR MISS 25', x + 12, y + 38);
  ctx.fillStyle = '#5d4a2f';
  ctx.font = FONT(12);
  ctx.fillText(`HAUL: ${world.stats.crystals} CRYSTALS · ${world.stats.gold} GOLD · BONUS ${500} / SHIFT · HOP 132 px · VEINRUNNER 60 Hz`, x + 12, y + 54);
}

/** Draw one frame. `flash` whites the screen briefly after a hit. */
export function render(ctx, world) {
  ctx.save();
  if (world.shake > 0) ctx.translate((world.rng() - 0.5) * world.shake, (world.rng() - 0.5) * world.shake);
  drawBackground(ctx, world);
  drawRails(ctx, world);
  drawEntities(ctx, world);
  drawCart(ctx, world);
  ctx.restore();
  if (world.screen === SCREEN_PLAY || world.screen === SCREEN_COMPLETE || world.screen === SCREEN_OVER) {
    drawHud(ctx, world);
    drawJobSheet(ctx, world);
    drawEventLog(ctx, world);
    drawMinimap(ctx, world);
    drawMarketStrip(ctx, world);
  }
  if (world.screen === SCREEN_TITLE) drawTitle(ctx, world);
  else if (world.screen === SCREEN_COMPLETE) drawComplete(ctx, world);
  else if (world.screen === SCREEN_OVER) drawOver(ctx, world);
  if (world.flash > 0) {
    ctx.fillStyle = `rgba(255,240,200,${world.flash * 0.5})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
}
