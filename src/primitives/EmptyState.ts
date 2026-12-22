import { control } from "../core/control.ts";
import { h } from "../core/dom.ts";
import { Button } from "./Button.ts";
import { Icon, type IconName } from "./Icon.ts";

export interface EmptyStateProps {
  /** What is empty, said plainly: "No overdue invoices". */
  title: string;
  /** Why, or what to do next. */
  text?: string;
  /** Default: inbox. */
  icon?: IconName;
  /** One way forward. */
  action?: { label: string; onClick(): void };
}

/** Nothing to show: what's empty, why, and one way forward. */
export function EmptyState({ title, text, icon = "inbox", action }: EmptyStateProps): HTMLElement {
  return h("div", { class: "aui-empty", role: "status" },
    h("span", { class: "aui-empty__art", "aria-hidden": "true" }, Icon(icon, 22)),
    h("p", { class: "aui-empty__title" }, title),
    text && h("p", { class: "aui-empty__text" }, text),
    action && Button({ label: action.label, variant: "ghost", onClick: () => action.onClick(), attrs: control("commit", "empty-action") }));
}
