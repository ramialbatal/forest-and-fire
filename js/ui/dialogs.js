// The windows that open over the map: questions, extras, and one sheet that shows any short explanation.
// Buttons say what they do in HTML: data-open names a window, data-sheet names a template to show, data-close closes.

import { byId, copyOf } from "./dom.js";

/** @param {string} id @param {() => void} onOpen */
function open(id, onOpen) {
  onOpen();
  const dialog = byId(id, HTMLDialogElement);
  dialog.showModal();
  dialog.scrollTop = 0;
}

/** @param {() => void} onOpen called before any window opens */
export function listenToDialogs(onOpen) {
  document.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest("button");
    if (button?.dataset.close !== undefined || button?.dataset.open) button.closest("dialog")?.close();
    if (button?.dataset.open) open(button.dataset.open, onOpen);
    if (button?.dataset.sheet) {
      byId("sheet-content").replaceChildren(copyOf(button.dataset.sheet));
      open("sheet", onOpen);
    }
  });

  // A tap outside the window closes it.
  for (const dialog of document.querySelectorAll("dialog")) {
    dialog.addEventListener("click", ({ target, clientX, clientY }) => {
      const box = dialog.getBoundingClientRect();
      const inside = clientX >= box.left && clientX <= box.right && clientY >= box.top && clientY <= box.bottom;
      if (target === dialog && !inside) dialog.close();
    });
  }
}
