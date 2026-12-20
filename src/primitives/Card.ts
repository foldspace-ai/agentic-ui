import { h, type Child } from "../core/dom.ts";
import { Icon, type IconName } from "./Icon.ts";

export interface CardProps {
  icon?: IconName;
  title?: Child;
  subtitle?: Child;
  /** Replaces the default header. */
  header?: Child;
  body?: Child;
  footer?: Child;
  /** The element: section (default) or div. */
  as?: "section" | "div";
  className?: string;
  /** Class names for the parts: head, chip, title, subtitle. */
  parts?: Partial<Record<"head" | "chip" | "title" | "subtitle", string>>;
  attrs?: Record<string, unknown>;
}

/** The card frame: paper, border, radius, shadow, an icon chip and a title. */
export function Card({ icon, title, subtitle, header, body, footer, as = "section", className, parts = {}, attrs }: CardProps): HTMLElement {
  const head = header ?? ((icon || title) && h("header", { class: ["aui-card__head", parts.head] },
    icon && h("span", { class: ["aui-card__chip", parts.chip], "aria-hidden": "true" }, Icon(icon, 18)),
    h("div", { class: "aui-card__heading" },
      title != null && h("h3", { class: ["aui-card__title", parts.title] }, title),
      subtitle != null && subtitle !== "" && h("p", { class: ["aui-card__sub", parts.subtitle] }, subtitle))));
  return h(as, { class: ["aui-card", className], ...attrs }, head, body, footer);
}
