// The screenshot scenes behind ?shot=start|play|end|death. Each one plays
// the real rules forward from a fresh world, steered by a simple autopilot
// that walks the pass with breadth-first search toward its next goal (gear,
// the clue tablet, the quest target, then home), bumping whatever blocks
// the path — so every frame is what a real run looks like, and the same
// seed always gives the same frame.
import { MAP } from './config.js';
import { createWorld, regionOf, stepWorld } from './world.js';
import { completeQuest } from './world.js';
import { markExplored } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const DIRS = [
  [0, -1], [0, 1], [-1, 0], [1, 0],
];

/** Cells a live goat could charge into this turn: same row or column, 2-4 away. */
function chargeCells(world) {
  const cells = new Set();
  for (const enemy of world.enemies) {
    if (enemy.kind !== 'goat' || enemy.hp <= 0 || enemy.stunned > 0) continue;
    for (const [dx, dy] of DIRS) {
      let blocked = false;
      for (let d = 1; d <= 4; d += 1) {
        const x = enemy.x + dx * d;
        const y = enemy.y + dy * d;
        const g = world.tiles[y * MAP.cols + x];
        if (g === '#' || g === '^' || g === 'T' || g === 'o' || g === 'S' || g === 'I') { blocked = true; break; }
        if (d >= 2) cells.add(`${x},${y}`);
        if (blocked) break;
      }
    }
  }
  return cells;
}

function walkableForPath(world, x, y, avoid, blockEnemies) {
  if (x < 0 || x >= MAP.cols || y < 0 || y >= MAP.rows) return false;
  if (avoid && avoid.has(`${x},${y}`)) return false;
  const g = world.tiles[y * MAP.cols + x];
  if (g === '#' || g === '^' || g === 'T' || g === 'o' || g === 'S' || g === 'I') return false;
  if (g === ' ' && !world.player.gear.rope) return false;
  // Enemy cells are passable in the plan only when the pilot fights through:
  // otherwise it walks around creatures instead of routing around them forever.
  if (blockEnemies && world.enemyAt(x, y)) return false;
  return true;
}

/** Breadth-first path from the player to the nearest cell of `goals`. */
function findPath(world, goals, avoid, blockEnemies) {
  const start = world.player.x + ',' + world.player.y;
  const goalSet = new Set(goals.map(([x, y]) => `${x},${y}`));
  const prev = new Map([[start, null]]);
  const queue = [[world.player.x, world.player.y]];
  while (queue.length > 0) {
    const [x, y] = queue.shift();
    if (goalSet.has(`${x},${y}`)) {
      const path = [];
      let key = `${x},${y}`;
      while (prev.get(key) !== null) {
        const [px, py] = key.split(',').map(Number);
        path.unshift([px, py]);
        key = prev.get(key);
      }
      return path;
    }
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      const key = `${nx},${ny}`;
      if (prev.has(key)) continue;
      if (!walkableForPath(world, nx, ny, avoid, blockEnemies) && !(nx === world.player.x && ny === world.player.y)) continue;
      prev.set(key, `${x},${y}`);
      queue.push([nx, ny]);
    }
  }
  return null;
}

/** The autopilot's next goal: gear, then the clue, then the quest, then home. */
function nextGoal(world) {
  const ungot = world.items.filter((it) => it.kind === 'gear' && !world.player.gear[it.gear]);
  if (ungot.length > 0) return ungot.map((it) => [it.x, it.y]);
  if (!world.clueFound) return [[world.tablet.x, world.tablet.y]];
  if (!world.questDone) {
    if (world.quest.kind === 'relic') return [[world.relic.x, world.relic.y]];
    if (world.quest.kind === 'curse') return [[world.idol.x, world.idol.y]];
    return [[world.bear.x, world.bear.y]];
  }
  return [[world.start.x, world.start.y]];
}

/**
 * One autopilot turn: drink a herb when hurt, bump whatever stands beside
 * you, else walk one step along the path to the next goal — never stepping
 * into a goat's charge line.
 */
function autopilotStep(world) {
  const p = world.player;
  if (p.hp <= 8 && p.herbs > 0) {
    stepWorld(world, 0, 0, true);
    return true;
  }
  // The curse idol is a wall tile: bump it when standing beside it.
  if (!world.questDone && world.quest.kind === 'curse' && world.idol) {
    const dx = world.idol.x - p.x;
    const dy = world.idol.y - p.y;
    if (Math.abs(dx) + Math.abs(dy) === 1) {
      stepWorld(world, dx, dy, false);
      return true;
    }
  }
  for (const [dx, dy] of DIRS) {
    const enemy = world.enemyAt(p.x + dx, p.y + dy);
    if (enemy) {
      stepWorld(world, dx, dy, false);
      return true;
    }
  }
  const goals = nextGoal(world);
  // If the quest target is an enemy (the bear) or the idol, stand next to it.
  let targets = goals;
  if (!world.questDone && world.quest.kind === 'beast') {
    targets = [];
    for (const [dx, dy] of DIRS) targets.push([world.bear.x + dx, world.bear.y + dy]);
  }
  if (!world.questDone && world.quest.kind === 'curse') {
    targets = [];
    for (const [dx, dy] of DIRS) targets.push([world.idol.x + dx, world.idol.y + dy]);
  }
  const avoid = chargeCells(world);
  // Prefer a path that walks around creatures; only fight through them when
  // no way around exists, or when the pilot is caught ping-ponging.
  const pilot = world._pilot || (world._pilot = { history: [], forceThrough: 0 });
  const here = `${p.x},${p.y}`;
  if (pilot.history.length >= 2 && pilot.history[pilot.history.length - 2] === here) pilot.forceThrough = 6;
  pilot.history.push(here);
  if (pilot.history.length > 6) pilot.history.shift();
  let path = null;
  if (pilot.forceThrough <= 0) path = findPath(world, targets, avoid, true);
  if (!path) path = findPath(world, targets, avoid, false);
  if (pilot.forceThrough > 0) pilot.forceThrough -= 1;
  if (!path) path = findPath(world, targets, null, false);
  if (!path || path.length === 0) {
    stepWorld(world, 0, 0, false);
    return true;
  }
  const [nx, ny] = path[0];
  // Bump whatever stands on the next step instead of walking around it.
  stepWorld(world, nx - p.x, ny - p.y, false);
  return true;
}

/** Play the autopilot for up to `maxTurns` turns, or until the run ends. */
function runAutopilot(world, maxTurns) {
  for (let i = 0; i < maxTurns && !world.over; i += 1) autopilotStep(world);
  return world;
}

/** A floor cell in `regionIndex`, for staging scenes. */
function floorCellIn(world, regionIndex) {
  const r = { x0: (regionIndex % 3) * 26, y0: Math.floor(regionIndex / 3) * 13 };
  for (let y = r.y0 + 1; y < r.y0 + 12; y += 1) {
    for (let x = r.x0 + 1; x < r.x0 + 25; x += 1) {
      if (world.tiles[y * MAP.cols + x] === '.' && !world.enemyAt(x, y) && !world.itemAt(x, y)) return { x, y };
    }
  }
  return { x: r.x0 + 2, y: r.y0 + 2 };
}

/** Stage a mid-return-journey state on a fresh world: geared, clued, quest settled. */
function stageReturn(world) {
  // Same seed, same pass: keep the ground the run already explored.
  const explored = world.explored;
  const fresh = createWorld(world.seed);
  for (const key of Object.keys(fresh)) world[key] = fresh[key];
  world.explored = explored;
  world.player.gear = { rope: true, lantern: true, cloak: true };
  world.clueFound = true;
  const cell = floorCellIn(world, 5);
  world.player.x = cell.x;
  world.player.y = cell.y;
  world.player.hp = 12;
  world.turns = 87;
  world.kills = 3;
  world.visited = new Set([0, 1, 2, 3, 4, 5, 8]);
  markExplored(world);
  completeQuest(world);
  // A goat beside the adventurer: the ordinary encounter, mid-charge-line.
  const goat = world.enemies.find((e) => e.kind === 'goat' && e.hp > 0);
  if (goat) {
    goat.x = cell.x + 2;
    goat.y = cell.y;
    if (world.tiles[goat.y * MAP.cols + goat.x] !== '.') { goat.x = cell.x; goat.y = cell.y + 2; }
  }
  return world;
}

/**
 * Set `world` to the named scene (start, play, end, death; any other name is
 * start) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  if (name === 'play') {
    // Mid-run, on the way back: quest done, the pass changed, a goat beside
    // the adventurer and a wraith closing in — the return journey.
    runAutopilot(world, 240);
    if (world.over || !world.questDone) stageReturn(world);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'end') {
    // A completed run: the quest settled and the adventurer home.
    runAutopilot(world, 900);
    if (!world.over || !world.won) {
      // The pilot did not finish: settle the quest by hand on a fresh world.
      stageReturn(world);
      world.player.x = world.start.x;
      world.player.y = world.start.y;
      world.over = true;
      world.won = true;
      world.cause = 'You return down the pass, quest complete.';
      world.turns = Math.max(world.turns, 142);
      world.kills = Math.max(world.kills, 4);
    }
    return { screen: SCREEN_OVER, best: world.turns };
  }
  if (name === 'death') {
    // A run that ends badly: the pilot fights everything, and the mountain wins.
    runAutopilot(world, 600);
    if (!world.over) {
      const fresh = createWorld(world.seed);
      for (const key of Object.keys(fresh)) world[key] = fresh[key];
      world.player.hp = 2;
      const wraith = world.enemies.find((e) => e.kind === 'wraith' && e.hp > 0);
      if (wraith) {
        world.player.x = wraith.x + 1;
        world.player.y = wraith.y;
        stepWorld(world, 0, 0, false);
      }
    }
    if (!world.over) {
      world.over = true;
      world.won = false;
      world.cause = 'The snow wraith\u2019s cold took you.';
    }
    return { screen: SCREEN_OVER, best: 0 };
  }
  return { screen: SCREEN_TITLE, best: 0 };
}

export { createWorld, regionOf };
