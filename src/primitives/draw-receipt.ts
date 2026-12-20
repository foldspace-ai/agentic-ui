// The receipt of an answered card (internal): the Receipt part, with the focus where the user left it. Like drawSettled in
// core/settle.ts, for the cards that end in the part instead of a line of their own.
import { patch } from "../core/dom.ts";
import { focusIn, focusOn, unfocused } from "../core/focus.ts";
import type { Asking } from "../core/settle.ts";
import { Receipt, type ReceiptProps } from "./Receipt.ts";

/** A click on the link this soon after the answer is the tail of a double-click on the button that stood there. */
const DOUBLE_CLICK_MS = 500;

export function drawReceipt(v: Asking, { link, ...props }: Omit<ReceiptProps, "focused">): void {
  const { root } = v.ctx;
  const take = !!focusIn(root) || (!!v.from && unfocused());
  v.from = null;
  if (take || v.error) v.focused = take;
  v.error = null;
  patch(root, Receipt({
    ...props, focused: v.focused,
    link: link?.href ? { ...link, onClick: (e) => { if (e.detail > 1 || Date.now() - v.settledAt < DOUBLE_CLICK_MS) e.preventDefault(); } } : undefined,
  }));
  if (take && !focusIn(root)) focusOn(root.querySelector<HTMLElement>("[tabindex]"));
}
