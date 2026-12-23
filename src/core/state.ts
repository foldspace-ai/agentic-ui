// The loading / empty / error states, drawn as the component's own card: its icon and title above a skeleton
// in its shape, an empty block or an error block. Components call renderState() when ctx.view isn't "ready".
import { h, patch, type Child } from "./dom.ts";
import { Card } from "../primitives/Card.ts";
import { EmptyState } from "../primitives/EmptyState.ts";
import { ErrorState } from "../primitives/ErrorState.ts";
import { Icon, type IconName } from "../primitives/Icon.ts";
import { bone, skeletonLines } from "../primitives/Skeleton.ts";
import type { RenderContext, ViewState } from "./types.ts";

/** The words of the states, shared by every component (each can override them through labels). */
export const STATE_LABELS = {
  loading: "Loading…",
  emptyTitle: "Nothing to show",
  errorTitle: "Couldn't load this",
  errorPrefix: "Error: ",
  retry: "Try again",
  retrying: "Trying again…",
  retryFailed: "Still not working. Wait a moment and try again.",
  details: "Details",
  /** Under a long list in a chat: which rows show. {from} {to} {total} */
  range: "{from}–{to} of {total}",
  /** The arrow to the page before, for a screen reader. */
  previous: "Previous page",
  /** The arrow to the next page, for a screen reader. */
  next: "Next page",
} as const;

/** The words of an outcome that isn't simply done, shared by every component the user answers. */
export const SETTLE_LABELS = {
  /** Sent, and no answer came. */
  unknownTitle: "We don't know if it went through",
  unknownText: "There was no answer. Check before you try again, so it isn't done twice.",
  /** Checked, and still not known. */
  stillUnknown: "Still no answer. Wait a moment and check again.",
  /** The button that runs onCheck, and while it runs. */
  check: "Check for me",
  checking: "Checking…",
  /** Some went through. {done} {total} */
  partialTitle: "{done} of {total} done",
  /** Under it, while the user can act on the rest. {count} */
  partialText: ({ count }: { count: number }) => (count === 1 ? "1 didn't go through." : `${count} didn't go through.`),
  /** The last line of a list with more than 50 of them. {count} */
  moreFailed: "and {count} more",
  /** The button that sends only the failed ones again, and while it runs. {count} */
  tryThese: ({ count }: { count: number }) => (count === 1 ? "Try it again" : `Try these ${count} again`),
  tryingThese: "Trying again…",
  /** The button that closes the card without them, and what the receipt says then. {count} */
  leaveOut: ({ count }: { count: number }) => (count === 1 ? "Leave it out" : "Leave them out"),
  leftOut: ({ count }: { count: number }) => (count === 1 ? "1 was left out." : `${count} were left out.`),
};

export const viewKind = (view: ViewState | undefined): "ready" | "loading" | "empty" | "error" =>
  view == null ? "ready" : typeof view === "string" ? (view === "loading" ? "loading" : "ready") : view.kind === "empty" || view.kind === "error" ? view.kind : "ready";

export interface StateOptions {
  /** The card's icon chip. */
  icon?: IconName;
  /** The card's title and subtitle as the data would set them. Loading without a title shows bones. */
  title?: string;
  subtitle?: string;
  /** The loading body in the component's shape (default: three lines). */
  skeleton?: () => Child;
  /** Below the body. */
  footer?: Child;
}

/** The block of ctx.view "empty" or "error". */
export function stateBlock(ctx: RenderContext<any, any, any>): Child {
  const view = ctx.view;
  const L = (k: keyof typeof STATE_LABELS) => ctx.label(k);
  if (typeof view !== "object") return null;
  if (view.kind === "empty") return EmptyState({ title: view.title ?? L("emptyTitle"), text: view.text, icon: view.icon, action: view.action });
  const hasRetry = !!view.retry || typeof (ctx.props as { onRetry?: unknown }).onRetry === "function";
  return ErrorState({
    title: view.title, text: view.text, details: view.details,
    retry: hasRetry ? () => { ctx.emit("retry"); return (view.retry as (() => void | Promise<void>) | undefined)?.(); } : undefined,
    labels: { errorTitle: L("errorTitle"), errorPrefix: L("errorPrefix"), retry: L("retry"), retrying: L("retrying"), retryFailed: L("retryFailed"), details: L("details") },
  });
}

/** Draws ctx.view (loading, empty or error) into ctx.root. */
export function renderState(ctx: RenderContext<any, any, any>, { icon, title, subtitle, skeleton, footer }: StateOptions = {}): void {
  const kind = viewKind(ctx.view);
  const loading = kind === "loading";
  const body = stateBlock(ctx) ?? h("div", { "aria-hidden": "true" }, skeleton ? skeleton() : skeletonLines(3));
  const header = h("header", { class: "aui-card__head" },
    icon && h("span", { class: "aui-card__chip", "aria-hidden": "true" }, Icon(icon, 16)),
    title
      ? h("div", { class: "aui-card__heading" }, h("h3", { class: "aui-card__title" }, title), subtitle && h("p", { class: "aui-card__sub" }, subtitle))
      : loading && h("div", { class: "aui-sk-stack aui-sk-stack--head" }, bone("46%", "12px"), bone("28%", "9px")));
  patch(ctx.root, Card({
    className: `aui-state aui-state--${kind} ${ctx.part("card")}`,
    header,
    attrs: { role: loading ? "status" : null, "aria-busy": loading ? "true" : null, "aria-live": loading ? "polite" : null, "aria-label": loading ? null : title },
    body: [loading && h("span", { class: "aui-sr" }, ctx.label("loading")), body, footer],
  }));
}
