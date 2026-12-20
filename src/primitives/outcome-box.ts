import { h } from "../core/dom.ts";
import { drawOutcome, type Asking } from "../core/settle.ts";

/**
 * "Partly done" and "not confirmed" for a canvas, which stays open with everything in it: what settle.ts says in a card's
 * place, its words and its buttons, as a box the canvas puts where its submit button is. Null in every other phase. paint
 * and retry: as in drawOutcome.
 */
export function outcomeBox(v: Asking, paint: () => void, retry?: (ids: string[]) => unknown): HTMLElement | null {
  if (v.phase === "done") return null; // the canvas has its own last screen
  const { ctx } = v, box = h("div", { key: "outcome", class: "aui-outcome" });
  v.ctx = { ...ctx, root: box };
  try {
    if (!drawOutcome(v, paint, retry)) return null;
  } finally {
    v.ctx = ctx;
  }
  // Where the focus goes after the answer (settle.ts): here, and not to the first heading of the canvas.
  if (!v.error) box.firstElementChild!.setAttribute("data-error", "");
  return box;
}
/** The canvas's own submit button gives way to the box's. */
export const unsettledPhase = ({ phase, partial }: Asking): boolean => phase === "unknown" || phase === "checking" || phase === "partial" || (phase === "busy" && !!partial);
/** The phase where it isn't simply done, for a canvas that only says that it has no room. */
export const unsure = ({ phase }: Asking): "unknown" | "partial" | undefined => (phase === "checking" ? "unknown" : phase === "unknown" || phase === "partial" ? phase : undefined);
