// A card never gets shorter while the user works in it. A chat moves everything under a card that shrinks, and the button
// the user was about to press goes with it: a search that leaves one row, a shorter step, a message that went away.

/** The tallest each card was since the user started on it. */
const held = /* @__PURE__ */ new WeakMap<Element, { tall: number; wide: number }>();

/**
 * Call at the end of every draw of a card the user answers. `working`: the user can still act in it. Once it is answered
 * (its one line), loading, empty or failed, nothing is kept. Without a layout (a server, a test) it does nothing.
 */
export function keepHeight(root: Element, working: boolean): void {
  const card = root.querySelector<HTMLElement>(":scope > .aui-card");
  card?.style.removeProperty("min-height");
  card?.removeAttribute("data-held");
  if (!card || !working) {
    held.delete(root);
    return;
  }
  // A card that changed its width starts again: the height it had belongs to the other width.
  const own = card.offsetHeight, wide = card.offsetWidth, was = held.get(root);
  const kept = was && was.wide === wide ? was.tall : 0;
  if (own >= kept) {
    if (own) held.set(root, { tall: own, wide });
    return;
  }
  // Through the CSSOM, never a style attribute: a strict CSP refuses those.
  card.style.setProperty("min-height", `${kept}px`);
  card.setAttribute("data-held", "");
}
