// Keyboard input: WASD / arrows to drive, Space for the item, Shift to
// drift, plus pause, restart, mute and help toggles.

export function createInput(handlers) {
  const state = { up: false, down: false, left: false, right: false, drift: false };
  const driving = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    ShiftLeft: 'drift', ShiftRight: 'drift',
  };

  window.addEventListener('keydown', (event) => {
    if (driving[event.code]) {
      state[driving[event.code]] = true;
      event.preventDefault();
    }
    if (event.repeat) return;
    if (event.code === 'Space') { handlers.onItem(); event.preventDefault(); }
    if (event.code === 'KeyP' || event.code === 'Escape') handlers.onPause();
    if (event.code === 'KeyR') handlers.onRestart();
    if (event.code === 'KeyM') handlers.onMute();
    if (event.code === 'KeyH') handlers.onHelp();
    handlers.onAnyKey();
  });
  window.addEventListener('keyup', (event) => {
    if (driving[event.code]) state[driving[event.code]] = false;
  });
  window.addEventListener('pointerdown', () => handlers.onAnyKey());
  return state;
}
