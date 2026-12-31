// Small helpers for the page.

/**
 * The element with this id, checked to be of the expected type.
 * @template {typeof HTMLElement} T
 * @param {string} id @param {T} [type] @returns {InstanceType<T>}
 */
export function byId(id, type = /** @type {T} */ (HTMLElement)) {
  const element = document.getElementById(id);
  if (!(element instanceof type)) throw new Error(`#${id} is missing or not a ${type.name}`);
  return /** @type {InstanceType<T>} */ (element);
}

/** A new element with a class and content. Text is always added as text, never as HTML.
 * @template {keyof HTMLElementTagNameMap} K
 * @param {K} tag @param {string} className @param {(Node | string)[]} content @returns {HTMLElementTagNameMap[K]} */
export function make(tag, className, ...content) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.append(...content);
  return element;
}

/** A fresh copy of a <template> in index.html. @param {string} id */
export const copyOf = (id) =>
  /** @type {DocumentFragment} */ (byId(id, HTMLTemplateElement).content.cloneNode(true));

/** The small round i that opens an explanation. @param {string} template id of the explanation */
export function infoButton(template) {
  const button = make("button", "info");
  button.dataset.sheet = template;
  button.setAttribute("aria-label", "About this number");
  return button;
}

/** @param {Element} button @param {boolean} pressed */
export const setPressed = (button, pressed) => button.setAttribute("aria-pressed", String(pressed));
