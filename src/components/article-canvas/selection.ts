// The caret in a block the user edits (contenteditable), as a place in its text: a line break and the step to a list's next
// item each count as one character. So it survives the block being drawn again, and means the same in a list and a paragraph.

/** A block's text as the user reads it. */
export function textOf(node: Node): string {
  let out = "", items = 0;
  for (const n of node.childNodes) {
    if (n.nodeType === 3) out += n.nodeValue;
    else if (n.nodeName === "LI") out += (items++ ? "\n" : "") + textOf(n);
    // A browser keeps an empty line open with a <br>.
    else if (n.nodeName === "BR") out += node.childNodes.length > 1 ? "\n" : "";
    else if (n.nodeType === 1) out += textOf(n);
  }
  return out;
}

/** The page's selection: a shadow root has its own in Chrome, and Safari tells it through getComposedRanges. */
function selection(root: HTMLElement): { sel: Selection | null; shadow: ShadowRoot | null } {
  const at = root.getRootNode() as ShadowRoot & { getSelection?(): Selection | null };
  const shadow = at.host ? at : null;
  return { sel: (shadow && at.getSelection?.()) ?? root.ownerDocument.getSelection(), shadow };
}

/** The selected range, when it is in this element. */
export function rangeIn(el: HTMLElement): Range | null {
  const { sel, shadow } = selection(el);
  if (!sel) return null;
  const own = sel.rangeCount ? sel.getRangeAt(0) : null;
  if (own && el.contains(own.startContainer) && el.contains(own.endContainer)) return own;
  const composed = shadow && (sel as Selection & { getComposedRanges?(o: object): StaticRange[] }).getComposedRanges?.({ shadowRoots: [shadow] })[0];
  return composed && el.contains(composed.startContainer) && el.contains(composed.endContainer)
    ? between(el, [composed.startContainer, composed.startOffset], [composed.endContainer, composed.endOffset]) : null;
}

/** The range from one point to another; a missing one is the element's own start or end. */
export function between(el: HTMLElement, from?: [Node, number] | null, to?: [Node, number] | null): Range {
  const r = el.ownerDocument.createRange();
  r.selectNodeContents(el);
  if (to) r.setEnd(...to);
  if (from) r.setStart(...from);
  return r;
}

/** Where a point of the block is in its text. */
const placeOf = (el: HTMLElement, node: Node, offset: number): number => textOf(between(el, null, [node, offset]).cloneContents()).length;

/** The caret (start = end) or the selection in this block. */
export function caretIn(el: HTMLElement): [number, number] | null {
  const r = rangeIn(el);
  return r && [placeOf(el, r.startContainer, r.startOffset), placeOf(el, r.endContainer, r.endOffset)];
}

/** The point at a place in the block's text: the first one that has it, so a caret at the end of a bold word stays in it. */
function pointAt(el: HTMLElement, at: number): [Node, number] {
  let left = at, end: [Node, number] = [el, 0], items = 0;
  const walk = (parent: Node): [Node, number] | undefined => {
    for (const [i, n] of [...parent.childNodes].entries()) {
      if (n.nodeType === 3) {
        const length = n.nodeValue!.length;
        if (left <= length) return [n, left];
        left -= length;
        end = [n, length];
      } else if (n.nodeName === "BR") {
        if (parent.childNodes.length === 1) continue; // it keeps an empty line open, and isn't a character
        if (!left) return [parent, i];
        left--;
        end = [parent, i + 1];
      } else {
        if (n.nodeName === "LI") {
          if (items++) left--;
          end = [n, 0];
          if (!left && !textOf(n)) return end;
        }
        const found = walk(n);
        if (found) return found;
      }
    }
    return undefined;
  };
  return walk(el) ?? end;
}

/** Puts the user in this block, with start..end selected. */
export function select(el: HTMLElement, start: number, end = start): void {
  el.focus({ preventScroll: true });
  const from = pointAt(el, start), to = end === start ? from : pointAt(el, end);
  selection(el).sel?.setBaseAndExtent(...from, ...to);
}
