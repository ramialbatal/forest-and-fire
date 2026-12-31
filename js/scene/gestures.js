// Fingers, mouse and keyboard on the globe.

/**
 * @param {HTMLCanvasElement} canvas @param {import("./view.js").View} view
 * @param {{onTap: (x: number, y: number) => void, onZoom: () => void, onSpace: () => void}} actions
 * @returns {{readonly held: boolean}} whether a finger or button is down
 */
export function listenToGestures(canvas, view, { onTap, onZoom, onSpace }) {
  /** @type {Map<number, {x: number, y: number}>} */
  const fingers = new Map();
  let travelled = 0; // pixels since the first finger went down; a tap barely moves
  let spread = 0; // distance between two fingers

  const distance = () => {
    const [a, b] = [...fingers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  const zoomTo = (/** @type {number} */ zoom) => {
    view.setZoom(zoom);
    onZoom();
  };

  canvas.addEventListener("pointerdown", (event) => {
    canvas.setPointerCapture(event.pointerId);
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    view.stop();
    if (fingers.size === 1) travelled = 0;
    if (fingers.size === 2) {
      spread = distance();
      travelled = Infinity;
    }
  });

  canvas.addEventListener("pointermove", (event) => {
    const finger = fingers.get(event.pointerId);
    if (!finger) return;
    const [dx, dy] = [event.clientX - finger.x, event.clientY - finger.y];
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (fingers.size === 2) {
      const now = distance();
      if (spread && Math.abs(now - spread) > 0.5) zoomTo(view.zoom * (now / spread));
      spread = now;
    } else if (fingers.size === 1) {
      travelled += Math.abs(dx) + Math.abs(dy);
      view.drag(dx, dy);
    }
  });

  canvas.addEventListener("pointerup", (event) => {
    fingers.delete(event.pointerId);
    if (travelled < 7) {
      view.stop();
      onTap(event.clientX, event.clientY);
    }
  });
  canvas.addEventListener("pointercancel", (event) => fingers.delete(event.pointerId));

  canvas.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      zoomTo(view.zoom * Math.exp(-event.deltaY * 0.0015));
    },
    { passive: false },
  );

  /** @type {Record<string, () => void>} */
  const keys = {
    ArrowLeft: () => { view.lon -= 8 / view.zoom; },
    ArrowRight: () => { view.lon += 8 / view.zoom; },
    ArrowUp: () => { view.lat += 8 / view.zoom; },
    ArrowDown: () => { view.lat -= 8 / view.zoom; },
    "+": () => zoomTo(view.zoom * 1.2),
    "=": () => zoomTo(view.zoom * 1.2),
    "-": () => zoomTo(view.zoom / 1.2),
    " ": onSpace,
  };
  addEventListener("keydown", (event) => {
    // Only when nothing else has the keyboard: no open window, button or slider.
    if (document.activeElement !== document.body || document.querySelector("dialog[open]") || !keys[event.key]) return;
    keys[event.key]();
    event.preventDefault();
  });

  return {
    get held() {
      return fingers.size > 0;
    },
  };
}
