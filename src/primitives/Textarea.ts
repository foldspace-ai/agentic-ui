import { control } from "../core/control.ts";
import { h } from "../core/dom.ts";
import { uid } from "../core/ids.ts";
import { field, valueOf, type FieldProps } from "./TextField.ts";

export interface TextareaProps extends FieldProps {
  rows?: number;
}

export function Textarea(props: TextareaProps): HTMLElement {
  const id = uid("aui-field");
  const area = h("textarea", {
    ...(props.control && control("input", props.control)),
    class: "aui-input aui-input--area", id, name: props.name, rows: props.rows ?? 3, placeholder: props.placeholder,
    required: props.required, disabled: props.disabled,
    "aria-invalid": props.error ? "true" : null, "aria-describedby": props.error ?? props.hint ? `${id}-note` : null,
    oninput: (e: Event) => props.onInput?.(valueOf(e), e), onchange: (e: Event) => props.onChange?.(valueOf(e), e),
  }, props.value ?? "");
  return field(id, props, area, "area");
}
