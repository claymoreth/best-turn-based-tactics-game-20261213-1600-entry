// combat.js — strikes, abilities and the undead AI turn.
import { manhattan, terrainAt, tileCenter } from './config.js';
import { alive, applyDamage, checkEnd, previewDamage, reachableTiles, state } from './state.js';
import { burst, floater } from './render.js';
import { sfx } from './audio.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function animateMove(unit, to) {
  const from = tileCenter(unit.x, unit.y);
  const dest = tileCenter(to.x, to.y);
  unit.x = to.x; unit.y = to.y;
  const steps = 16;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    unit.px = from.x + (dest.x - from.x) * t;
    unit.py = from.y + (dest.y - from.y) * t - Math.sin(t * Math.PI) * 12;
    await wait(22);
  }
  unit.px = null; unit.py = null;
}

export async function strike(attacker, defender) {
  const preview = previewDamage(attacker, defender);
  const ctr = tileCenter(defender.x, defender.y);
  attacker.lunge = 1;
  await wait(150);
  attacker.lunge = 0;
  const roll = Math.random() * 100;
  if (roll > preview.hit) {
    floater(ctr.x, ctr.y - 120, 'MISS', '#cfd8ff', 30);
    floater(ctr.x, ctr.y - 86, `${preview.hit}% hit — the glass light betrayed the blow`, '#9db8ff', 15);
    sfx.miss();
    await wait(430);
    return;
  }
  const crit = Math.random() < 0.15;
  const dmg = Math.round(preview.dmg * (crit ? 1.5 : 1) * (0.9 + Math.random() * 0.2));
  const absorbed = applyDamage(defender, dmg);
  defender.flash = 1;
  state.shake = crit ? 11 : 6;
  burst(ctr.x, ctr.y - 70, attacker.side === 'hero' ? '#ffd98a' : '#c77dff', crit ? 34 : 22);
  floater(ctr.x, ctr.y - 126, crit ? `CRIT −${dmg}` : `−${dmg}`, crit ? '#ffb84d' : '#ffffff', crit ? 38 : 32);
  if (absorbed > 0) floater(ctr.x, ctr.y - 92, `shield absorbed ${absorbed}`, '#8fd8ff', 16);
  if (crit) sfx.crit(); else sfx.strike();
  attacker.empowered = false;
  await wait(300);
  defender.flash = 0;
  if (defender.dead) {
    burst(ctr.x, ctr.y - 60, '#e8e4ff', 40);
    floater(ctr.x, ctr.y - 160, `${defender.name} FALLS`, '#f6e7bd', 26);
    sfx.death();
    for (let i = 0; i < 10; i++) { defender.fade = 1 - i / 10; await wait(45); }
    defender.fade = 0.25;
  }
  checkEnd();
}

export async function useAbility(unit, targetTile = null) {
  if (unit.cd > 0 || unit.acted) return false;
  const ctr = tileCenter(unit.x, unit.y);
  if (unit.id === 'liebe') {
    for (const hero of alive('hero')) {
      hero.hp = Math.min(hero.maxHp, hero.hp + 14);
      const hc = tileCenter(hero.x, hero.y);
      burst(hc.x, hc.y - 70, '#7df0c0', 18);
      floater(hc.x, hc.y - 130, '+14', '#7df0c0', 28);
    }
    floater(ctr.x, ctr.y - 175, 'RADIANT RALLY', '#ffe9b0', 30);
    sfx.heal();
  } else if (unit.id === 'kael') {
    for (const hero of alive('hero')) {
      if (manhattan(unit, hero) <= 1) {
        hero.shield += 12;
        const hc = tileCenter(hero.x, hero.y);
        burst(hc.x, hc.y - 70, '#8fd8ff', 18);
        floater(hc.x, hc.y - 130, '⛨ +12', '#8fd8ff', 26);
      }
    }
    floater(ctr.x, ctr.y - 175, 'AEGIS WALL', '#bfe9ff', 30);
    sfx.shield();
  } else if (unit.id === 'ash' && targetTile) {
    burst(ctr.x, ctr.y - 60, '#c77dff', 26);
    unit.x = targetTile.x; unit.y = targetTile.y;
    unit.empowered = true; unit.moved = true;
    const dest = tileCenter(unit.x, unit.y);
    burst(dest.x, dest.y - 60, '#c77dff', 26);
    floater(dest.x, dest.y - 150, 'SHADOWSTEP +6', '#d9a8ff', 26);
    sfx.teleport();
  } else {
    return false;
  }
  unit.acted = true;
  unit.cd = unit.cooldown;
  await wait(420);
  return true;
}

// One undead activation: strike if able, else hunt the nearest hero
// (the Necromancer hunts Liebe), preferring light pools to stand in.
async function enemyActivation(enemy, onActive) {
  if (enemy.dead || state.over) return;
  onActive(enemy.id);
  await wait(300);
  const heroes = alive('hero');
  if (!heroes.length) return;
  const pickTarget = (from) => {
    const inRange = heroes.filter((h) => manhattan(from, h) <= enemy.range);
    if (!inRange.length) return null;
    if (enemy.id === 'necro') {
      const liebe = inRange.find((h) => h.id === 'liebe');
      if (liebe) return liebe;
    }
    return inRange.sort((a, b) => (a.hp + a.shield) - (b.hp + b.shield))[0];
  };
  let target = pickTarget(enemy);
  if (!target) {
    const tiles = reachableTiles(enemy);
    let best = null, bestScore = Infinity;
    for (const tile of tiles) {
      const nearest = Math.min(...heroes.map((h) => manhattan(tile, h)));
      const canHit = heroes.some((h) => manhattan(tile, h) <= enemy.range) ? 0 : 6;
      const lightBonus = terrainAt(tile.x, tile.y) === 'L' ? -1.5 : 0;
      const score = nearest + canHit + lightBonus;
      if (score < bestScore) { bestScore = score; best = tile; }
    }
    if (best) {
      sfx.move();
      await animateMove(enemy, best);
    }
    target = pickTarget(enemy);
  }
  if (target && !state.over) await strike(enemy, target);
  await wait(260);
}

export async function runEnemyPhase(onActive) {
  const order = alive('enemy').sort((a, b) => b.speed - a.speed);
  for (const enemy of order) {
    if (state.over) break;
    await enemyActivation(enemy, onActive);
    checkEnd();
  }
}
