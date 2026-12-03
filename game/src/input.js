// Keyboard input: arrows or WASD to drive, Space as the handbrake, Enter to start and to
// restart, P to pause. The module keeps a plain state object the game loop reads each frame;
// it never touches the game itself.

/** The keys the game understands, all false until pressed. */
export function createInput() {
  return { up: false, down: false, left: false, right: false, drift: false, confirm: false, pause: false };
}

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'drift',
  Enter: 'confirm',
  KeyP: 'pause',
};

/** Wire a state object to the window's key events. Returns the same object for chaining. */
export function attachInput(input) {
  window.addEventListener('keydown', (event) => {
    const key = KEYMAP[event.code];
    if (key === undefined) return;
    input[key] = true;
    if (key !== 'confirm') event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    const key = KEYMAP[event.code];
    if (key === undefined) return;
    input[key] = false;
  });
  window.addEventListener('blur', () => {
    for (const key of Object.keys(input)) input[key] = false;
  });
  return input;
}

/** Turn the key state into a car control: {throttle, steer, drift}. */
export function controlFromInput(input) {
  return {
    throttle: (input.up ? 1 : 0) + (input.down ? -1 : 0),
    steer: (input.right ? 1 : 0) + (input.left ? -1 : 0),
    drift: input.drift,
  };
}
