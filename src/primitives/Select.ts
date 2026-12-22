import { control } from "../core/control.ts";
import { h } from "../core/dom.ts";
import { uid } from "../core/ids.ts";
import { Icon } from "./Icon.ts";
import { field, valueOf, type FieldProps } from "./TextField.ts";

export interface SelectProps extends Omit<FieldProps, "placeholder"> {
  options: { value: string; label: string; disabled?: boolean }[];
  /** Shown first, with an empty value. */
  placeholder?: string;
}

/** A native select (keyboard, screen readers and mobile pickers for free), styled like the text field. */
export function Select(props: SelectProps): HTMLElement {
  const id = uid("aui-field");
  const select = h("select", {
    ...(props.control && control("input", props.control)),
    class: "aui-input aui-select__control", id, name: props.name, required: props.required, disabled: props.disabled,
    "aria-invalid": props.error ? "true" : null, "aria-describedby": props.error ?? props.hint ? `${id}-note` : null,
    onchange: (e: Event) => props.onChange?.(valueOf(e), e), oninput: (e: Event) => props.onInput?.(valueOf(e), e),
  },
  props.placeholder != null && h("option", { value: "", disabled: props.required, selected: !props.value }, props.placeholder),
  props.options.map((o) => h("option", { value: o.value, disabled: o.disabled, selected: o.value === props.value }, o.label)));
  return field(id, props, h("span", { class: "aui-select" }, select, Icon("chevron", 14)), "select");
}
