import { control } from "../core/control.ts";
import { h, safeUrl, type Child } from "../core/dom.ts";
import { Icon, type IconName } from "./Icon.ts";

/** How it ended. partial: some of it. unknown: sent, and no answer came, so it may have happened. */
export type ReceiptStatus = "done" | "partial" | "unknown" | "failed" | "cancelled";

export interface ReceiptLink {
  label: string;
  /** An unsafe address (javascript:) is dropped, and the link with it. */
  href?: string;
  /** Without href it is a button. */
  onClick?(e: MouseEvent): void;
}

export interface ReceiptProps {
  /** Default "done". One it doesn't know counts as unknown: it never claims more than it was told. */
  status?: ReceiptStatus;
  /** What is true now: "7 items added". */
  title: string;
  text?: string;
  /** Opens what was made. */
  link?: ReceiptLink;
  /** Buttons under the text: what the user can do next. */
  actions?: Child;
  /** The card it replaces had the focus, and you give it to the receipt: it is read out once, not twice. */
  focused?: boolean;
  className?: string;
}

const SIGNS: Record<ReceiptStatus, IconName> = { done: "check", partial: "alert", unknown: "alert", failed: "alert", cancelled: "x" };

/** What an answered card leaves in the chat: one short line, the same in every size. */
export function Receipt({ status = "done", title, text, link, actions, focused, className }: ReceiptProps): HTMLElement {
  const is: ReceiptStatus = Object.hasOwn(SIGNS, status) ? status : "unknown";
  const href = link?.href != null ? safeUrl(link.href) : null;
  const linked = link && (href != null || (link.href == null && link.onClick));
  return h("section", {
    class: ["aui-receipt", className], "data-status": is, role: "status", tabindex: focused ? "-1" : null, "aria-live": focused ? "off" : null,
  },
  h("span", { class: "aui-receipt__icon", "aria-hidden": "true" }, Icon(SIGNS[is], 14)),
  h("div", { class: "aui-receipt__body" },
    h("p", { class: "aui-receipt__title" }, title),
    text && h("p", { class: "aui-receipt__text" }, text)),
  linked && h(href != null ? "a" : "button", {
    ...control("leave", "done-link"),
    class: "aui-receipt__link", href, target: href != null ? "_top" : null, type: href != null ? null : "button", onclick: link.onClick,
  }, link.label, Icon("external", 13)),
  actions && h("div", { class: "aui-receipt__actions" }, actions));
}
