// The card that opens when a light is tapped: a short version, and everything else behind "Tell me more".

import { byId, infoButton, make } from "./dom.js";

/**
 * What a map says about one light. The card only lays it out.
 * @typedef {object} CardContent
 * @property {string} title @property {string} place
 * @property {string} [note] label with a dashed border
 * @property {string} size @property {string} sentence
 * @property {string} [dates] @property {string} [duration] @property {string} [remark] @property {string} [age]
 * @property {{value: string, label: string, sheet: string}[]} numbers
 * @property {{text: string, mark: "yes" | "careful" | "unknown"}[]} [reasons]
 * @property {{title: string, text: string}[]} sections
 */

const HEADER_BOTTOM = 150; // pixels; the card never grows over the title and the map buttons

export class Card {
  #card = byId("card");
  #more = byId("card-more", HTMLButtonElement);
  #next = byId("card-next", HTMLButtonElement);
  #full = byId("card-full");

  /** @param {{onClose: () => void, onNext: () => void}} actions */
  constructor({ onClose, onNext }) {
    byId("card-close").addEventListener("click", onClose);
    this.#next.addEventListener("click", onNext);
    this.#more.addEventListener("click", () => this.#expand(this.#full.hidden === true));
  }

  /** @param {CardContent} content */
  show(content) {
    byId("card-title").textContent = content.title;
    byId("card-place").textContent = content.place;
    byId("card-note").textContent = content.note ?? "";
    byId("card-size").textContent = content.size;
    byId("card-sentence").textContent = content.sentence;
    this.#full.replaceChildren(...this.#details(content));
    this.#next.hidden = true;
    this.#card.hidden = false;
    document.body.classList.add("card-open");
    this.#expand(false);
    this.#card.style.maxHeight = `${Math.max(200, this.#card.getBoundingClientRect().bottom - HEADER_BOTTOM)}px`;
  }

  hide() {
    this.#card.hidden = true;
    document.body.classList.remove("card-open");
  }

  /** Offer the other lights under the same finger. @param {string} word @param {number} position @param {number} count */
  offerNext(word, position, count) {
    this.#next.hidden = count < 2;
    this.#next.textContent = `Next ${word} (${position + 1} of ${count})`;
  }

  get box() {
    return this.#card.getBoundingClientRect();
  }

  /** @param {boolean} open */
  #expand(open) {
    this.#full.hidden = !open;
    this.#more.textContent = open ? "Show less" : "Tell me more";
    this.#more.setAttribute("aria-expanded", String(open));
    if (!open) this.#card.scrollTop = 0;
  }

  /** @param {CardContent} content @returns {HTMLElement[]} */
  #details({ dates, duration = "", remark, age, numbers, reasons, sections }) {
    const parts = [];
    if (dates) parts.push(make("p", "", make("strong", "", dates), ` ${duration}`));
    for (const line of [remark, age]) if (line) parts.push(make("p", "", line));
    parts.push(
      make("div", "numbers", ...numbers.map(({ value, label, sheet }) =>
        make("div", "", make("b", "", value), label, infoButton(sheet)))),
    );
    if (reasons) parts.push(make("ul", "reasons", ...reasons.map(({ text, mark }) => make("li", mark, text))));
    for (const { title, text } of sections) parts.push(make("h3", "", title), make("p", "steps", text));
    return parts;
  }
}
