// main.js — input, HUD, turn flow and the render loop for
// Requiem of the Glass Altar, a turn-based tactics battle in a ruined
// gothic cathedral: secure the altar or destroy the undead.
import { COLS, ROWS, manhattan, terrainAt, tileCenter, tileQuad } from './config.js';
import {
  alive, attackTargets, checkEnd, previewDamage, reachableTiles,
  resetBattle, selected, state, turnOrder, unitAt, unitById,
} from './state.js';
import { animateMove, runEnemyPhase, strike, useAbility } from './combat.js';
import { draw, invalidatePlate, loadImage } from './render.js';
import { sfx, startPad, toggleMute } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const $ = (id) => document.getElementById(id);
let hoverTile = null;
let activeEnemyId = null;

for (const src of ['assets/cathedral.jpg', 'assets/liebe.png', 'assets/kael.png',
  'assets/ash.png', 'assets/necro.png', 'assets/bone.png']) {
  const img = loadImage(src);
  img.addEventListener('load', invalidatePlate);
}

function fitStage() {
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
  $('stage').style.transform = `scale(${scale})`;
}
window.addEventListener('resize', fitStage);
fitStage();

function banner(text, ms = 1700) {
  const el = $('banner');
  el.textContent = text;
  el.style.opacity = '1';
  clearTimeout(banner.timer);
  banner.timer = setTimeout(() => { el.style.opacity = '0'; }, ms);
}

function refreshHud() {
  $('roundlabel').textContent = state.over
    ? 'BATTLE ENDED'
    : `ROUND ${state.round} · ${state.phase === 'player' ? 'YOUR MOVE' : 'UNDEAD TURN'}`;
  const order = $('turnorder');
  order.innerHTML = '';
  for (const unit of turnOrder()) {
    const div = document.createElement('div');
    div.className = 'portrait' + (unit.side === 'enemy' ? ' enemy' : '');
    const isActive = state.phase === 'player'
      ? unit.id === state.selectedId && unit.side === 'hero'
      : unit.id === activeEnemyId;
    if (isActive) div.classList.add('active');
    if (unit.dead) div.classList.add('dead');
    else if (unit.side === 'hero' && unit.moved && unit.acted) div.classList.add('done');
    div.innerHTML = `<img src="${unit.portrait}" alt=""><div class="nm">${unit.name.split(' ')[0]}</div>`;
    div.title = `${unit.name} — ${unit.cls} · HP ${unit.hp}/${unit.maxHp}`;
    if (unit.side === 'hero' && !unit.dead) {
      div.style.cursor = 'pointer';
      div.addEventListener('click', () => selectHero(unit.id));
    }
    order.appendChild(div);
  }
  const sel = selected();
  if (sel) {
    const terrain = terrainAt(sel.x, sel.y);
    const terrainText = terrain === 'L' ? 'in a light pool (+3 damage)'
      : terrain === 'S' ? 'in shadow (−3 damage taken)'
      : terrain === 'A' ? 'holding the ALTAR' : 'on broken flagstones';
    $('unitcard').innerHTML = `
      <h2>${sel.name}</h2>
      <div class="cls">${sel.cls} · MOVE ${sel.move} · RANGE ${sel.range}</div>
      <div id="hpbar"><div id="hpfill" style="width:${(sel.hp / sel.maxHp) * 100}%"></div></div>
      <div class="row"><span class="hp">HP ${sel.hp}/${sel.maxHp}</span>
        ${sel.shield ? `<span class="ap">⛨ ${sel.shield}</span>` : ''}
        <span class="gold">DMG ${sel.dmg}</span> <span class="ap">HIT ${sel.hit}%</span></div>
      <div class="row">${sel.moved ? 'Moved' : 'Can move'} · ${sel.acted ? 'Acted' : 'Can attack'} · ${terrainText}</div>
      <div class="row" style="color:#b49b62">${sel.ability}: ${sel.abilityText}${sel.cd ? ` (ready in ${sel.cd})` : ''}</div>`;
  }
  const canAct = state.phase === 'player' && !state.busy && !state.over && sel && !sel.dead;
  $('btn-end').disabled = !canAct;
  $('btn-attack').disabled = !canAct || sel.acted || attackTargets(sel).length === 0;
  $('btn-ability').disabled = !canAct || sel.acted || sel.cd > 0;
  $('btn-ability').textContent = sel ? sel.ability : 'ABILITY';
  $('btn-attack').textContent = sel && attackTargets(sel).length
    ? `ATTACK (${attackTargets(sel).length})` : 'ATTACK';
}

function selectHero(id) {
  if (state.phase !== 'player' || state.busy || state.over) return;
  const unit = unitById(id);
  if (!unit || unit.dead || unit.side !== 'hero') return;
  state.selectedId = id;
  state.shadowstep = false;
  sfx.select();
  refreshHud();
}

function pointInQuad(px, py, quad) {
  let inside = false;
  for (let i = 0, j = 3; i < 4; j = i++) {
    const xi = quad[i].x, yi = quad[i].y, xj = quad[j].x, yj = quad[j].y;
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function tileAtEvent(event) {
  const rect = canvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) * (1280 / rect.width);
  const py = (event.clientY - rect.top) * (720 / rect.height);
  // The tile under the cursor wins first, so clicking an enemy standing
  // behind a hero attacks that enemy instead of selecting the hero.
  let quadTile = null;
  for (let y = ROWS - 1; y >= 0 && !quadTile; y--) for (let x = 0; x < COLS; x++) {
    if (pointInQuad(px, py, tileQuad(x, y))) { quadTile = { x, y }; break; }
  }
  if (quadTile && unitAt(quadTile.x, quadTile.y)) return { ...quadTile, px, py };
  // Otherwise a click on a tall sprite's body selects its tile,
  // enemies first so attack clicks are never stolen.
  const bySide = [...state.units].sort((a, b) =>
    (a.side === b.side ? b.y - a.y : a.side === 'enemy' ? -1 : 1));
  for (const unit of bySide) {
    if (unit.dead) continue;
    const ctr = tileCenter(unit.x, unit.y);
    if (Math.abs(px - ctr.x) < 46 && py > ctr.y - 175 && py < ctr.y + 30) {
      return { x: unit.x, y: unit.y, px, py };
    }
  }
  if (quadTile) return { ...quadTile, px, py };
  return { x: -1, y: -1, px, py };
}

async function afterAction() {
  checkEnd();
  refreshHud();
  if (state.over) return showEnd();
  const sel = selected();
  if (sel && sel.moved && sel.acted) {
    const next = alive('hero').find((h) => !(h.moved && h.acted));
    if (next) state.selectedId = next.id;
    refreshHud();
  }
}

canvas.addEventListener('click', async (event) => {
  startPad();
  if (state.phase !== 'player' || state.busy || state.over) return;
  const tile = tileAtEvent(event);
  if (tile.x < 0) return;
  const sel = selected();
  const clicked = unitAt(tile.x, tile.y);
  if (state.shadowstep && sel) {
    if (!clicked && terrainAt(tile.x, tile.y) !== '#'
      && manhattan(sel, tile) <= 4 && manhattan(sel, tile) > 0) {
      state.busy = true;
      state.shadowstep = false;
      await useAbility(sel, tile);
      state.busy = false;
      await afterAction();
    } else {
      state.shadowstep = false;
      refreshHud();
    }
    return;
  }
  if (clicked && clicked.side === 'hero') return selectHero(clicked.id);
  if (!sel || sel.dead) return;
  if (clicked && clicked.side === 'enemy' && !sel.acted
    && manhattan(sel, clicked) <= sel.range) {
    state.busy = true;
    sel.acted = true;
    hideTooltip();
    await strike(sel, clicked);
    state.busy = false;
    await afterAction();
    return;
  }
  if (!clicked && !sel.moved
    && reachableTiles(sel).some((t) => t.x === tile.x && t.y === tile.y)) {
    state.busy = true;
    sel.moved = true;
    sfx.move();
    await animateMove(sel, tile);
    state.busy = false;
    await afterAction();
  }
});

function hideTooltip() { $('tooltip').style.display = 'none'; }

canvas.addEventListener('mousemove', (event) => {
  const tile = tileAtEvent(event);
  hoverTile = tile;
  const sel = selected();
  const foe = tile.x >= 0 ? unitAt(tile.x, tile.y) : null;
  const tip = $('tooltip');
  if (foe && foe.side === 'enemy' && sel && state.phase === 'player' && !sel.acted) {
    const p = previewDamage(sel, foe);
    const inRange = manhattan(sel, foe) <= sel.range;
    tip.innerHTML = `<b>${foe.name}</b> · HP ${foe.hp}/${foe.maxHp}${foe.shield ? ` ⛨${foe.shield}` : ''}<br>`
      + (inRange
        ? `${sel.name} strikes for <b>${p.dmg}</b> · ${p.hit}% hit${p.notes.length ? ` (${p.notes.join(', ')})` : ''}`
          + (p.lethal ? '<br><b style="color:#ff8a96">LETHAL — this blow ends it</b>' : '')
        : `Out of range — ${sel.name} reaches ${sel.range}, distance is ${manhattan(sel, foe)}`);
    tip.style.display = 'block';
    tip.style.left = `${Math.min(980, tile.px + 24)}px`;
    tip.style.top = `${Math.max(96, tile.py - 90)}px`;
  } else if (foe) {
    tip.innerHTML = `<b>${foe.name}</b> · ${foe.cls}<br>HP ${foe.hp}/${foe.maxHp} · MOVE ${foe.move} · RANGE ${foe.range} · DMG ${foe.dmg}`;
    tip.style.display = 'block';
    tip.style.left = `${Math.min(980, tile.px + 24)}px`;
    tip.style.top = `${Math.max(96, tile.py - 90)}px`;
  } else {
    hideTooltip();
  }
});
canvas.addEventListener('mouseleave', hideTooltip);

$('btn-attack').addEventListener('click', () => {
  const sel = selected();
  if (!sel) return;
  const targets = attackTargets(sel);
  if (targets.length === 1) {
    const ctr = tileCenter(targets[0].x, targets[0].y);
    canvas.dispatchEvent(new MouseEvent('click', {
      clientX: canvas.getBoundingClientRect().left + ctr.x * (canvas.getBoundingClientRect().width / 1280),
      clientY: canvas.getBoundingClientRect().top + ctr.y * (canvas.getBoundingClientRect().height / 720),
      bubbles: true,
    }));
  } else {
    banner('CHOOSE A RED-RINGED ENEMY', 1300);
  }
});

$('btn-ability').addEventListener('click', async () => {
  startPad();
  const sel = selected();
  if (!sel || state.busy || state.phase !== 'player') return;
  if (sel.id === 'ash') {
    state.shadowstep = true;
    banner('SHADOWSTEP — CHOOSE A TILE', 1500);
    refreshHud();
    return;
  }
  state.busy = true;
  await useAbility(sel);
  state.busy = false;
  await afterAction();
});

async function endTurn() {
  if (state.phase !== 'player' || state.busy || state.over) return;
  startPad();
  hideTooltip();
  // Altar holding is judged as the heroes' turn closes.
  const holder = alive('hero').find((h) => terrainAt(h.x, h.y) === 'A');
  if (holder) {
    state.altarHold += 1;
    banner(state.altarHold >= 2 ? 'THE ALTAR IS SECURED' : `ALTAR HELD — ${state.altarHold} OF 2 ROUNDS`, 1900);
    if (checkEnd()) return showEnd();
  } else if (state.altarHold > 0) {
    state.altarHold = 0;
    banner('THE ALTAR IS LOST', 1500);
  }
  state.phase = 'enemy';
  state.shadowstep = false;
  refreshHud();
  await new Promise((r) => setTimeout(r, 650));
  banner('THE UNDEAD ADVANCE', 1400);
  sfx.turn();
  state.busy = true;
  await runEnemyPhase((id) => { activeEnemyId = id; refreshHud(); });
  state.busy = false;
  activeEnemyId = null;
  if (checkEnd()) return showEnd();
  state.round += 1;
  state.phase = 'player';
  for (const hero of alive('hero')) {
    hero.moved = false; hero.acted = false;
    if (hero.cd > 0) hero.cd -= 1;
  }
  const first = alive('hero')[0];
  if (first) state.selectedId = first.id;
  banner(`ROUND ${state.round} — YOUR MOVE`, 1500);
  sfx.turn();
  refreshHud();
}
$('btn-end').addEventListener('click', endTurn);

function showEnd() {
  refreshHud();
  const victory = state.over === 'victory';
  $('ov-title').textContent = victory ? 'VICTORY' : 'REQUIEM';
  $('ov-text').innerHTML = victory
    ? (state.altarHold >= 2
      ? 'The altar flame takes the stained glass, and the undead kneel in coloured light.<br>The cathedral is yours in ' + state.round + ' rounds.'
      : 'The last undead shatters beneath the rose window.<br>The cathedral is yours in ' + state.round + ' rounds.')
    : 'The glass darkens. The undead keep the altar — this time.<br>Use light pools, shadow and abilities, and try again.';
  $('overlay').style.display = 'flex';
  if (victory) sfx.victory(); else sfx.defeat();
}

function restart() {
  resetBattle();
  $('overlay').style.display = 'none';
  banner('ROUND 1 — YOUR MOVE', 1600);
  refreshHud();
}
$('btn-restart').addEventListener('click', restart);
$('mute').addEventListener('click', () => {
  $('mute').textContent = toggleMute() ? 'SOUND OFF' : 'SOUND ON';
});

window.addEventListener('keydown', (event) => {
  if (event.key === ' ') { event.preventDefault(); endTurn(); }
  else if (event.key === 'Tab') {
    event.preventDefault();
    const heroes = alive('hero');
    const idx = heroes.findIndex((h) => h.id === state.selectedId);
    const next = heroes[(idx + 1) % heroes.length];
    if (next) selectHero(next.id);
  } else if (event.key === 'Escape') { state.shadowstep = false; refreshHud(); }
  else if (event.key.toLowerCase() === 'r') restart();
});

resetBattle();
banner('SECURE THE ALTAR', 1900);
refreshHud();

function loop(now) {
  draw(ctx, now);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// Test hooks: the same state the player sees, for scripted playtests.
window.__requiem = { state, selectHero, endTurn, restart };
