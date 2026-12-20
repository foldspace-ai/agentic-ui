import { h } from "../core/dom.ts";

/** A small busy indicator in the current color. With a label, it is announced; without, it is decorative. */
export function Spinner({ label }: { label?: string } = {}): HTMLElement {
  return h("span", { class: "aui-spinner", role: label ? "status" : null, "aria-label": label ?? null, "aria-hidden": label ? null : "true" });
}
