import { h } from "../core/dom.ts";
import { Icon, type IconName } from "./Icon.ts";

export interface IconButtonProps {
  icon: IconName;
  /** Required: the button's accessible name. */
  label: string;
  variant?: "ghost" | "primary";
  /** A toggle button when set. */
  pressed?: boolean;
  disabled?: boolean;
  onClick?(e: MouseEvent): void;
  className?: string;
}

export function IconButton({ icon, label, variant = "ghost", pressed, disabled, onClick, className }: IconButtonProps): HTMLElement {
  return h("button", {
    class: ["aui-iconbtn", `aui-iconbtn--${variant}`, className], type: "button", "aria-label": label, title: label,
    "aria-pressed": pressed == null ? null : String(pressed), disabled, onclick: onClick,
  }, Icon(icon, 16));
}
