// Keyboard input for a turn-based game: each press is one turn, so presses
// are queued as one-shot actions and taken once by the loop — a press
// between two frames is never lost and never counted twice.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_HELP = 8;

const MOVES = {
  ArrowUp: [0, -1], KeyW: [0, -1], KeyK: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1], KeyJ: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0], KeyH: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0], KeyL: [1, 0],
};
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESTART = new Set(['KeyR']);
const HELP = new Set(['Slash']);
const HERB = new Set(['KeyE']); // e = eat a herb (h is vi-left, so it stays a move)
const WAIT = new Set(['Period', 'Numpad5']);

export function createInput() {
  let queuedMove = null;
  let queuedHerb = false;
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (HERB.has(event.code)) {
      queuedHerb = true;
      event.preventDefault();
      return;
    }
    if (MOVES[event.code]) {
      queuedMove = MOVES[event.code];
    } else if (CONFIRM.has(event.code)) {
      actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      actions |= ACTION_PAUSE;
    } else if (RESTART.has(event.code)) {
      actions |= ACTION_RESTART;
    } else if (HELP.has(event.code)) {
      actions |= ACTION_HELP;
    } else if (WAIT.has(event.code)) {
      queuedMove = [0, 0];
    } else return;
    event.preventDefault();
  });

  return {
    /** The next queued move [dx, dy], or null when none is waiting. */
    takeMove() {
      const move = queuedMove;
      queuedMove = null;
      return move;
    },
    /** True once when the player pressed h to use a herb. */
    takeHerb() {
      const used = queuedHerb;
      queuedHerb = false;
      return used;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
