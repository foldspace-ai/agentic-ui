// A card never gets shorter while the user works in it. A chat moves everything under a card that shrinks, and the button
// the user was about to press goes with it: a search that leaves one row, a shorter step, a message that went away.

/** The tallest each card was since the user started on it. */
const held = /* @__PURE__ */ new WeakMap<Element, { tall: number; wide: number }>();

/** The cards the user has touched since they were last drawn fresh, and the ones that listen for it. */
const started = /* @__PURE__ */ new WeakSet<Element>();
const watched = /* @__PURE__ */ new WeakSet<Element>();
const measure = (root: Element) => {
  const card = root.querySelector<HTMLElement>(":scope > .aui-card");
  if (card?.offsetHeight) held.set(root, { tall: card.offsetHeight, wide: card.offsetWidth });
};
function watch(root: Element): void {
  if (watched.has(root)) return;
  watched.add(root);
  const start = () => {
    if (started.has(root)) return;
    started.add(root);
    measure(root); // the height it has now, before what the user does redraws it
  };
  for (const type of ["pointerdown", "keydown", "input"]) root.addEventListener(type, start, true);
}

/**
 * Call at the end of every draw of a card the user answers. `working`: the user can still act in it. It keeps the height from
 * the user's first press, key or input on. Once it is answered
 * (its one line), loading, empty or failed, nothing is kept. Without a layout (a server, a test) it does nothing.
 */
export function keepHeight(root: Element, working: boolean): void {
  const card = root.querySelector<HTMLElement>(":scope > .aui-card");
  card?.style.removeProperty("min-height");
  card?.removeAttribute("data-held");
  if (!card || !working) {
    held.delete(root);
    started.delete(root);
    return;
  }
  // Until the user is in it, the card may still find its size (a server page coming alive, fonts, its container): nothing to keep.
  watch(root);
  if (!started.has(root)) return;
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
