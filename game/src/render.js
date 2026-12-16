// Drawing only: the world's state and the current screen in, pixels out.
// The 1280x720 playfield is scaled to fit the window and centred, the
// margin filled with the backdrop colour. Every glyph is drawn as text in a
// monospace font, so the game is ASCII on screen as well as in its source.
import { FIELD, LOG, MAP, PALETTE, PANEL, QUESTS, REGIONS } from './config.js';
import { regionOf, sightRadius } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_HELP = 'help';

const GLYPH_COLORS = {
  '#': PALETTE.wall,
  '.': PALETTE.floor,
  '"': PALETTE.grass,
  ',': PALETTE.floor,
  T: PALETTE.pine,
  '^': PALETTE.peak,
  '~': PALETTE.water,
  '*': PALETTE.title,
  o: PALETTE.wall,
  ' ': PALETTE.chasm,
  '=': PALETTE.bridge,
  S: PALETTE.shrine,
  '%': PALETTE.tablet,
  I: PALETTE.idol,
  h: PALETTE.herb,
  f: PALETTE.food,
  R: PALETTE.title,
  L: PALETTE.title,
  C: PALETTE.title,
};

const MOUNTAIN = [
  '        /\\        ',
  '       /  \\       ',
  '      / /\\ \\      ',
  '     / /  \\ \\     ',
  '    / / /\\ \\ \\    ',
  '   /_/ /  \\ \\_\\   ',
  '  / /  \\__/  \\ \\  ',
  ' /_/            \\_\\',
];

function hpColor(hp, maxHp) {
  return hp <= maxHp / 4 ? PALETTE.hpLow : PALETTE.hpGood;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }
  window.addEventListener('resize', resize);
  resize();

  function font(size, bold) {
    const key = `${size}:${bold ? 1 : 0}`;
    if (!fonts.has(key)) fonts.set(key, `${bold ? 'bold ' : ''}${size}px ${'"DejaVu Sans Mono", "Courier New", monospace'}`);
    return fonts.get(key);
  }

  function text(value, x, y, size, color, align, bold) {
    context.font = font(size, bold);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function panelBox(x, y, w, h) {
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, w, h);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  function wrap(value, maxChars) {
    const words = value.split(' ');
    const lines = [];
    let line = '';
    for (const word of words) {
      if ((line + ' ' + word).trim().length > maxChars && line !== '') {
        lines.push(line);
        line = word;
      } else line = line === '' ? word : `${line} ${word}`;
    }
    if (line !== '') lines.push(line);
    return lines;
  }

  function drawMap(world) {
    const radius = sightRadius(world);
    const px = world.player.x;
    const py = world.player.y;
    for (let y = 0; y < MAP.rows; y += 1) {
      for (let x = 0; x < MAP.cols; x += 1) {
        const dist = Math.abs(x - px) + Math.abs(y - py);
        const seen = dist <= radius;
        const explored = world.explored.has(`${x},${y}`);
        const glyph = world.tiles[y * MAP.cols + x];
        const cx = MAP.x + x * MAP.cell;
        const cy = MAP.y + y * MAP.cell;
        context.fillStyle = seen ? '#141a24' : '#0a0d12';
        context.fillRect(cx, cy, MAP.cell, MAP.cell);
        if (!seen && !explored) continue;
        // Explored ground stays on the map, dimmed; what is in sight is bright.
        const color = seen ? (GLYPH_COLORS[glyph] || PALETTE.text) : '#2e3542';
        text(glyph, cx + MAP.cell / 2, cy + MAP.cell - 2, 13, color, 'center', seen && glyph === '@');
      }
    }
    // Rockfall warnings.
    for (const fall of world.rockfalls) {
      const cx = MAP.x + fall.x * MAP.cell;
      const cy = MAP.y + fall.y * MAP.cell;
      text('!', cx + MAP.cell / 2, cy + MAP.cell - 2, 13, PALETTE.warning, 'center', true);
    }
    // Items.
    for (const item of world.items) {
      const dist = Math.abs(item.x - px) + Math.abs(item.y - py);
      if (dist > radius) continue;
      const cx = MAP.x + item.x * MAP.cell;
      const cy = MAP.y + item.y * MAP.cell;
      text(item.glyph, cx + MAP.cell / 2, cy + MAP.cell - 2, 13, GLYPH_COLORS[item.glyph], 'center', true);
    }
    // Quest target markers.
    if (world.relic && !world.relic.taken) {
      const dist = Math.abs(world.relic.x - px) + Math.abs(world.relic.y - py);
      if (dist <= radius) {
        text('*', MAP.x + world.relic.x * MAP.cell + MAP.cell / 2, MAP.y + world.relic.y * MAP.cell + MAP.cell - 2, 13, PALETTE.relic, 'center', true);
      }
    }
    // Enemies.
    for (const enemy of world.enemies) {
      if (enemy.hp <= 0) continue;
      const dist = Math.abs(enemy.x - px) + Math.abs(enemy.y - py);
      if (dist > radius) continue;
      const color = enemy.kind === 'goat' ? PALETTE.goat : enemy.kind === 'wraith' ? PALETTE.wraith : PALETTE.bear;
      const cx = MAP.x + enemy.x * MAP.cell;
      const cy = MAP.y + enemy.y * MAP.cell;
      text(enemy.glyph, cx + MAP.cell / 2, cy + MAP.cell - 2, 13, color, 'center', true);
    }
    // The adventurer.
    const cx = MAP.x + px * MAP.cell;
    const cy = MAP.y + py * MAP.cell;
    text('@', cx + MAP.cell / 2, cy + MAP.cell - 2, 13, PALETTE.player, 'center', true);
  }

  function drawSidePanel(world) {
    const x = PANEL.x;
    const w = PANEL.width;
    panelBox(x, MAP.y, w, MAP.rows * MAP.cell);
    let y = MAP.y + 22;
    text('WHEN THE MOUNTAIN CALLS', x + 12, y, 12, PALETTE.title, 'left', true);
    y += 26;
    text(`Seed ${world.seed}`, x + 12, y, 13, PALETTE.text, 'left');
    const region = regionOf(world.player.x, world.player.y);
    text(`Region ${region + 1}/9 — ${REGIONS[region].name}`, x + 12, y + 20, 13, PALETTE.text, 'left');
    y += 48;
    text('QUEST', x + 12, y, 11, PALETTE.muted, 'left', true);
    for (const line of wrap(world.quest.verb, 26)) {
      y += 18;
      text(line, x + 12, y, 13, PALETTE.text, 'left');
    }
    y += 8;
    text(world.questDone ? 'DONE — return to the Trailhead' : `Target: ${world.quest.targetName}`, x + 12, y + 14, 12, world.questDone ? PALETTE.logGood : PALETTE.muted, 'left');
    y += 40;
    text('CLUE', x + 12, y, 11, PALETTE.muted, 'left', true);
    const clueLines = world.clueFound ? wrap(`“${world.quest.clue}”`, 26) : ['Find the tablet in the', 'Old Shrine (region 3).'];
    for (const line of clueLines) {
      y += 18;
      text(line, x + 12, y, 12, world.clueFound ? PALETTE.tablet : PALETTE.dim, 'left');
    }
    y += 34;
    text('GEAR', x + 12, y, 11, PALETTE.muted, 'left', true);
    for (const key of ['rope', 'lantern', 'cloak']) {
      y += 18;
      const has = world.player.gear[key];
      text(`${has ? '✓' : '·'} ${key === 'rope' ? 'Rope' : key === 'lantern' ? 'Lantern' : 'Warm Cloak'}`, x + 12, y, 13, has ? PALETTE.text : PALETTE.dim, 'left');
    }
    y += 30;
    text('HEALTH', x + 12, y, 11, PALETTE.muted, 'left', true);
    y += 20;
    context.fillStyle = '#222a38';
    context.fillRect(x + 12, y - 12, w - 24, 12);
    context.fillStyle = hpColor(world.player.hp, world.player.maxHp);
    context.fillRect(x + 12, y - 12, Math.max(0, (w - 24) * world.player.hp / world.player.maxHp), 12);
    text(`${world.player.hp}/${world.player.maxHp}`, x + w - 12, y, 12, PALETTE.text, 'right');
    y += 30;
    text(`Herbs ${world.player.herbs}   Turns ${world.turns}   Kills ${world.kills}`, x + 12, y, 12, PALETTE.text, 'left');
    y += 24;
    text(world.changed ? 'The pass has changed behind you.' : 'The pass lies ahead.', x + 12, y, 12, world.changed ? PALETTE.logBad : PALETTE.muted, 'left');
  }

  function drawLog(world) {
    panelBox(LOG.x, LOG.y, FIELD.width - LOG.x - 8, 108);
    text('LOG', LOG.x + 12, LOG.y + 20, 11, PALETTE.muted, 'left', true);
    const lines = world.log.slice(-LOG.lines);
    lines.forEach((entry, i) => {
      const color = entry.kind === 'bad' ? PALETTE.logBad : entry.kind === 'good' ? PALETTE.logGood : PALETTE.text;
      text(entry.text, LOG.x + 12, LOG.y + 42 + i * 20, 13, color, 'left');
    });
    text('Arrows / WASD move · . wait · e herb · ? help · R restart', LOG.x + 12, LOG.y + 100, 12, PALETTE.muted, 'left');
  }

  function drawTitle(world) {
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    let y = 120;
    for (const line of MOUNTAIN) {
      text(line, FIELD.width / 2, y, 18, PALETTE.peak, 'center', true);
      y += 22;
    }
    y += 30;
    text('WHEN THE MOUNTAIN CALLS', FIELD.width / 2, y, 34, PALETTE.title, 'center', true);
    y += 40;
    text('An ASCII roguelike in nine regions', FIELD.width / 2, y, 16, PALETTE.text, 'center');
    y += 34;
    text(`Seed ${world.seed}  ·  Quest: ${world.quest.verb} — ${world.quest.targetName}`, FIELD.width / 2, y, 15, PALETTE.muted, 'center');
    y += 30;
    text('Cross the pass, find your gear, settle the quest, and come home.', FIELD.width / 2, y, 15, PALETTE.text, 'center');
    y += 30;
    text('One @ adventurer. Keyboard turns. Death ends the run.', FIELD.width / 2, y, 15, PALETTE.text, 'center');
    y += 52;
    text('Press Enter to begin', FIELD.width / 2, y, 18, PALETTE.player, 'center', true);
    y += 30;
    text('Arrows / WASD move · . wait · e herb · ? help', FIELD.width / 2, y, 13, PALETTE.muted, 'center');
    y += 46;
    text('Art: original ASCII, drawn in code. No external assets.', FIELD.width / 2, y, 12, PALETTE.dim, 'center');
  }

  function drawHelp(world) {
    drawPlay(world);
    context.fillStyle = 'rgba(5, 7, 10, 0.88)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    panelBox(340, 110, 600, 470);
    let y = 150;
    text('HOW TO PLAY', 640, y, 20, PALETTE.title, 'center', true);
    y += 40;
    const lines = [
      'Move with arrows, WASD or vi keys (hjkl). Each key is one turn.',
      'Bump into a creature to attack it. Press . to wait a turn.',
      '',
      'Goats charge in a straight line — step aside and they hit rock.',
      'Wraiths shun lantern light. Bears maul anything close.',
      'On the Scree Slope, listen for cracking stone: a ! means move.',
      '',
      'Gear gates danger: Rope crosses the chasm, the Lantern lights',
      'the Dark Ascent, the Warm Cloak shields you in the Frozen Tarn.',
      '',
      'Find the tablet in the Old Shrine for the true clue, settle the',
      'quest, then walk back to the Trailhead. The pass changes',
      'behind you: a rockslide seals the old way and wraiths wake.',
      '',
      'Press e to chew a healing herb. Death ends the run.',
    ];
    for (const line of lines) {
      text(line, 640, y, 14, PALETTE.text, 'center');
      y += 24;
    }
    y += 20;
    text('Press ? or Esc to return', 640, y, 14, PALETTE.muted, 'center');
  }

  function drawOver(world, best) {
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    const won = world.won;
    let y = 170;
    text(won ? 'YOU RETURN DOWN THE PASS' : 'THE MOUNTAIN CLAIMS YOU', FIELD.width / 2, y, 30, won ? PALETTE.logGood : PALETTE.logBad, 'center', true);
    y += 44;
    text(world.cause, FIELD.width / 2, y, 16, PALETTE.text, 'center');
    y += 40;
    const questLine = world.questDone
      ? `Quest complete: ${world.quest.verb} — ${world.quest.targetName}.`
      : `Quest unfinished: ${world.quest.verb} — ${world.quest.targetName}.`;
    text(questLine, FIELD.width / 2, y, 15, PALETTE.text, 'center');
    y += 30;
    text(`Turns ${world.turns}   Regions visited ${world.visited.size}/9   Kills ${world.kills}   Seed ${world.seed}`, FIELD.width / 2, y, 15, PALETTE.muted, 'center');
    y += 30;
    if (best > 0) text(`Best run this browser: ${best} turns survived`, FIELD.width / 2, y, 14, PALETTE.muted, 'center');
    y += 60;
    text('Press R to climb again', FIELD.width / 2, y, 18, PALETTE.player, 'center', true);
    y += 30;
    text('Art: original ASCII, drawn in code. No external assets.', FIELD.width / 2, y, 12, PALETTE.dim, 'center');
  }

  function drawPaused(world) {
    drawPlay(world);
    context.fillStyle = 'rgba(5, 7, 10, 0.75)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text('PAUSED', FIELD.width / 2, 350, 30, PALETTE.text, 'center', true);
    text('Press P or Esc to continue', FIELD.width / 2, 390, 15, PALETTE.muted, 'center');
  }

  function drawPlay(world) {
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text('WHEN THE MOUNTAIN CALLS — an ASCII roguelike', 8, 28, 16, PALETTE.title, 'left', true);
    text(`Seed ${world.seed}`, 1272, 28, 13, PALETTE.muted, 'right');
    drawMap(world);
    drawSidePanel(world);
    drawLog(world);
    context.fillStyle = PALETTE.dim;
    text('Art: original ASCII, drawn in code. No external assets.', 8, 712, 11, PALETTE.dim, 'left');
  }

  return {
    draw(world, screen, best) {
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.fillStyle = PALETTE.backdrop;
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
      if (screen === SCREEN_TITLE) drawTitle(world);
      else if (screen === SCREEN_OVER) drawOver(world, best);
      else if (screen === SCREEN_PAUSED) drawPaused(world);
      else if (screen === SCREEN_HELP) drawHelp(world);
      else drawPlay(world);
    },
  };
}
