// config.js — board geometry, terrain and the unit roster.
export const COLS = 9;
export const ROWS = 6;

// Terrain per row, far (altar) to near. A altar, L stained-light pool,
// S shadow, # rubble (blocked), . broken flagstones.
export const TERRAIN = [
  '....A....',
  '.L..#..L.',
  '..S...S..',
  '.#..L..#.',
  '..S...S..',
  '....L....',
];

export const terrainAt = (x, y) => TERRAIN[y][x];
export const inBoard = (x, y) => x >= 0 && x < COLS && y >= 0 && y < ROWS;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

// Perspective board: far rows are narrower and higher on screen.
export function tileCorner(x, y) {
  const t = y / ROWS;
  const left = 318 - 210 * t;
  const right = 962 + 210 * t;
  const top = 300 + 278 * Math.pow(t, 1.18);
  return { x: left + (right - left) * (x / COLS), y: top };
}
export function tileQuad(x, y) {
  return [tileCorner(x, y), tileCorner(x + 1, y), tileCorner(x + 1, y + 1), tileCorner(x, y + 1)];
}
export function tileCenter(x, y) {
  const q = tileQuad(x, y);
  return {
    x: (q[0].x + q[1].x + q[2].x + q[3].x) / 4,
    y: (q[0].y + q[1].y + q[2].y + q[3].y) / 4,
  };
}
export const unitHeight = (y) => 118 + y * 15;

// The roster: three heroes against five undead. Speed sets the turn order.
export const ROSTER = [
  { id: 'liebe', name: 'LIEBE', cls: 'COMMANDER', side: 'hero', x: 2, y: 4, hp: 46, move: 3, range: 2, dmg: 12, speed: 8, hit: 88,
    sprite: 'assets/liebe.png', portrait: 'assets/p-liebe.jpg',
    ability: 'RADIANT RALLY', abilityText: 'Heal every hero for 14', cooldown: 3 },
  { id: 'kael', name: 'SIR KAEL', cls: 'KNIGHT', side: 'hero', x: 3, y: 5, hp: 60, move: 3, range: 1, dmg: 15, speed: 6, hit: 90,
    sprite: 'assets/kael.png', portrait: 'assets/p-kael.jpg',
    ability: 'AEGIS WALL', abilityText: 'Shield self and adjacent heroes for 12', cooldown: 3 },
  { id: 'ash', name: 'ASH', cls: 'ROGUE', side: 'hero', x: 1, y: 5, hp: 38, move: 4, range: 1, dmg: 13, speed: 9, hit: 95,
    sprite: 'assets/ash.png', portrait: 'assets/p-ash.jpg',
    ability: 'SHADOWSTEP', abilityText: 'Teleport up to 4 tiles; next strike +6', cooldown: 2 },
  { id: 'necro', name: 'NECROMANCER', cls: 'ENEMY · CASTER', side: 'enemy', x: 6, y: 1, hp: 24, move: 3, range: 3, dmg: 6, speed: 5, hit: 82,
    sprite: 'assets/necro.png', portrait: 'assets/p-necro.jpg' },
  { id: 'wraith', name: 'GLASS WRAITH', cls: 'ENEMY · SPECTER', side: 'enemy', x: 7, y: 0, hp: 20, move: 4, range: 2, dmg: 6, speed: 7, hit: 85,
    sprite: 'assets/necro.png', portrait: 'assets/p-necro.jpg', tint: 'hue-rotate(70deg) brightness(1.25)' },
  { id: 'bone1', name: 'BONE GUARD', cls: 'ENEMY · SKELETON', side: 'enemy', x: 7, y: 2, hp: 26, move: 3, range: 1, dmg: 7, speed: 4, hit: 86,
    sprite: 'assets/bone.png', portrait: 'assets/p-bone.jpg' },
  { id: 'bone2', name: 'BONE GUARD', cls: 'ENEMY · SKELETON', side: 'enemy', x: 5, y: 2, hp: 26, move: 3, range: 1, dmg: 7, speed: 4, hit: 86,
    sprite: 'assets/bone.png', portrait: 'assets/p-bone.jpg', tint: 'sepia(.5) hue-rotate(-18deg)' },
  { id: 'archer', name: 'BONE ARCHER', cls: 'ENEMY · ARCHER', side: 'enemy', x: 8, y: 3, hp: 19, move: 3, range: 3, dmg: 6, speed: 5, hit: 80,
    sprite: 'assets/bone.png', portrait: 'assets/p-bone.jpg', tint: 'hue-rotate(160deg) brightness(1.15)' },
];
