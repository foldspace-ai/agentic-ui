import { h, type Child } from "../core/dom.ts";
import { Icon, type IconName } from "./Icon.ts";
import { Spinner } from "./Spinner.ts";

export interface ButtonProps {
  label?: Child;
  variant?: "primary" | "ghost" | "link" | "danger";
  size?: "sm" | "md";
  icon?: IconName;
  iconEnd?: IconName;
  /** A link that looks like a button (unsafe URLs are dropped). */
  href?: string;
  disabled?: boolean;
  /** Shows a spinner, disables the button and sets aria-busy. */
  busy?: boolean;
  type?: "button" | "submit" | "reset";
  onClick?(e: MouseEvent): void;
  className?: string;
  attrs?: Record<string, unknown>;
}

export function Button({ label, variant = "ghost", size = "md", icon, iconEnd, href, disabled, busy, type = "button", onClick, className, attrs }: ButtonProps): HTMLElement {
  const cls = ["aui-btn", `aui-btn--${variant}`, size === "sm" && "aui-btn--sm", className];
  const kids = [busy ? Spinner() : icon && Icon(icon, size === "sm" ? 14 : 16), label, iconEnd && Icon(iconEnd, 14)];
  if (href != null) return h("a", { class: cls, href, onclick: onClick, ...attrs }, kids);
  return h("button", { class: cls, type, disabled: disabled || busy, "aria-busy": busy ? "true" : null, onclick: onClick, ...attrs }, kids);
}
