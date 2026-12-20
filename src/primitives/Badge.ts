import { h } from "../core/dom.ts";

export type Tone = "neutral" | "primary" | "success" | "warning" | "error";

/** A status badge. The tone colors a dot and a tint; the label carries the meaning. */
export function Badge({ label, tone = "neutral", className }: { label: string; tone?: Tone; className?: string }): HTMLElement {
  return h("span", { class: ["aui-badge", `aui-badge--${tone}`, className] }, h("i", { "aria-hidden": "true" }), label);
}
