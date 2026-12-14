// state.js — battle state, movement reach, combat maths and win/lose checks.
import { COLS, ROWS, ROSTER, inBoard, manhattan, terrainAt } from './config.js';

export const state = {
  units: [], round: 1, phase: 'player', selectedId: 'liebe',
  altarHold: 0, over: null, busy: false, shadowstep: false,
  floaters: [], particles: [], shake: 0, bannerUntil: 0,
};

export function resetBattle() {
  state.units = ROSTER.map((r) => ({
    ...r, maxHp: r.hp, shield: 0, moved: false, acted: false,
    cd: 0, empowered: false, dead: false, flash: 0, lunge: 0, fade: 1,
    px: null, py: null,
  }));
  state.round = 1; state.phase = 'player'; state.selectedId = 'liebe';
  state.altarHold = 0; state.over = null; state.busy = false;
  state.shadowstep = false; state.floaters = []; state.particles = [];
}

export const unitById = (id) => state.units.find((u) => u.id === id);
export const alive = (side) => state.units.filter((u) => u.side === side && !u.dead);
export const selected = () => unitById(state.selectedId);
export const unitAt = (x, y) => state.units.find((u) => !u.dead && u.x === x && u.y === y);

// Breadth-first reach: rubble and bodies block the path.
export function reachableTiles(unit, budget = unit.move) {
  const seen = new Map([[`${unit.x},${unit.y}`, 0]]);
  const queue = [{ x: unit.x, y: unit.y, d: 0 }];
  while (queue.length) {
    const cur = queue.shift();
    if (cur.d >= budget) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy, key = `${x},${y}`;
      if (!inBoard(x, y) || seen.has(key)) continue;
      if (terrainAt(x, y) === '#' || unitAt(x, y)) continue;
      seen.set(key, cur.d + 1);
      queue.push({ x, y, d: cur.d + 1 });
    }
  }
  seen.delete(`${unit.x},${unit.y}`);
  return [...seen.keys()].map((k) => {
    const [x, y] = k.split(',').map(Number);
    return { x, y };
  });
}

export function attackTargets(unit) {
  return state.units.filter((u) => !u.dead && u.side !== unit.side
    && manhattan(unit, u) <= unit.range);
}

// Damage preview shared by the tooltip and the real strike, so the
// number the player reads is the number the game rolls around.
export function previewDamage(attacker, defender) {
  let dmg = attacker.dmg;
  const notes = [];
  if (terrainAt(attacker.x, attacker.y) === 'L') { dmg += 3; notes.push('light pool +3'); }
  if (terrainAt(defender.x, defender.y) === 'S') { dmg -= 3; notes.push('shadow −3'); }
  if (attacker.empowered) { dmg += 6; notes.push('shadowstep +6'); }
  dmg = Math.max(1, dmg);
  return { dmg, hit: attacker.hit, notes, lethal: dmg >= defender.hp + defender.shield };
}

export function applyDamage(defender, amount) {
  const absorbed = Math.min(defender.shield, amount);
  defender.shield -= absorbed;
  defender.hp -= amount - absorbed;
  if (defender.hp <= 0) { defender.hp = 0; defender.dead = true; }
  return absorbed;
}

export function checkEnd() {
  if (state.over) return state.over;
  if (alive('enemy').length === 0) state.over = 'victory';
  else if (alive('hero').length === 0) state.over = 'defeat';
  else if (state.altarHold >= 2) state.over = 'victory';
  return state.over;
}

export function turnOrder() {
  return [...state.units].sort((a, b) => b.speed - a.speed);
}

export { COLS, ROWS };
