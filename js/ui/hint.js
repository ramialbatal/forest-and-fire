// One small bubble that says what you can do next. Each tip disappears once the visitor has done it.

import { byId } from "./dom.js";

const PINCH = matchMedia("(pointer: coarse)").matches ? "Pinch" : "Scroll";

export class Hint {
  #zoomed = false;
  #tapped = false;
  #bubble = byId("hint");

  zoomed() {
    this.#zoomed = true;
  }

  tapped() {
    this.#tapped = true;
  }

  /** @param {{busy: boolean, tryBars: boolean}} now busy: something else needs the space. tryBars: suggest tapping a bar. */
  update({ busy, tryBars }) {
    const tips = tryBars
      ? ["Tap a bar to see the full year"]
      : [!this.#zoomed && `${PINCH} or press + to zoom in`, !this.#tapped && "Tap any light to see its story"];
    this.#bubble.textContent = tips.filter(Boolean).join("\n");
    this.#bubble.hidden = busy || !this.#bubble.textContent;
  }
}
