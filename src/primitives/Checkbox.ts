import { h } from "../core/dom.ts";

export interface CheckboxProps {
  label: string;
  checked?: boolean;
  indeterminate?: boolean;
  disabled?: boolean;
  name?: string;
  onChange?(checked: boolean): void;
  className?: string;
}

/** A native checkbox inside its label, so the whole row is the target. */
export function Checkbox({ label, checked = false, indeterminate, disabled, name, onChange, className }: CheckboxProps): HTMLElement {
  const input = h<HTMLInputElement>("input", {
    class: "aui-check__box", type: "checkbox", name, checked, disabled, onchange: (e: Event) => onChange?.((e.currentTarget as HTMLInputElement).checked),
  });
  if (indeterminate) input.indeterminate = true;
  return h("label", { class: ["aui-check", className] }, input, h("span", { class: "aui-check__label" }, label));
}
