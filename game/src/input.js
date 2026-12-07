// input.js — keyboard + mouse state for the human player (Merpati FC).
// Keys are read as a held set; pass / shoot / pause are edge events the
// game loop consumes once, so holding a key never fires twice.

const GAME_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Space', 'KeyX', 'KeyC', 'ShiftLeft', 'ShiftRight',
  'KeyP', 'Enter', 'KeyR', 'KeyM',
]);

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set(); // edge events, consumed by the loop
  const mouse = { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 };

  function toCanvas(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * canvas.width,
      y: ((clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (GAME_KEYS.has(event.code)) event.preventDefault();
    if (!event.repeat) pressed.add(event.code);
    held.add(event.code);
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('mousemove', (event) => {
    const p = toCanvas(event.clientX, event.clientY);
    mouse.x = p.x;
    mouse.y = p.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    const p = toCanvas(event.clientX, event.clientY);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.clicked = true;
    mouse.clickX = p.x;
    mouse.clickY = p.y;
  });

  return {
    held,
    pressed,
    mouse,
    // Movement axis from WASD or the arrow keys, normalised to length 1.
    moveAxis() {
      let x = 0;
      let y = 0;
      if (held.has('KeyA') || held.has('ArrowLeft')) x -= 1;
      if (held.has('KeyD') || held.has('ArrowRight')) x += 1;
      if (held.has('KeyW') || held.has('ArrowUp')) y -= 1;
      if (held.has('KeyS') || held.has('ArrowDown')) y += 1;
      if (x !== 0 && y !== 0) {
        const inv = 1 / Math.hypot(x, y);
        x *= inv;
        y *= inv;
      }
      return { x, y };
    },
    hasMoveInput() {
      return this.moveAxis().x !== 0 || this.moveAxis().y !== 0;
    },
    sprinting() {
      return held.has('ShiftLeft') || held.has('ShiftRight');
    },
    // Edge events: true once, then cleared by the caller.
    consume(code) {
      if (pressed.has(code)) {
        pressed.delete(code);
        return true;
      }
      return false;
    },
    consumePass() {
      return this.consume('Space') || this.consume('KeyX');
    },
    consumeShoot() {
      return this.consume('KeyC');
    },
    consumeMouseClick() {
      if (mouse.clicked) {
        mouse.clicked = false;
        return { x: mouse.clickX, y: mouse.clickY };
      }
      return null;
    },
    clearEdges() {
      pressed.clear();
      mouse.clicked = false;
    },
  };
}
