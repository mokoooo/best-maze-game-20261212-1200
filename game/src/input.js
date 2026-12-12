// Keyboard and mouse state: held keys for steering, one-shot presses for menus,
// and pointer position plus click events for click-to-walk route setting.
export function createInput(canvas, viewW, viewH) {
  const held = new Set();
  const pressed = new Set();
  const pointer = { x: viewW / 2, y: viewH / 2, down: false, clicked: null };

  const toView = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * viewW,
      y: ((event.clientY - rect.top) / rect.height) * viewH,
    };
  };

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
    if (!event.repeat) pressed.add(key);
    held.add(key);
  });
  window.addEventListener('keyup', (event) => held.delete(event.key.toLowerCase()));
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('pointermove', (event) => {
    const point = toView(event);
    pointer.x = point.x;
    pointer.y = point.y;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const point = toView(event);
    pointer.x = point.x;
    pointer.y = point.y;
    pointer.down = true;
    pointer.clicked = { x: point.x, y: point.y, button: event.button };
  });
  window.addEventListener('pointerup', () => { pointer.down = false; });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    pointer,
    axis() {
      let x = 0;
      let y = 0;
      if (held.has('a') || held.has('arrowleft')) x -= 1;
      if (held.has('d') || held.has('arrowright')) x += 1;
      if (held.has('w') || held.has('arrowup')) y -= 1;
      if (held.has('s') || held.has('arrowdown')) y += 1;
      const length = Math.hypot(x, y);
      return length > 0 ? { x: x / length, y: y / length } : { x: 0, y: 0 };
    },
    sprinting() {
      return held.has('shift');
    },
    consumePress(key) {
      if (!pressed.has(key)) return false;
      pressed.delete(key);
      return true;
    },
    consumeClick() {
      const click = pointer.clicked;
      pointer.clicked = null;
      return click;
    },
    endFrame() {
      pressed.clear();
    },
  };
}
