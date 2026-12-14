// render.js — the cathedral plate, perspective grid, big painterly units,
// move/range overlays, floating combat text and dust in the god rays.
import { COLS, ROWS, terrainAt, tileCenter, tileQuad, unitHeight } from './config.js';
import { attackTargets, reachableTiles, selected, state } from './state.js';

const images = new Map();
export function loadImage(src) {
  if (!images.has(src)) {
    const img = new Image();
    img.src = src;
    images.set(src, img);
  }
  return images.get(src);
}

let plate = null; // cached static layer: background + vignette + light pools
function buildPlate() {
  plate = document.createElement('canvas');
  plate.width = 1280; plate.height = 720;
  const c = plate.getContext('2d');
  const bg = loadImage('assets/cathedral.jpg');
  if (bg.complete && bg.naturalWidth) c.drawImage(bg, 0, 0, 1280, 720);
  else { c.fillStyle = '#14101e'; c.fillRect(0, 0, 1280, 720); }
  // Darken the nave floor so the grid and units read at thumbnail size.
  const grad = c.createLinearGradient(0, 300, 0, 720);
  grad.addColorStop(0, 'rgba(6,4,12,0.05)');
  grad.addColorStop(1, 'rgba(4,2,8,0.55)');
  c.fillStyle = grad; c.fillRect(0, 300, 1280, 420);
  // Stained-glass pools where the light tiles sit.
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    if (terrainAt(x, y) !== 'L') continue;
    const ctr = tileCenter(x, y);
    const pool = c.createRadialGradient(ctr.x, ctr.y, 4, ctr.x, ctr.y, 95);
    pool.addColorStop(0, 'rgba(255,205,110,0.34)');
    pool.addColorStop(0.55, 'rgba(190,120,255,0.16)');
    pool.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = pool;
    c.beginPath(); c.ellipse(ctr.x, ctr.y, 100, 42, 0, 0, Math.PI * 2); c.fill();
  }
  const vig = c.createRadialGradient(640, 360, 320, 640, 360, 820);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.62)');
  c.fillStyle = vig; c.fillRect(0, 0, 1280, 720);
}
export function invalidatePlate() { plate = null; }

function pathQuad(c, x, y) {
  const q = tileQuad(x, y);
  c.beginPath();
  c.moveTo(q[0].x, q[0].y);
  for (let i = 1; i < 4; i++) c.lineTo(q[i].x, q[i].y);
  c.closePath();
}

function drawBoard(c, now) {
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const t = terrainAt(x, y);
    pathQuad(c, x, y);
    if (t === '#') c.fillStyle = 'rgba(30,24,20,0.72)';
    else if (t === 'A') c.fillStyle = `rgba(255,205,110,${0.24 + 0.1 * Math.sin(now / 420)})`;
    else if (t === 'L') c.fillStyle = 'rgba(255,190,90,0.13)';
    else if (t === 'S') c.fillStyle = 'rgba(40,60,160,0.20)';
    else c.fillStyle = (x + y) % 2 ? 'rgba(16,20,34,0.34)' : 'rgba(28,30,48,0.30)';
    c.fill();
    c.strokeStyle = 'rgba(120,230,215,0.34)';
    c.lineWidth = 1.2;
    c.stroke();
    if (t === '#') { // rubble glyph
      const ctr = tileCenter(x, y);
      c.fillStyle = 'rgba(74,64,54,0.95)';
      for (const [ox, oy, s] of [[-20, 6, 15], [2, -4, 19], [22, 7, 13]]) {
        c.beginPath();
        c.moveTo(ctr.x + ox - s, ctr.y + oy + 7);
        c.lineTo(ctr.x + ox - s * 0.3, ctr.y + oy - s * 0.7);
        c.lineTo(ctr.x + ox + s * 0.7, ctr.y + oy - s * 0.35);
        c.lineTo(ctr.x + ox + s, ctr.y + oy + 7);
        c.closePath(); c.fill();
      }
      c.fillStyle = 'rgba(190,170,140,0.5)';
      c.fillRect(ctr.x - 14, ctr.y - 12, 16, 3);
    }
    if (t === 'A') {
      const ctr = tileCenter(x, y);
      c.fillStyle = '#ffe9b0';
      c.font = 'bold 15px Georgia';
      c.textAlign = 'center';
      c.fillText('✦ ALTAR', ctr.x, ctr.y - 16);
    }
  }
}

function drawOverlays(c, now) {
  const sel = selected();
  if (state.phase !== 'player' || state.over || !sel || sel.dead) return;
  const pulse = 0.5 + 0.22 * Math.sin(now / 260);
  if (state.shadowstep) {
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      if (Math.abs(x - sel.x) + Math.abs(y - sel.y) > 4) continue;
      if (terrainAt(x, y) === '#') continue;
      pathQuad(c, x, y);
      c.fillStyle = `rgba(170,90,255,${pulse * 0.55})`;
      c.fill();
    }
    return;
  }
  if (!sel.moved) {
    for (const t of reachableTiles(sel)) {
      pathQuad(c, t.x, t.y);
      c.fillStyle = `rgba(16,225,195,${0.34 + pulse * 0.34})`;
      c.fill();
      c.strokeStyle = 'rgba(90,255,230,0.85)';
      c.lineWidth = 1.6; c.stroke();
    }
  }
  if (!sel.acted) {
    // Attack range ring around the selected hero, targets ringed in red.
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      if (Math.abs(x - sel.x) + Math.abs(y - sel.y) > sel.range) continue;
      if (x === sel.x && y === sel.y) continue;
      pathQuad(c, x, y);
      c.fillStyle = 'rgba(255,55,80,0.30)';
      c.strokeStyle = 'rgba(255,110,130,0.55)';
      c.lineWidth = 1.4; c.stroke();
      c.fill();
    }
    for (const foe of attackTargets(sel)) {
      const ctr = tileCenter(foe.x, foe.y);
      c.strokeStyle = `rgba(255,70,90,${0.65 + 0.35 * Math.sin(now / 200)})`;
      c.lineWidth = 3;
      c.beginPath(); c.ellipse(ctr.x, ctr.y + 6, 52, 20, 0, 0, Math.PI * 2); c.stroke();
    }
  }
}

function drawUnit(c, unit, now) {
  const ctr = tileCenter(unit.x, unit.y);
  const bob = unit.dead ? 0 : Math.sin(now / 620 + unit.speed) * 2.2;
  const lungeX = unit.lunge * (unit.side === 'hero' ? 26 : -26);
  const feetX = (unit.px ?? ctr.x) + lungeX;
  const feetY = (unit.py ?? ctr.y) + 16 + bob;
  const h = unitHeight(unit.y);
  const img = loadImage(unit.sprite);
  // Ground ring: teal for heroes, crimson for the undead.
  c.strokeStyle = unit.side === 'hero' ? 'rgba(55,224,200,0.9)' : 'rgba(255,77,94,0.9)';
  c.lineWidth = state.selectedId === unit.id && state.phase === 'player' ? 4 : 2.4;
  c.beginPath(); c.ellipse(feetX, feetY + 4, h * 0.34, h * 0.115, 0, 0, Math.PI * 2); c.stroke();
  c.fillStyle = 'rgba(0,0,0,0.45)';
  c.beginPath(); c.ellipse(feetX, feetY + 5, h * 0.3, h * 0.09, 0, 0, Math.PI * 2); c.fill();
  if (img.complete && img.naturalWidth) {
    const w = h * (img.naturalWidth / img.naturalHeight);
    c.save();
    c.globalAlpha = unit.fade;
    if (unit.tint) c.filter = unit.tint;
    if (unit.flash > 0) c.filter = 'brightness(2.6) saturate(0.2)';
    if (unit.side === 'enemy') { // face the heroes
      c.translate(feetX, 0); c.scale(-1, 1);
      c.drawImage(img, -w / 2, feetY - h, w, h);
    } else {
      c.drawImage(img, feetX - w / 2, feetY - h, w, h);
    }
    c.restore();
  }
  if (unit.dead) return;
  // Name plate + HP bar above the head.
  const topY = feetY - h - 26;
  c.font = 'bold 13px Georgia';
  c.textAlign = 'center';
  c.fillStyle = 'rgba(5,3,10,0.72)';
  const label = unit.name;
  const tw = c.measureText(label).width + 16;
  c.fillRect(feetX - tw / 2, topY - 14, tw, 19);
  c.fillStyle = unit.side === 'hero' ? '#aef3e2' : '#ffb3ba';
  c.fillText(label, feetX, topY);
  const bw = 74;
  c.fillStyle = 'rgba(10,6,14,0.85)';
  c.fillRect(feetX - bw / 2, topY + 7, bw, 8);
  c.fillStyle = unit.side === 'hero' ? '#2fe08f' : '#ff5468';
  c.fillRect(feetX - bw / 2 + 1, topY + 8, (bw - 2) * Math.max(0, unit.hp / unit.maxHp), 6);
  if (unit.shield > 0) {
    c.fillStyle = '#8fd8ff';
    c.font = 'bold 12px Georgia';
    c.fillText(`⛨ ${unit.shield}`, feetX, topY + 29);
  }
  if (unit.side === 'hero' && state.phase === 'player' && unit.moved && unit.acted) {
    c.fillStyle = 'rgba(200,190,160,0.95)';
    c.font = 'bold 12px Georgia';
    c.fillText('DONE', feetX, topY + 29);
  }
}

const dust = Array.from({ length: 70 }, () => ({
  x: 620 + Math.random() * 620, y: 90 + Math.random() * 520,
  r: 0.8 + Math.random() * 2.1, s: 0.08 + Math.random() * 0.25,
}));

export function draw(c, now) {
  if (!plate) buildPlate();
  c.save();
  if (state.shake > 0) {
    c.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
    state.shake *= 0.86;
    if (state.shake < 0.3) state.shake = 0;
  }
  c.drawImage(plate, 0, 0);
  drawBoard(c, now);
  drawOverlays(c, now);
  const sorted = [...state.units].sort((a, b) => a.y - b.y);
  for (const unit of sorted) drawUnit(c, unit, now);
  // Dust motes drifting through the stained-glass rays.
  c.fillStyle = 'rgba(255,230,180,0.5)';
  for (const d of dust) {
    d.y += d.s; d.x -= d.s * 0.6;
    if (d.y > 640) { d.y = 90; d.x = 700 + Math.random() * 540; }
    c.beginPath(); c.arc(d.x, d.y, d.r, 0, Math.PI * 2); c.fill();
  }
  // Combat particles.
  state.particles = state.particles.filter((p) => now - p.born < p.life);
  for (const p of state.particles) {
    const t = (now - p.born) / p.life;
    c.globalAlpha = 1 - t;
    c.fillStyle = p.color;
    c.beginPath();
    c.arc(p.x + p.vx * t * 60, p.y + p.vy * t * 60 + t * t * 46, p.r * (1 - t * 0.6), 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;
  // Floating damage / miss / heal text.
  state.floaters = state.floaters.filter((f) => now - f.born < 1250);
  for (const f of state.floaters) {
    const t = (now - f.born) / 1250;
    c.globalAlpha = 1 - t * t;
    c.font = `bold ${f.size}px Georgia`;
    c.textAlign = 'center';
    c.lineWidth = 4; c.strokeStyle = 'rgba(0,0,0,0.85)';
    const yy = f.y - t * 64;
    c.strokeText(f.text, f.x, yy);
    c.fillStyle = f.color;
    c.fillText(f.text, f.x, yy);
  }
  c.globalAlpha = 1;
  c.restore();
}

export function burst(x, y, color, count = 22) {
  const now = performance.now();
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 0.6 + Math.random() * 2.4;
    state.particles.push({
      x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 1.2,
      r: 2 + Math.random() * 3.4, color, born: now, life: 480 + Math.random() * 420,
    });
  }
}

export function floater(x, y, text, color = '#ffd98a', size = 30) {
  state.floaters.push({ x, y, text, color, size, born: performance.now() });
}
