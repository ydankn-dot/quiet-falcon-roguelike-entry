// Boot and the one loop: the game is turn-based, so the loop only redraws
// and takes one queued move per frame — the world advances one turn per
// keypress, never on a timer. Screens: title, play, paused, help, game over.
//
// ?seed=N fixes the pass (default seed 7). ?shot=start|play|end|death (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { BEST_KEY } from './config.js';
import { createWorld, EVENT_OVER, resetWorld, stepWorld } from './world.js';
import {
  ACTION_CONFIRM, ACTION_HELP, ACTION_PAUSE, ACTION_RESTART, createInput,
} from './input.js';
import {
  createRenderer, SCREEN_HELP, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE,
} from './render.js';
import { stageShot } from './shots.js';

const DEFAULT_SEED = 7;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : DEFAULT_SEED;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();

  // Screen readers (and anyone watching the page's text) hear the screen
  // changes and each turn's outcome.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    resetWorld(world);
    screen = SCREEN_PLAY;
    announce(`Playing. Seed ${world.seed}. Quest: ${world.quest.verb}.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.won && world.turns > best) {
      best = world.turns;
      saveBest(best);
    }
    announce(world.won ? `Victory in ${world.turns} turns.` : `You died. ${world.cause}`);
  }

  function frame() {
    requestAnimationFrame(frame);
    const actions = input.takeActions();
    if (actions & ACTION_RESTART && (screen === SCREEN_OVER || screen === SCREEN_PLAY)) {
      startGame();
      return;
    }
    if (actions & ACTION_HELP) {
      if (screen === SCREEN_PLAY) screen = SCREEN_HELP;
      else if (screen === SCREEN_HELP) screen = SCREEN_PLAY;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) screen = SCREEN_PAUSED;
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
      return;
    }
    if (screen === SCREEN_PLAY) {
      const move = input.takeMove();
      const herb = input.takeHerb();
      if (herb || move) {
        const events = stepWorld(world, move ? move[0] : 0, move ? move[1] : 0, herb);
        const last = world.log[world.log.length - 1];
        if (last) announce(last.text);
        if (events & EVENT_OVER) endGame();
      }
    }
    renderer.draw(world, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting turns pass unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('When the Mountain Calls. Press Enter to begin.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
