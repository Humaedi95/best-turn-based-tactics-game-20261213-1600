// Emberline Tactics — core rules, written from scratch.
// A turn-based tactics battle on a 10x8 grid: a player squad of 5 vs an enemy
// squad of 5. Player phase, then AI phase. Win by defeating every enemy;
// lose if every player unit falls. Deterministic with a seeded RNG.
import { mulberry32 } from './rng.js';

export const COLS = 10;
export const ROWS = 8;

export const T = { PLAIN: 0, FOREST: 1, ROCK: 2, EMBER: 3 };

// Hand-designed map. '.' plain, 'F' forest (cover: -2 damage taken),
// 'R' rock (blocked), 'E' ember (2 burn damage when a unit ends a move there).
const MAP_ROWS = [
  '..F....F..',
  '.R..F..R..',
  '...E..E...',
  'F........F',
  '..E..E....',
  '.R..F..R..',
  '..F....F..',
  '..........',
];

export const CLASSES = {
  vanguard: { key: 'vanguard', name: 'Vanguard', color: '#e2574c', glyph: 'V', move: 3, range: 1, dmg: 7, hp: 26, ability: 'bulwark', abilityName: 'Bulwark', abilityDesc: 'Shield: absorb 6 damage' },
  blade: { key: 'blade', name: 'Blade', color: '#f2a541', glyph: 'B', move: 4, range: 1, dmg: 6, hp: 22, ability: 'dash', abilityName: 'Dash', abilityDesc: '+2 move this turn' },
  ranger: { key: 'ranger', name: 'Ranger', color: '#4caf7d', glyph: 'R', move: 3, range: 4, dmg: 5, hp: 16, ability: 'doubleshot', abilityName: 'Double Shot', abilityDesc: 'Attack twice at once' },
  mage: { key: 'mage', name: 'Sparkweaver', color: '#9b6dd6', glyph: 'S', move: 2, range: 3, dmg: 6, hp: 14, ability: 'emberburst', abilityName: 'Ember Burst', abilityDesc: 'Blast 4 dmg in a 2-tile radius' },
  medic: { key: 'medic', name: 'Medic', color: '#4db6d6', glyph: 'M', move: 3, range: 2, dmg: 3, hp: 16, heal: 6, ability: 'mend', abilityName: 'Mend', abilityDesc: 'Heal all allies within 2 by 8' },
  brute: { key: 'brute', name: 'Ash Brute', color: '#8a5a3b', glyph: 'A', move: 2, range: 1, dmg: 8, hp: 24, ability: 'bulwark', abilityName: 'Bulwark', abilityDesc: 'Shield: absorb 6 damage' },
  stalker: { key: 'stalker', name: 'Gloom Stalker', color: '#5c6b8a', glyph: 'G', move: 4, range: 1, dmg: 6, hp: 18, ability: 'dash', abilityName: 'Dash', abilityDesc: '+2 move this turn' },
  archer: { key: 'archer', name: 'Cinder Archer', color: '#b06a8a', glyph: 'C', move: 3, range: 4, dmg: 5, hp: 14, ability: 'doubleshot', abilityName: 'Double Shot', abilityDesc: 'Attack twice at once' },
  imp: { key: 'imp', name: 'Ember Imp', color: '#c96a2e', glyph: 'I', move: 3, range: 2, dmg: 4, hp: 12, ability: 'emberburst', abilityName: 'Ember Burst', abilityDesc: 'Blast 4 dmg in a 2-tile radius' },
};

function makeUnit(id, side, clsKey, name, x, y) {
  const c = CLASSES[clsKey];
  return {
    id, side, cls: clsKey, name, x, y,
    hp: c.hp, maxHp: c.hp, shield: 0,
    move: c.move, range: c.range, dmg: c.dmg, heal: c.heal || 0,
    moved: false, acted: false, abilityUsed: false, alive: true,
  };
}

export function terrainAt(x, y) {
  const ch = MAP_ROWS[y][x];
  if (ch === 'F') return T.FOREST;
  if (ch === 'R') return T.ROCK;
  if (ch === 'E') return T.EMBER;
  return T.PLAIN;
}

export function inBounds(x, y) {
  return x >= 0 && x < COLS && y >= 0 && y < ROWS;
}

export function createGame(seed) {
  const rng = mulberry32(seed || 1);
  const units = [
    makeUnit('p1', 'player', 'vanguard', 'Bara', 0, 3),
    makeUnit('p2', 'player', 'blade', 'Raka', 0, 4),
    makeUnit('p3', 'player', 'ranger', 'Sela', 1, 2),
    makeUnit('p4', 'player', 'mage', 'Nyala', 1, 5),
    makeUnit('p5', 'player', 'medic', 'Tirta', 0, 6),
    makeUnit('e1', 'enemy', 'brute', 'Ghor', 9, 3),
    makeUnit('e2', 'enemy', 'stalker', 'Vex', 9, 4),
    makeUnit('e3', 'enemy', 'archer', 'Pyr', 8, 2),
    makeUnit('e4', 'enemy', 'imp', 'Zik', 8, 5),
    makeUnit('e5', 'enemy', 'imp', 'Nok', 9, 6),
  ];
  return {
    seed: seed || 1,
    rng,
    units,
    turn: 1,
    phase: 'player', // 'player' | 'ai' | 'over'
    screen: 'title', // 'title' | 'battle' | 'win' | 'lose'
    score: 0,
    kills: 0,
    damageDealt: 0,
    log: ['The ember line holds. Defeat all five foes!'],
    selectedId: null,
    mode: 'move', // 'move' | 'attack' | 'ability'
    abilityTarget: null,
    cursor: { x: 4, y: 3 },
    aiQueue: [],
    aiTimer: 0,
    winner: null,
  };
}

export function unitAt(game, x, y) {
  return game.units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

export function selectedUnit(game) {
  return game.units.find((u) => u.id === game.selectedId && u.alive) || null;
}

export function aliveUnits(game, side) {
  return game.units.filter((u) => u.alive && u.side === side);
}

export function manhattan(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

// All tiles a unit can reach this turn (BFS, cost 1 per step, rocks and
// occupied tiles block). Returns a Map "x,y" -> steps used.
export function reachableTiles(game, unit) {
  const maxMove = unit.move + (unit.dashBonus || 0);
  const start = unit.x + ',' + unit.y;
  const dist = new Map([[start, 0]]);
  const queue = [[unit.x, unit.y]];
  while (queue.length) {
    const [cx, cy] = queue.shift();
    const d = dist.get(cx + ',' + cy);
    if (d >= maxMove) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (!inBounds(nx, ny)) continue;
      if (terrainAt(nx, ny) === T.ROCK) continue;
      if (unitAt(game, nx, ny)) continue;
      const key = nx + ',' + ny;
      if (!dist.has(key)) {
        dist.set(key, d + 1);
        queue.push([nx, ny]);
      }
    }
  }
  dist.delete(start);
  return dist;
}

// Tiles the unit could attack from its current position.
export function attackableTiles(game, unit) {
  const out = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (manhattan(unit.x, unit.y, x, y) <= unit.range) out.push({ x, y });
    }
  }
  return out;
}

export function enemiesInRange(game, unit) {
  const foe = unit.side === 'player' ? 'enemy' : 'player';
  return aliveUnits(game, foe).filter((t) => manhattan(unit.x, unit.y, t.x, t.y) <= unit.range);
}

function log(game, msg) {
  game.log.unshift(msg);
  if (game.log.length > 6) game.log.length = 6;
}

export function damageUnit(game, target, raw, sourceName) {
  let dmg = raw;
  if (terrainAt(target.x, target.y) === T.FOREST) dmg = Math.max(1, dmg - 2);
  let absorbed = 0;
  if (target.shield > 0) {
    absorbed = Math.min(target.shield, dmg);
    target.shield -= absorbed;
    dmg -= absorbed;
  }
  target.hp -= dmg;
  if (sourceName && target.side === 'enemy') {
    game.damageDealt += dmg;
    game.score += dmg;
  }
  if (target.hp <= 0) {
    target.hp = 0;
    target.alive = false;
    if (target.side === 'enemy') {
      game.kills += 1;
      game.score += 50;
      log(game, `${sourceName || 'Someone'} defeated ${target.name}! +50`);
    } else {
      log(game, `${target.name} has fallen!`);
    }
  } else {
    log(game, `${sourceName || 'Someone'} hit ${target.name} for ${dmg}${absorbed ? ` (${absorbed} shield)` : ''}${terrainAt(target.x, target.y) === T.FOREST ? ' [forest cover]' : ''}.`);
  }
  return dmg;
}

export function moveUnit(game, unit, x, y) {
  const reach = reachableTiles(game, unit);
  if (!reach.has(x + ',' + y)) return false;
  unit.x = x;
  unit.y = y;
  unit.moved = true;
  if (terrainAt(x, y) === T.EMBER) {
    log(game, `${unit.name} stands in embers and burns for 2!`);
    damageUnit(game, unit, 2, 'Embers');
  }
  return true;
}

export function attackUnit(game, attacker, target) {
  if (attacker.acted) return false;
  if (manhattan(attacker.x, attacker.y, target.x, target.y) > attacker.range) return false;
  attacker.acted = true;
  const cls = CLASSES[attacker.cls];
  damageUnit(game, target, attacker.dmg, attacker.name);
  if (attacker.ability === 'doubleshot' && target.alive &&
      manhattan(attacker.x, attacker.y, target.x, target.y) <= attacker.range) {
    log(game, `${attacker.name} fires a second shot!`);
    damageUnit(game, target, attacker.dmg, attacker.name);
  }
  return true;
}

export function healUnit(game, healer, target, amount) {
  const before = target.hp;
  target.hp = Math.min(target.maxHp, target.hp + amount);
  const healed = target.hp - before;
  log(game, `${healer.name} healed ${target.name} for ${healed}.`);
  return healed;
}

// Ability use. For 'emberburst' and 'mend', (tx, ty) is the target tile.
export function useAbility(game, unit, tx, ty) {
  if (unit.acted || unit.abilityUsed) return false;
  const cls = CLASSES[unit.cls];
  if (unit.ability === 'bulwark') {
    unit.shield += 6;
    unit.acted = true;
    unit.abilityUsed = true;
    log(game, `${unit.name} raises a Bulwark shield (+6).`);
    return true;
  }
  if (unit.ability === 'dash') {
    unit.dashBonus = 2;
    unit.moved = false;
    unit.acted = true;
    unit.abilityUsed = true;
    log(game, `${unit.name} Dashes: +2 move this turn.`);
    return true;
  }
  if (unit.ability === 'doubleshot') {
    // Double Shot is passive on attack; ability button arms an instant attack.
    const targets = enemiesInRange(game, unit);
    if (!targets.length) return false;
    targets.sort((a, b) => a.hp - b.hp);
    unit.acted = true;
    unit.abilityUsed = true;
    log(game, `${unit.name} unleashes a Double Shot!`);
    damageUnit(game, targets[0], unit.dmg, unit.name);
    if (targets[0].alive) damageUnit(game, targets[0], unit.dmg, unit.name);
    return true;
  }
  if (unit.ability === 'emberburst') {
    if (tx == null || ty == null) return false;
    if (manhattan(unit.x, unit.y, tx, ty) > unit.range + 1) return false;
    unit.acted = true;
    unit.abilityUsed = true;
    const hits = aliveUnits(game, unit.side === 'player' ? 'enemy' : 'player')
      .filter((t) => manhattan(t.x, t.y, tx, ty) <= 2);
    if (!hits.length) {
      log(game, `${unit.name}'s Ember Burst fizzles — no one in the blast.`);
      return true;
    }
    log(game, `${unit.name} casts Ember Burst!`);
    for (const t of hits) damageUnit(game, t, 4, unit.name);
    return true;
  }
  if (unit.ability === 'mend') {
    unit.acted = true;
    unit.abilityUsed = true;
    const allies = aliveUnits(game, unit.side)
      .filter((a) => a.id !== unit.id && manhattan(a.x, a.y, unit.x, unit.y) <= 2);
    if (!allies.length) {
      log(game, `${unit.name} casts Mend, but no ally is near.`);
      return true;
    }
    log(game, `${unit.name} casts Mend!`);
    for (const a of allies) healUnit(game, unit, a, 8);
    return true;
  }
  return false;
}

export function checkEnd(game) {
  if (!aliveUnits(game, 'enemy').length) {
    game.phase = 'over';
    game.screen = 'win';
    game.winner = 'player';
    const bonus = Math.max(0, 300 - game.turn * 15);
    game.score += bonus;
    log(game, `Victory in ${game.turn} turns! Time bonus +${bonus}.`);
    return 'win';
  }
  if (!aliveUnits(game, 'player').length) {
    game.phase = 'over';
    game.screen = 'lose';
    game.winner = 'enemy';
    log(game, 'The squad has fallen...');
    return 'lose';
  }
  return null;
}

export function startPlayerTurn(game) {
  game.phase = 'player';
  for (const u of game.units) {
    u.moved = false;
    u.acted = false;
    u.abilityUsed = false;
    u.dashBonus = 0;
    if (u.alive && u.shield > 0) u.shield = 0;
  }
  game.selectedId = null;
  game.mode = 'move';
  log(game, `— Turn ${game.turn}: your move —`);
}

export function endPlayerTurn(game) {
  game.selectedId = null;
  game.mode = 'move';
  game.phase = 'ai';
  buildAiQueue(game);
}

function buildAiQueue(game) {
  game.aiQueue = [];
  for (const e of aliveUnits(game, 'enemy')) {
    game.aiQueue.push({ type: 'act', unit: e });
  }
  game.aiQueue.push({ type: 'endAi' });
}

// One enemy's whole action: move toward the nearest player, then attack the
// weakest target in range. Used by the live loop (one step at a time) and by
// staging (all steps at once).
export function aiActOne(game, enemy) {
  if (!enemy.alive) return;
  const players = aliveUnits(game, 'player');
  if (!players.length) return;
  // Attack first if already in range (weakest target).
  let targets = enemiesInRange(game, enemy);
  if (!targets.length) {
    // Move: pick the reachable tile closest to the nearest player.
    const reach = reachableTiles(game, enemy);
    let best = null;
    let bestScore = Infinity;
    for (const key of reach.keys()) {
      const [x, y] = key.split(',').map(Number);
      const d = Math.min(...players.map((p) => manhattan(x, y, p.x, p.y)));
      const score = d * 10 + Math.abs(x - enemy.x) + Math.abs(y - enemy.y);
      if (score < bestScore) {
        bestScore = score;
        best = { x, y };
      }
    }
    if (best) {
      enemy.x = best.x;
      enemy.y = best.y;
      enemy.moved = true;
      if (terrainAt(best.x, best.y) === T.EMBER) {
        log(game, `${enemy.name} steps into embers and burns for 2!`);
        damageUnit(game, enemy, 2, 'Embers');
      } else {
        log(game, `${enemy.name} advances.`);
      }
    }
    targets = enemiesInRange(game, enemy);
  }
  if (targets.length) {
    targets.sort((a, b) => a.hp - b.hp || a.maxHp - b.maxHp);
    const t = targets[0];
    enemy.acted = true;
    damageUnit(game, t, enemy.dmg, enemy.name);
    if (enemy.ability === 'doubleshot' && t.alive &&
        manhattan(enemy.x, enemy.y, t.x, t.y) <= enemy.range) {
      damageUnit(game, t, enemy.dmg, enemy.name);
    }
  }
  enemy.moved = true;
  enemy.acted = true;
}

export function runAiTurnSync(game) {
  for (const e of aliveUnits(game, 'enemy')) {
    aiActOne(game, e);
    if (checkEnd(game)) return;
  }
  game.turn += 1;
  startPlayerTurn(game);
}

// --- Autopilot: plays the player side with the real rules, deterministically.
// Used by the ?shot= staging module. -------------------------------
export function autopilotPlayerTurn(game) {
  for (const u of aliveUnits(game, 'player')) {
    if (!u.alive) continue;
    const foes = aliveUnits(game, 'enemy');
    if (!foes.length) break;
    // Medic: heal a hurt ally in range before moving.
    if (u.cls === 'medic') {
      const hurt = aliveUnits(game, 'player').filter((a) => a.hp < a.maxHp && a.id !== u.id);
      if (hurt.length && !u.abilityUsed) {
        const near = hurt.filter((a) => manhattan(a.x, a.y, u.x, u.y) <= 2);
        if (near.length) useAbility(game, u, u.x, u.y);
      }
    }
    // Mage: Ember Burst when 2+ foes cluster in a blast.
    if (u.cls === 'mage' && !u.abilityUsed) {
      let bestTile = null;
      let bestCount = 1;
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          if (manhattan(u.x, u.y, x, y) > u.range + 1) continue;
          const n = foes.filter((f) => manhattan(f.x, f.y, x, y) <= 2).length;
          if (n > bestCount) { bestCount = n; bestTile = { x, y }; }
        }
      }
      if (bestTile) useAbility(game, u, bestTile.x, bestTile.y);
    }
    // Attack if possible (weakest in range).
    let targets = enemiesInRange(game, u);
    if (!targets.length) {
      // Move toward the nearest foe.
      const reach = reachableTiles(game, u);
      let best = null;
      let bestScore = Infinity;
      for (const key of reach.keys()) {
        const [x, y] = key.split(',').map(Number);
        const d = Math.min(...foes.map((f) => manhattan(x, y, f.x, f.y)));
        const score = d * 10 + game.rng() * 0.5;
        if (score < bestScore) { bestScore = score; best = { x, y }; }
      }
      if (best) moveUnit(game, u, best.x, best.y);
      targets = enemiesInRange(game, u);
    }
    if (targets.length && !u.acted) {
      targets.sort((a, b) => a.hp - b.hp);
      attackUnit(game, u, targets[0]);
    }
    // Vanguard/Blade: Bulwark/Dash when adjacent to a foe and hurt.
    if (!u.abilityUsed && u.cls === 'vanguard' && u.hp < u.maxHp) useAbility(game, u);
    if (!u.abilityUsed && u.cls === 'blade' && enemiesInRange(game, u).length === 0) {
      // Dash only helps before moving; skip if already moved.
      if (!u.moved) useAbility(game, u);
    }
    if (checkEnd(game)) return;
  }
}

// Turn order for the side panel: fastest units first, players before enemies.
export function turnOrder(game) {
  return [...game.units]
    .filter((u) => u.alive)
    .sort((a, b) => (b.move - a.move) || (a.side === 'player' ? -1 : 1) || a.id.localeCompare(b.id));
}
