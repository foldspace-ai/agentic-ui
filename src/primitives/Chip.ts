import { h } from "../core/dom.ts";
import { Icon, type IconName } from "./Icon.ts";

export interface ChipProps {
  label: string;
  selected?: boolean;
  icon?: IconName;
  disabled?: boolean;
  onToggle?(selected: boolean): void;
  className?: string;
}

/** A selectable chip: a toggle button (aria-pressed). */
export function Chip({ label, selected = false, icon, disabled, onToggle, className }: ChipProps): HTMLElement {
  return h("button", {
    class: ["aui-chip", className], type: "button", "aria-pressed": String(selected), disabled,
    onclick: (e: Event) => {
      const btn = e.currentTarget as HTMLElement;
      const next = btn.getAttribute("aria-pressed") !== "true";
      btn.setAttribute("aria-pressed", String(next));
      onToggle?.(next);
    },
  }, selected ? Icon("check", 14) : icon && Icon(icon, 14), label);
}
