// The mountain: a seeded pass of nine connected regions, one @ adventurer,
// one quest per seed, gear that gates danger, and a pass that changes on the
// way back. Every rule here is a pure function of the seed and the turns
// taken — no clock, no network, no Math.random.
import { ENEMIES, GEAR, MAP, PLAYER, QUESTS, REGIONS, regionRect } from './config.js';
import { createRandom, pick, randInt, shuffle } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_HIT = 1;
export const EVENT_OVER = 2;
export const EVENT_QUEST = 4;

const DIRS = [
  [0, -1],
  [0, 1],
  [-1, 0],
  [1, 0],
];

function idx(x, y) {
  return y * MAP.cols + x;
}

function inBounds(x, y) {
  return x >= 0 && x < MAP.cols && y >= 0 && y < MAP.rows;
}

/** Which region (0-8) a cell belongs to. */
export function regionOf(x, y) {
  const col = Math.min(2, Math.floor(x / 26));
  const row = Math.min(2, Math.floor(y / 13));
  return row * 3 + col;
}

function regionCentre(index) {
  const r = regionRect(index);
  return { x: Math.floor((r.x0 + r.x1) / 2), y: Math.floor((r.y0 + r.y1) / 2) };
}

function randomFloorCell(random, world, regionIndex) {
  const r = regionRect(regionIndex);
  for (let tries = 0; tries < 200; tries += 1) {
    const x = randInt(random, r.x0 + 1, r.x1 - 1);
    const y = randInt(random, r.y0 + 1, r.y1 - 1);
    if (world.tiles[idx(x, y)] === '.' && !world.itemAt(x, y) && !world.enemyAt(x, y)) return { x, y };
  }
  const c = regionCentre(regionIndex);
  return { x: c.x, y: c.y };
}

function carvePasses(random, tiles) {
  // Vertical walls between region columns, with one 2-wide pass each.
  for (const wx of [26, 52]) {
    for (let y = 1; y < MAP.rows - 1; y += 1) tiles[idx(wx, y)] = '#';
    for (const row of [0, 1, 2]) {
      const gapY = row * 13 + randInt(random, 2, 10);
      tiles[idx(wx, gapY)] = '.';
      tiles[idx(wx, gapY + 1)] = '.';
    }
  }
  // Horizontal walls between region rows, with one 2-wide pass each.
  for (const wy of [13, 26]) {
    for (let x = 1; x < MAP.cols - 1; x += 1) tiles[idx(x, wy)] = '#';
    for (const col of [0, 1, 2]) {
      const gapX = col * 26 + randInt(random, 2, 22);
      tiles[idx(gapX, wy)] = '.';
      tiles[idx(gapX + 1, wy)] = '.';
    }
  }
}

function scatter(random, world, regionIndex, glyph, count) {
  const r = regionRect(regionIndex);
  let placed = 0;
  for (let tries = 0; tries < count * 12 && placed < count; tries += 1) {
    const x = randInt(random, r.x0 + 1, r.x1 - 1);
    const y = randInt(random, r.y0 + 1, r.y1 - 1);
    if (world.tiles[idx(x, y)] === '.') {
      world.tiles[idx(x, y)] = glyph;
      placed += 1;
    }
  }
}

function buildTiles(random, world) {
  const tiles = new Array(MAP.cols * MAP.rows).fill('.');
  for (let x = 0; x < MAP.cols; x += 1) {
    tiles[idx(x, 0)] = '#';
    tiles[idx(x, MAP.rows - 1)] = '#';
  }
  for (let y = 0; y < MAP.rows; y += 1) {
    tiles[idx(0, y)] = '#';
    tiles[idx(MAP.cols - 1, y)] = '#';
  }
  world.tiles = tiles;
  carvePasses(random, tiles);
  // Theme each region.
  scatter(random, world, 0, '"', 26); // Trailhead meadow grass
  scatter(random, world, 1, 'T', 22); // Pinewood
  scatter(random, world, 1, '"', 10);
  scatter(random, world, 2, 'o', 6); // Old Shrine boulders
  scatter(random, world, 3, ',', 24); // Scree Slope
  scatter(random, world, 3, 'o', 8);
  scatter(random, world, 4, '~', 18); // Frozen Tarn pools
  scatter(random, world, 4, '*', 10); // snowdrifts
  scatter(random, world, 5, '^', 10); // Goat Crags peaks
  scatter(random, world, 5, 'o', 8);
  scatter(random, world, 6, 'T', 8); // Hermit Hollow
  scatter(random, world, 6, '"', 8);
  scatter(random, world, 7, '^', 8); // Dark Ascent
  scatter(random, world, 7, '*', 10);
  scatter(random, world, 8, '^', 16); // The Peak
  scatter(random, world, 8, '*', 8);
  // The chasm: a crack down the Goat Crags (region 5). Only rope crosses it.
  const crackX = 26 + randInt(random, 8, 17);
  for (let y = 14; y <= 24; y += 1) {
    if (tiles[idx(crackX, y)] === '.') tiles[idx(crackX, y)] = ' ';
  }
  world.chasm = { x: crackX, y0: 14, y1: 24 };
  // The shrine stone and the clue tablet in the Old Shrine (region 2).
  const shrine = regionCentre(2);
  tiles[idx(shrine.x, shrine.y)] = 'S';
  world.tablet = { x: shrine.x + 2, y: shrine.y };
  tiles[idx(world.tablet.x, world.tablet.y)] = '%';
}

function placeQuestTarget(random, world) {
  const quest = world.quest;
  if (quest.kind === 'relic') {
    const r = regionRect(8);
    const x = r.x1 - 3;
    const y = Math.floor((r.y0 + r.y1) / 2);
    world.tiles[idx(x, y)] = '*';
    world.relic = { x, y, taken: false };
  } else if (quest.kind === 'curse') {
    const c = regionCentre(4);
    world.tiles[idx(c.x, c.y)] = 'I';
    world.idol = { x: c.x, y: c.y, hits: 0 };
  } else {
    const c = regionCentre(6);
    world.enemies.push({
      kind: 'bear', x: c.x, y: c.y,
      hp: ENEMIES.bear.hp, stunned: 0, glyph: ENEMIES.bear.glyph,
    });
    world.bear = world.enemies[world.enemies.length - 1];
  }
}

function placeGearAndSupplies(random, world) {
  // Gear hides in regions 1, 3 and 5 (Pinewood, Scree Slope, Goat Crags),
  // shuffled by seed so no two seeds hide the same gear in the same place.
  const hideouts = shuffle(random, [1, 3, 5]);
  const gearKeys = shuffle(random, ['rope', 'lantern', 'cloak']);
  gearKeys.forEach((key, i) => {
    const cell = randomFloorCell(random, world, hideouts[i]);
    world.items.push({ kind: 'gear', gear: key, x: cell.x, y: cell.y, glyph: GEAR[key].glyph });
  });
  for (const region of [0, 2, 4, 7, 8]) {
    const cell = randomFloorCell(random, world, region);
    world.items.push({ kind: 'herb', x: cell.x, y: cell.y, glyph: 'h' });
  }
  for (const region of [1, 5, 6]) {
    const cell = randomFloorCell(random, world, region);
    world.items.push({ kind: 'food', x: cell.x, y: cell.y, glyph: 'f' });
  }
}

function placeEnemies(random, world) {
  const goats = shuffle(random, [1, 3, 5, 6]);
  for (const region of goats) {
    const cell = randomFloorCell(random, world, region);
    world.enemies.push({
      kind: 'goat', x: cell.x, y: cell.y,
      hp: ENEMIES.goat.hp, stunned: 0, glyph: ENEMIES.goat.glyph,
    });
  }
  for (const region of [4, 7, 8]) {
    const cell = randomFloorCell(random, world, region);
    world.enemies.push({
      kind: 'wraith', x: cell.x, y: cell.y,
      hp: ENEMIES.wraith.hp, stunned: 0, glyph: ENEMIES.wraith.glyph,
    });
  }
}

/** A fresh run for `seed`. */
export function createWorld(seed) {
  const random = createRandom(seed);
  const quest = QUESTS[seed % QUESTS.length];
  const world = {
    seed,
    random,
    quest,
    tiles: [],
    chasm: null,
    tablet: null,
    relic: null,
    idol: null,
    bear: null,
    player: {
      x: 3, y: 3, hp: PLAYER.maxHp, maxHp: PLAYER.maxHp,
      herbs: PLAYER.startHerbs, gear: { rope: false, lantern: false, cloak: false },
    },
    enemies: [],
    items: [],
    turns: 0,
    kills: 0,
    clueFound: false,
    questDone: false,
    changed: false,
    over: false,
    won: false,
    cause: '',
    log: [`Seed ${seed}. Quest: ${quest.verb}. Find the tablet in the Old Shrine.`],
    rockfalls: [],
    visited: new Set([0]),
    explored: new Set(),
    best: 0,
  };
  world.itemAt = (x, y) => world.items.find((it) => it.x === x && it.y === y) || null;
  world.enemyAt = (x, y) => world.enemies.find((e) => e.x === x && e.y === y && e.hp > 0) || null;
  buildTiles(random, world);
  placeGearAndSupplies(random, world);
  placeEnemies(random, world);
  placeQuestTarget(random, world);
  // The trailhead: the adventurer starts in region 0, bottom-left of it.
  world.player.x = 3;
  world.player.y = 10;
  world.start = { x: 3, y: 10 };
  markExplored(world);
  return world;
}

/** Remember every cell the adventurer can currently see, so explored ground stays on the map. */
export function markExplored(world) {
  const radius = sightRadius(world);
  const px = world.player.x;
  const py = world.player.y;
  for (let y = Math.max(0, py - radius); y <= Math.min(MAP.rows - 1, py + radius); y += 1) {
    for (let x = Math.max(0, px - radius); x <= Math.min(MAP.cols - 1, px + radius); x += 1) {
      if (Math.abs(x - px) + Math.abs(y - py) <= radius) world.explored.add(`${x},${y}`);
    }
  }
}

/** Reset a world to a fresh run on the same seed. */
export function resetWorld(world) {
  const fresh = createWorld(world.seed);
  for (const key of Object.keys(fresh)) world[key] = fresh[key];
}

function tileAt(world, x, y) {
  if (!inBounds(x, y)) return '#';
  return world.tiles[idx(x, y)];
}

function isWallGlyph(g) {
  return g === '#' || g === '^' || g === 'T' || g === 'o' || g === 'S' || g === 'I';
}

function walkable(world, x, y) {
  const g = tileAt(world, x, y);
  if (isWallGlyph(g)) return false;
  if (g === ' ' && !world.player.gear.rope) return false; // the chasm needs rope
  return true;
}

function lineClear(world, x0, y0, x1, y1) {
  if (x0 === x1) {
    const step = y1 > y0 ? 1 : -1;
    for (let y = y0 + step; y !== y1; y += step) if (isWallGlyph(tileAt(world, x0, y))) return false;
    return true;
  }
  if (y0 === y1) {
    const step = x1 > x0 ? 1 : -1;
    for (let x = x0 + step; x !== x1; x += step) if (isWallGlyph(tileAt(world, x, y0))) return false;
    return true;
  }
  return false;
}

function log(world, message, kind) {
  world.log.push({ text: message, kind: kind || '' });
  if (world.log.length > 60) world.log.splice(0, world.log.length - 60);
}

function damagePlayer(world, amount, cause) {
  world.player.hp -= amount;
  if (world.player.hp <= 0) {
    world.player.hp = 0;
    world.over = true;
    world.won = false;
    world.cause = cause;
    log(world, `You fall. ${cause}`, 'bad');
  }
}

function attack(world, enemy) {
  const damage = PLAYER.baseDamage + (world.turns % 3);
  enemy.hp -= damage;
  log(world, `You strike the ${ENEMIES[enemy.kind].name} for ${damage}.`, '');
  if (enemy.hp <= 0) {
    world.kills += 1;
    log(world, `The ${ENEMIES[enemy.kind].name} falls.`, 'good');
    if (enemy.kind === 'bear' && world.quest.kind === 'beast') completeQuest(world);
  }
}

export function completeQuest(world) {
  if (world.questDone) return;
  world.questDone = true;
  log(world, world.quest.done, 'good');
  log(world, 'Now return to the Trailhead (region 1) to finish the run.', 'good');
  changeThePass(world);
}

/**
 * The return journey: the pass changes behind you. A rockslide seals the
 * pass between the quest's region and its left neighbour and a new crack
 * opens elsewhere; wraiths stir in the regions you crossed; snow closes in.
 */
function changeThePass(world) {
  world.changed = true;
  const target = world.quest.targetRegion;
  const tCol = target % 3;
  const tRow = Math.floor(target / 3);
  if (tCol > 0) {
    // Seal one vertical pass gap beside the target region, on its left wall.
    const wallX = tCol * 26;
    const gapY = tRow * 13 + 6;
    world.tiles[idx(wallX, gapY)] = '#';
    world.tiles[idx(wallX, gapY + 1)] = '#';
    log(world, 'The mountain answers: a rockslide seals the old pass!', 'bad');
  } else {
    // No same-row neighbour on the left: seal a gap in the wall above instead.
    const wallY = tRow * 13;
    const gapX = tCol * 26 + 13;
    world.tiles[idx(gapX, wallY)] = '#';
    world.tiles[idx(gapX + 1, wallY)] = '#';
    log(world, 'The mountain answers: a rockslide seals the old pass!', 'bad');
  }
  // A new crack opens: a fresh pass in the top row's horizontal wall.
  const openX = 8 + (world.seed % 12);
  world.tiles[idx(openX, 13)] = '.';
  world.tiles[idx(openX + 1, 13)] = '.';
  log(world, 'A new crack opens in the upper wall — a way through.', '');
  // Wraiths wake in the regions already visited.
  const visited = [...world.visited].filter((r) => r !== target);
  for (const region of visited.slice(0, 3)) {
    const cell = randomFloorCell(world.random, world, region);
    world.enemies.push({
      kind: 'wraith', x: cell.x, y: cell.y,
      hp: ENEMIES.wraith.hp, stunned: 0, glyph: ENEMIES.wraith.glyph,
    });
  }
  log(world, 'Snow wraiths stir in the regions behind you.', 'bad');
}

function stepRockfalls(world) {
  // Falling rocks resolve first: a warned tile falls now.
  for (const fall of world.rockfalls) {
    if (fall.turn === world.turns) {
      if (world.player.x === fall.x && world.player.y === fall.y) {
        damagePlayer(world, 3, 'A rock from the scree crushed you.');
        log(world, 'A rock falls on you! (-3)', 'bad');
      } else {
        log(world, 'A rock crashes down nearby.', '');
      }
      world.tiles[idx(fall.x, fall.y)] = ',';
    }
  }
  world.rockfalls = world.rockfalls.filter((f) => f.turn > world.turns);
  // New warnings, only on the Scree Slope while the player stands on it.
  if (!world.over && regionOf(world.player.x, world.player.y) === 3 && world.random() < 0.3) {
    const x = Math.max(1, Math.min(MAP.cols - 2, world.player.x + randInt(world.random, -4, 4)));
    const y = Math.max(1, Math.min(MAP.rows - 2, world.player.y + randInt(world.random, -3, 3)));
    if (tileAt(world, x, y) === '.' && !world.enemyAt(x, y)) {
      world.rockfalls.push({ x, y, turn: world.turns + 1 });
      log(world, 'You hear stone crack overhead — something is about to fall!', 'bad');
    }
  }
}

function stepEnemies(world) {
  const p = world.player;
  for (const enemy of world.enemies) {
    if (enemy.hp <= 0 || world.over) continue;
    if (enemy.stunned > 0) {
      enemy.stunned -= 1;
      continue;
    }
    const dx = p.x - enemy.x;
    const dy = p.y - enemy.y;
    const dist = Math.abs(dx) + Math.abs(dy);
    if (enemy.kind === 'goat') {
      // A goat charges in a straight line when it has a clear run at you.
      const linedUp = (dx === 0 || dy === 0) && dist >= 2 && dist <= 4
        && lineClear(world, enemy.x, enemy.y, p.x, p.y);
      if (linedUp) {
        const sx = dx === 0 ? 0 : dx / Math.abs(dx);
        const sy = dy === 0 ? 0 : dy / Math.abs(dy);
        let moved = 0;
        for (let step = 0; step < 2; step += 1) {
          const nx = enemy.x + sx;
          const ny = enemy.y + sy;
          if (!walkable(world, nx, ny) || world.enemyAt(nx, ny)) {
            // The charge hits rock: the goat stumbles.
            enemy.stunned = 1;
            enemy.hp -= 1;
            log(world, 'The goat charges into rock and stumbles!', 'good');
            break;
          }
          if (nx === p.x && ny === p.y) {
            damagePlayer(world, ENEMIES.goat.damage, 'Trampled by a charging goat.');
            log(world, 'The goat charges into you! (-2)', 'bad');
            moved += 1;
            break;
          }
          enemy.x = nx;
          enemy.y = ny;
          moved += 1;
        }
        if (moved > 0 && !world.over) log(world, 'The goat lowers its head and charges!', 'bad');
        continue;
      }
      if (dist === 1) {
        damagePlayer(world, ENEMIES.goat.damage, 'Gored by a mountain goat.');
        log(world, 'The goat gores you. (-2)', 'bad');
        continue;
      }
      moveToward(world, enemy, 1);
    } else if (enemy.kind === 'wraith') {
      // Wraiths shun lantern light: they will not close on a lit adventurer.
      if (p.gear.lantern && dist <= 6) {
        moveAway(world, enemy);
        continue;
      }
      if (dist === 1) {
        damagePlayer(world, ENEMIES.wraith.damage, 'The snow wraith\u2019s cold took you.');
        log(world, 'The wraith\u2019s cold bites. (-3)', 'bad');
        continue;
      }
      moveToward(world, enemy, 1);
    } else if (enemy.kind === 'bear') {
      if (dist === 1) {
        damagePlayer(world, ENEMIES.bear.damage, 'Mauled by the cave bear.');
        log(world, 'The bear mauls you. (-4)', 'bad');
        continue;
      }
      if (dist <= 5) moveToward(world, enemy, 1);
      else {
        const dir = pick(world.random, DIRS);
        const nx = enemy.x + dir[0];
        const ny = enemy.y + dir[1];
        if (walkable(world, nx, ny) && !world.enemyAt(nx, ny) && !(nx === p.x && ny === p.y)) {
          enemy.x = nx;
          enemy.y = ny;
        }
      }
    }
  }
  world.enemies = world.enemies.filter((e) => e.hp > 0);
}

function moveToward(world, enemy, steps) {
  const p = world.player;
  for (let s = 0; s < steps; s += 1) {
    const options = DIRS.map(([dx, dy]) => ({ dx, dy, d: Math.abs(p.x - (enemy.x + dx)) + Math.abs(p.y - (enemy.y + dy)) }))
      .filter((o) => walkable(world, enemy.x + o.dx, enemy.y + o.dy)
        && !world.enemyAt(enemy.x + o.dx, enemy.y + o.dy)
        && !(enemy.x + o.dx === p.x && enemy.y + o.dy === p.y));
    if (options.length === 0) return;
    options.sort((a, b) => a.d - b.d);
    const best = options[0].d;
    const tied = options.filter((o) => o.d === best);
    const chosen = tied[Math.floor(world.random() * tied.length)];
    enemy.x += chosen.dx;
    enemy.y += chosen.dy;
  }
}

function moveAway(world, enemy) {
  const p = world.player;
  const options = DIRS.map(([dx, dy]) => ({ dx, dy, d: Math.abs(p.x - (enemy.x + dx)) + Math.abs(p.y - (enemy.y + dy)) }))
    .filter((o) => walkable(world, enemy.x + o.dx, enemy.y + o.dy)
      && !world.enemyAt(enemy.x + o.dx, enemy.y + o.dy)
      && !(enemy.x + o.dx === p.x && enemy.y + o.dy === p.y));
  if (options.length === 0) return;
  options.sort((a, b) => b.d - a.d);
  const chosen = options[0];
  enemy.x += chosen.dx;
  enemy.y += chosen.dy;
}

function pickUp(world) {
  const p = world.player;
  const item = world.itemAt(p.x, p.y);
  if (!item) return;
  if (item.kind === 'gear') {
    p.gear[item.gear] = true;
    log(world, `You take the ${GEAR[item.gear].name} — ${GEAR[item.gear].note}.`, 'good');
  } else if (item.kind === 'herb') {
    p.herbs += 1;
    log(world, 'You gather a healing herb. (press e to use)', 'good');
  } else if (item.kind === 'food') {
    p.hp = Math.min(p.maxHp, p.hp + 4);
    log(world, 'You eat trail food. (+4 HP)', 'good');
  }
  world.items = world.items.filter((it) => it !== item);
}

function checkClue(world) {
  const p = world.player;
  if (world.clueFound) return;
  const t = world.tablet;
  if (Math.abs(p.x - t.x) + Math.abs(p.y - t.y) <= 1) {
    world.clueFound = true;
    log(world, `Tablet: “${world.quest.clue}”`, 'good');
  }
}

function checkQuestTile(world) {
  const p = world.player;
  if (world.quest.kind === 'relic' && world.relic && !world.relic.taken
    && p.x === world.relic.x && p.y === world.relic.y) {
    world.relic.taken = true;
    completeQuest(world);
  }
  if (world.quest.kind === 'curse' && world.idol
    && p.x === world.idol.x && p.y === world.idol.y) {
    // Bumping the idol is handled in stepWorld; standing on it is impossible.
  }
}

/**
 * One keyboard turn. `dx, dy` move the adventurer (0,0 waits); `useHerb`
 * drinks a herb instead of moving. Returns event flags.
 */
export function stepWorld(world, dx, dy, useHerb) {
  if (world.over) return EVENT_OVER;
  const p = world.player;
  let events = EVENT_NONE;
  if (useHerb) {
    if (p.herbs > 0 && p.hp < p.maxHp) {
      p.herbs -= 1;
      p.hp = Math.min(p.maxHp, p.hp + 6);
      log(world, 'You chew a herb. (+6 HP)', 'good');
    } else if (p.herbs <= 0) {
      log(world, 'No herbs left.', '');
    } else {
      log(world, 'Already at full health.', '');
    }
  } else if (dx !== 0 || dy !== 0) {
    const nx = p.x + dx;
    const ny = p.y + dy;
    const enemy = inBounds(nx, ny) ? world.enemyAt(nx, ny) : null;
    if (enemy) {
      attack(world, enemy);
    } else if (world.quest.kind === 'curse' && world.idol && nx === world.idol.x && ny === world.idol.y) {
      world.idol.hits += 1;
      log(world, `You strike the idol. (${world.idol.hits}/3)`, '');
      if (world.idol.hits >= 3) {
        world.tiles[idx(world.idol.x, world.idol.y)] = '.';
        completeQuest(world);
        events |= EVENT_QUEST;
      }
    } else if (walkable(world, nx, ny)) {
      p.x = nx;
      p.y = ny;
      pickUp(world);
      checkClue(world);
      checkQuestTile(world);
      const region = regionOf(nx, ny);
      if (!world.visited.has(region)) {
        world.visited.add(region);
        log(world, `Region ${region + 1}/9 — ${REGIONS[region].name}.`, '');
      }
    } else if (tileAt(world, nx, ny) === ' ') {
      log(world, 'A chasm yawns ahead. You need rope to cross.', 'bad');
    } else {
      log(world, 'Blocked.', '');
    }
  } else {
    log(world, 'You wait, listening to the mountain.', '');
  }
  world.turns += 1;
  // The frozen tarn bites the uncloaked.
  if (!world.over && tileAt(world, p.x, p.y) === '~' && !p.gear.cloak) {
    damagePlayer(world, 1, 'The frozen tarn\u2019s cold took you.');
    log(world, 'The icy water bites. (-1) A Warm Cloak would help.', 'bad');
  }
  if (!world.over) stepRockfalls(world);
  if (!world.over) stepEnemies(world);
  markExplored(world);
  // Victory: back at the trailhead with the quest done.
  if (!world.over && world.questDone && p.x === world.start.x && p.y === world.start.y) {
    world.over = true;
    world.won = true;
    world.cause = 'You return down the pass, quest complete.';
    log(world, 'You reach the trailhead. The run is complete.', 'good');
  }
  if (world.over) events |= EVENT_OVER;
  return events;
}

/** How far the adventurer can see right now (cells). */
export function sightRadius(world) {
  const region = regionOf(world.player.x, world.player.y);
  let radius = 12;
  if (region === 7 && !world.player.gear.lantern) radius = 4;
  if (world.changed) radius -= 2;
  return Math.max(4, radius);
}
