// Keyboard and mouse input controller mapped to logical 1280x720 arena coordinates.

import { VIEW } from './config.js';

export function createInput(canvas, handlers = {}) {
  const keys = new Set();
  const justPressed = new Set();

  let mouseX = VIEW.width * 0.5;
  let mouseY = VIEW.height * 0.5;
  let mouseActive = false;
  let mouseLeftDown = false;
  let mouseRightDown = false;
  let mouseLeftJustPressed = false;
  let mouseRightJustPressed = false;

  function toLogicalCoords(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return { x: VIEW.width * 0.5, y: VIEW.height * 0.5 };
    return {
      x: ((clientX - rect.left) / rect.width) * VIEW.width,
      y: ((clientY - rect.top) / rect.height) * VIEW.height,
    };
  }

  function onKeyDown(e) {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) {
      e.preventDefault();
    }
    if (!keys.has(e.code)) {
      justPressed.add(e.code);
      if (e.code === 'KeyM' && handlers.onToggleMute) handlers.onToggleMute();
      if ((e.code === 'KeyP' || e.code === 'Escape') && handlers.onTogglePause) handlers.onTogglePause();
      if ((e.code === 'Enter' || e.code === 'KeyR') && handlers.onConfirmOrRestart) handlers.onConfirmOrRestart(e.code);
    }
    keys.add(e.code);
    mouseActive = false;
    if (handlers.onUserGesture) handlers.onUserGesture();
  }

  function onKeyUp(e) {
    keys.delete(e.code);
  }

  function onPointerMove(e) {
    const pt = toLogicalCoords(e.clientX, e.clientY);
    mouseX = pt.x;
    mouseY = pt.y;
    mouseActive = true;
  }

  function onPointerDown(e) {
    const pt = toLogicalCoords(e.clientX, e.clientY);
    mouseX = pt.x;
    mouseY = pt.y;
    mouseActive = true;
    if (handlers.onUserGesture) handlers.onUserGesture();

    if (handlers.onCanvasClick && handlers.onCanvasClick(pt.x, pt.y, e.button)) {
      return;
    }
    if (e.button === 0) {
      mouseLeftDown = true;
      mouseLeftJustPressed = true;
    } else if (e.button === 2) {
      mouseRightDown = true;
      mouseRightJustPressed = true;
    }
  }

  function onPointerUp(e) {
    if (e.button === 0) mouseLeftDown = false;
    if (e.button === 2) mouseRightDown = false;
  }

  function onContextMenu(e) {
    e.preventDefault();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('contextmenu', onContextMenu);

  function readFrameInput() {
    let moveX = 0;
    let moveY = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) moveX -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) moveX += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) moveY -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) moveY += 1;

    const snapshot = {
      moveX,
      moveY,
      sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
      passJustPressed: justPressed.has('KeyJ') || justPressed.has('KeyZ') || mouseLeftJustPressed,
      lobJustPressed: justPressed.has('KeyK') || justPressed.has('KeyX'),
      shootHeld: keys.has('Space') || mouseRightDown,
      shootJustPressed: justPressed.has('Space') || mouseRightJustPressed,
      switchJustPressed: justPressed.has('KeyQ') || justPressed.has('Tab'),
      press: keys.has('KeyE'),
      mouseX,
      mouseY,
      mouseActive,
      mouseSteering: mouseLeftDown,
    };

    justPressed.clear();
    mouseLeftJustPressed = false;
    mouseRightJustPressed = false;
    return snapshot;
  }

  return {
    readFrameInput,
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('contextmenu', onContextMenu);
    },
  };
}
