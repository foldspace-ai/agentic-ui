import { control } from "../core/control.ts";
import { h, patch } from "../core/dom.ts";
import { renderState, viewKind } from "../core/state.ts";
import type { EventDoc, RenderContext, ScreenState, TrackDoc } from "../core/types.ts";
import { Button } from "./Button.ts";
import { bone } from "./Skeleton.ts";
import { words, type Words } from "./words.ts";

export const CANVAS_CARD_LABELS = {
  /** The button while the canvas is closed. */
  open: "Open",
  /** The button while it is open. */
  opened: "Opened",
  /** The line under the title while it is open. */
  openBeside: "Open beside the chat",
  /** The button's accessible name. {action}: open or opened; {title} */
  openName: "{action} {title}",
  /** Read out while its data is on the way. */
  loading: "Loading…",
};

export interface CanvasCardProps {
  /** What the canvas holds: "Revenue, October 2026". */
  title: string;
  /** One line of state: "2 of 5 done". While the canvas is open the card says that instead. */
  line?: string;
  /** Whether the canvas is open beside the chat. */
  open?: boolean;
  /** The user pressed Open: show the canvas, then set open. Without onOpen (and open) the card has no button. */
  onOpen?(): void;
  /** Its data is on the way: bones for what isn't known, and no button. */
  loading?: boolean;
  labels?: Words<typeof CANVAS_CARD_LABELS>;
  className?: string;
}

/** One small box about a canvas, for a chat that has none of its own: its title, one line of state, and the button that opens it. */
export function CanvasCard({ title, line, open, onOpen, loading, labels, className }: CanvasCardProps): HTMLElement {
  const word = words(CANVAS_CARD_LABELS, labels);
  const action = word(open ? "opened" : "open"), state = open && !loading ? word("openBeside") : line;
  return h("section", {
    class: ["aui-canvas-card", className], "aria-label": title || null, "data-open": !!open,
    role: loading ? "status" : null, "aria-live": loading ? "polite" : null, "aria-busy": loading ? "true" : null,
  },
    loading && h("span", { class: "aui-sr" }, word("loading")),
    h("div", { class: "aui-canvas-card__body" },
      title ? h("h3", { class: "aui-canvas-card__title", title }, title) : loading && h("div", { class: "aui-canvas-card__title", "aria-hidden": "true" }, bone("55%", "12px")),
      loading ? h("div", { class: "aui-canvas-card__line", "aria-hidden": "true" }, bone("35%", "10px"))
        : state && h("p", { class: "aui-canvas-card__line", role: "status", title: state }, state)),
    // Open, it is the same button (same classes, not disabled): the one the user just pressed keeps the focus.
    !loading && canOpen({ open, onOpen }) && Button({
      label: action, variant: "primary", className: "aui-canvas-card__btn", onClick: () => { if (!open) onOpen?.(); },
      attrs: { ...control("input", "open"), "aria-label": word("openName", { action, title }).trim(), "aria-disabled": open ? "true" : null },
    }));
}

/** The props a canvas's card has besides the canvas's own. */
export interface OpensCanvas {
  /** Whether the canvas is open beside the chat: the card says "Opened". */
  open?: boolean;
  /** The user pressed Open: show the canvas, then set `open`. Without it (and without `open`, in HTML) the card has no button. */
  onOpen?(): void;
}

/** There is something to open: the card has its button. */
export const canOpen = ({ open, onOpen }: OpensCanvas): boolean => typeof onOpen === "function" || typeof open === "boolean";

export const OPEN_EVENT: EventDoc = { detail: "undefined", doc: "The user pressed Open: show the canvas beside the chat, then set `open`." };

/** The flow events of a canvas's card. */
export const CARD_TRACKS: Record<string, TrackDoc> = {
  shown: { doc: "The card was first shown with its data." },
  left: { doc: "The card was removed.", ends: true },
};

type Ctx = RenderContext<any, any, any>;

function draw(ctx: Ctx, title: string, line: string | undefined, opens: OpensCanvas): void {
  const kind = viewKind(ctx.view), word = (key: keyof typeof CANVAS_CARD_LABELS) => (v: unknown) => ctx.label(key, v);
  if (kind === "empty" || kind === "error") return renderState(ctx, { title: title || undefined });
  patch(ctx.root, CanvasCard({
    title, line, ...opens, loading: kind === "loading", className: ctx.part("card"),
    labels: { open: word("open"), opened: word("opened"), openBeside: word("openBeside"), openName: word("openName"), loading: word("loading") },
  }));
}

/** Draws X.Card, in every state. The canvas's labels have the words. */
export function drawCard(ctx: Ctx, title: string, line?: string): void {
  const { open, onOpen } = ctx.props as OpensCanvas;
  draw(ctx, title, line, canOpen({ open, onOpen }) ? { open: open === true, onOpen: () => { ctx.emit("open"); } } : {});
}

/** Draws a canvas that has no room (size "compact"), in every state: its title and "Open on a computer". */
export const drawNarrow = (ctx: Ctx, title: string): void => draw(ctx, title, ctx.label("onComputer"), {});

/** For the agent: a canvas that has no room. phase: what became of the user's answer, where that isn't simply known. */
export const narrowScreen = (title: string, phase?: ScreenState["phase"]): Partial<ScreenState> =>
  ({ phase, text: `${title ? `"${title}"` : "The canvas"} needs a computer: there is no room for it here, so the user can't see its content.` });

/** For the agent: X.Card. what: "report"; it: how the rest of the sentence calls it; says: what the card says, where nothing opens from it. */
export function cardScreen({ props }: Ctx, what: string, title: string, it: string, says = ""): Partial<ScreenState> {
  const { open } = props as OpensCanvas;
  if (open === true) return { text: `The ${what}${title && ` "${title}"`} is open beside the chat.`, shown: { open } };
  const card = `The card of ${title ? `"${title}"` : `the ${what}`} is in the chat`;
  return canOpen(props as OpensCanvas) ? { text: `${card}; the user hasn't opened ${it}.`, shown: { open: false } } : { text: `${card}${says && `: ${says}`}.` };
}
