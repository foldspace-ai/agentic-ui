import { control } from "../core/control.ts";
import { h } from "../core/dom.ts";
import { uid } from "../core/ids.ts";

export interface FieldProps {
  label: string;
  value?: string;
  placeholder?: string;
  /** Shown under the field. */
  hint?: string;
  /** Shown under the field in the error color; sets aria-invalid. */
  error?: string;
  required?: boolean;
  disabled?: boolean;
  name?: string;
  /** Its name for tests, `data-fs-control`: lower-case letters, digits, "_", "-" and ":". */
  control?: string;
  onInput?(value: string, e: Event): void;
  onChange?(value: string, e: Event): void;
  className?: string;
}

export interface TextFieldProps extends FieldProps {
  type?: "text" | "email" | "number" | "tel" | "url" | "search" | "password";
  autocomplete?: string;
}

/** A labelled field: label, control, then the hint or the error. */
export function field(id: string, { label, hint, error, required, className }: FieldProps, control: Element, kind: string): HTMLElement {
  const note = error ?? hint;
  return h("div", { class: ["aui-field", `aui-field--${kind}`, error && "aui-field--invalid", className], "data-invalid": error ? "" : null },
    h("label", { class: "aui-field__label", for: id }, label, required && h("span", { class: "aui-field__req", "aria-hidden": "true" }, " *")),
    control,
    note && h("p", { class: error ? "aui-field__error" : "aui-field__hint", id: `${id}-note` }, note));
}

/** Handlers read the control from the event, not a closure: patch() keeps the node on screen and swaps in new handlers. */
export const valueOf = (e: Event) => (e.currentTarget as HTMLInputElement).value;

export function TextField(props: TextFieldProps): HTMLElement {
  const id = uid("aui-field");
  const input = h("input", {
    ...(props.control && control("input", props.control)),
    class: "aui-input", id, type: props.type ?? "text", name: props.name, value: props.value ?? null, placeholder: props.placeholder,
    required: props.required, disabled: props.disabled, autocomplete: props.autocomplete,
    "aria-invalid": props.error ? "true" : null, "aria-describedby": props.error ?? props.hint ? `${id}-note` : null,
    oninput: (e: Event) => props.onInput?.(valueOf(e), e), onchange: (e: Event) => props.onChange?.(valueOf(e), e),
  });
  return field(id, props, input, "text");
}
