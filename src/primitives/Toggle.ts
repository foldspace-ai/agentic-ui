import { h } from "../core/dom.ts";

export interface ToggleProps {
  label: string;
  /** Under the label. */
  hint?: string;
  checked?: boolean;
  disabled?: boolean;
  onChange?(checked: boolean): void;
  className?: string;
}

/** A switch: a button with role="switch" (Space and Enter toggle it). */
export function Toggle({ label, hint, checked = false, disabled, onChange, className }: ToggleProps): HTMLElement {
  return h("button", {
    class: ["aui-toggle", className], type: "button", role: "switch", "aria-checked": String(checked), disabled,
    onclick: (e: Event) => {
      const btn = e.currentTarget as HTMLElement;
      const next = btn.getAttribute("aria-checked") !== "true";
      btn.setAttribute("aria-checked", String(next));
      onChange?.(next);
    },
  },
  h("span", { class: "aui-toggle__track", "aria-hidden": "true" }),
  h("span", { class: "aui-toggle__text" }, h("span", { class: "aui-toggle__label" }, label), hint && h("span", { class: "aui-toggle__hint" }, hint)));
}
