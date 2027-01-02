// The guided story: seven steps told on the globe. The words are in index.html, in <template id="story-...">.
// Here is only what each step does with the globe, and the small quiz.

import { LAST_DAY, dateOf } from "../model/calendar.js";
import { prefersCalm } from "../scene/view.js";
import { byId, copyOf, make } from "./dom.js";

const SEEN = "forest-and-fire-story";
const REPLANT_SHARE = 1.5; // percent of yearly emissions that every replant idea together would absorb

/** Whether this visitor has already been through the story. */
export function storySeen() {
  try {
    return localStorage.getItem(SEEN) !== null;
  } catch {
    return false; // storage is switched off
  }
}

/**
 * @typedef {object} Stage what the story may do with the page
 * @property {(map: "fires" | "replant", lightsOn: boolean) => void} show
 * @property {(to: import("../scene/view.js").Place, seconds?: number) => void} flyTo
 * @property {import("./timeline.js").Timeline} timeline
 * @property {() => void} onStart
 * @property {(map: "fires" | "replant") => void} onEnd
 * @property {() => void} onLayout the height of the text changed
 */

export class Story {
  active = false;
  #step = 0;
  #guess = 30;
  #answered = false;
  #stage;
  #box = byId("story");
  #text = byId("story-text");
  #year = byId("story-year");
  #back = byId("story-back", HTMLButtonElement);
  #next = byId("story-next", HTMLButtonElement);
  #other = byId("story-other", HTMLButtonElement);
  #progress = byId("story-progress");

  /** @type {{template: () => string, next?: () => string, showsYear?: boolean, enter: () => void}[]} */
  #steps = [
    {
      template: () => "story-hello",
      next: () => "Start",
      enter: () => this.#scene("fires", false, { lon: -59, lat: -5, zoom: 1 }),
    },
    {
      template: () => "story-balance",
      enter: () => this.#scene("fires", false, { lon: 20, lat: 2, zoom: 1 }),
    },
    {
      template: () => "story-fire",
      showsYear: true,
      enter: () => {
        this.#scene("fires", true, { lon: -59, lat: -8, zoom: 1 });
        const { timeline } = this.#stage;
        const end = LAST_DAY - 15;
        timeline.setDay(prefersCalm() ? end : 0);
        if (!prefersCalm()) timeline.playUntil(end, 880); // 24 years in 10 seconds
      },
    },
    {
      template: () => "story-clearing",
      enter: () => this.#scene("fires", false, { lon: -62.6, lat: -10.6, zoom: 13 }, 2.4),
    },
    {
      template: () => (this.#answered ? "story-answer" : "story-question"),
      next: () => (this.#answered ? "Next" : "Show the answer"),
      enter: () => this.#scene("replant", true, { lon: -62, lat: -4, zoom: 1.15 }),
    },
    {
      template: () => "story-protect",
      enter: () => this.#scene("replant", true, { lon: -58, lat: -9, zoom: 2.1 }, 2),
    },
    {
      template: () => "story-scorecard",
      next: () => "See the fires",
      enter: () => this.#scene("fires", false, { lon: -20, lat: 8, zoom: 1 }, 2),
    },
  ];

  /** @param {Stage} stage */
  constructor(stage) {
    this.#stage = stage;
    this.#progress.replaceChildren(...this.#steps.map(() => make("i", "")));
    this.#next.addEventListener("click", () => this.#forward());
    this.#back.addEventListener("click", () => this.#backward());
    this.#other.addEventListener("click", () => this.end("replant"));
    byId("story-skip").addEventListener("click", () => this.end("fires"));
    for (const button of document.querySelectorAll(".watch-story")) button.addEventListener("click", () => this.start());
    this.#listenToSwipes();
    addEventListener("keydown", (event) => {
      if (!this.active || event.target instanceof HTMLInputElement || document.querySelector("dialog[open]")) return;
      if (event.key === "ArrowRight") this.#forward();
      else if (event.key === "ArrowLeft") this.#backward();
      else if (event.key === "Escape") this.end("fires");
    });
  }

  start() {
    this.active = true;
    this.#answered = false;
    this.#guess = 30;
    this.#box.hidden = false;
    document.body.classList.add("story-open");
    this.#stage.onStart();
    this.#go(0);
  }

  /** @param {"fires" | "replant"} map to open next */
  end(map) {
    this.active = false;
    this.#box.hidden = true;
    document.body.classList.remove("story-open");
    try {
      localStorage.setItem(SEEN, "1");
    } catch {
      // Without storage the story simply plays again next time.
    }
    this.#stage.onEnd(map);
  }

  /** Pixels the text takes up at the bottom; the globe shows through its soft upper edge. */
  get height() {
    return byId("story-box").offsetHeight - 30;
  }

  /** Keep the large year in step with the fires. @param {number} day */
  showDay(day) {
    this.#year.textContent = String(dateOf(day).year);
  }

  /** @param {"fires" | "replant"} map @param {boolean} lightsOn @param {import("../scene/view.js").Place} place @param {number} [seconds] */
  #scene(map, lightsOn, place, seconds) {
    this.#stage.show(map, lightsOn);
    this.#stage.flyTo(place, seconds);
  }

  #forward() {
    const quiz = this.#steps[this.#step].template() === "story-question";
    if (quiz) {
      this.#answered = true;
      this.#draw();
    } else if (this.#step === this.#steps.length - 1) this.end("fires");
    else this.#go(this.#step + 1);
  }

  #backward() {
    if (this.#steps[this.#step].template() === "story-answer") {
      this.#answered = false;
      this.#draw();
    } else if (this.#step > 0) this.#go(this.#step - 1);
  }

  /** @param {number} step */
  #go(step) {
    this.#step = step;
    this.#stage.timeline.pause();
    this.#draw();
    this.#steps[step].enter();
  }

  #draw() {
    const step = this.#steps[this.#step];
    const last = this.#step === this.#steps.length - 1;
    const page = make("div", "story-page", copyOf(step.template())); // a new element, so its fade-in plays again
    for (const meter of page.querySelectorAll("[data-share]")) {
      if (meter instanceof HTMLElement) meter.style.setProperty("--share", `${meter.dataset.share}%`);
    }
    this.#text.replaceChildren(page);
    this.#fillQuiz(page);
    [...this.#progress.children].forEach((dot, i) => dot.classList.toggle("done", i <= this.#step));
    this.#back.hidden = this.#step === 0;
    this.#year.hidden = !step.showsYear;
    this.#next.textContent = step.next?.() ?? "Next";
    this.#other.hidden = !last;
    this.#box.classList.toggle("last", last);
    this.#stage.onLayout();
  }

  /** The guess on the question page, and what we say about it on the answer page. @param {HTMLElement} page */
  #fillQuiz(page) {
    const slider = page.querySelector("input");
    const shown = page.querySelector("[data-guess]");
    if (slider && shown) {
      const show = () => { shown.textContent = `${this.#guess}%`; };
      slider.valueAsNumber = this.#guess;
      slider.addEventListener("input", () => {
        this.#guess = slider.valueAsNumber;
        show();
      });
      show();
    }
    const verdict = page.querySelector("[data-verdict]");
    if (verdict) {
      const comment = this.#guess > 5 ? "Sadly, it is far less."
        : this.#guess >= Math.floor(REPLANT_SHARE) ? "Very close."
        : "It is a little more than that.";
      verdict.textContent = `You said ${this.#guess}%. ${comment}`;
    }
  }

  #listenToSwipes() {
    /** @type {number | null} */
    let startX = null;
    this.#box.addEventListener("pointerdown", (event) => {
      const onControl = event.target instanceof Element && event.target.closest("button, input");
      startX = onControl ? null : event.clientX;
    });
    this.#box.addEventListener("pointerup", (event) => {
      if (startX === null) return;
      const moved = event.clientX - startX;
      startX = null;
      if (moved < -45) this.#forward();
      else if (moved > 45) this.#backward();
    });
  }
}
