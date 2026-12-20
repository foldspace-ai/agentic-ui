import { h } from "../core/dom.ts";

export interface ProgressBarProps {
  value: number;
  max?: number;
  /** The accessible name, e.g. "Setup progress". */
  label: string;
  /** Shown as aria-valuetext, e.g. "2 of 5 done". */
  valueText?: string;
  /** Segments instead of one bar (step progress). */
  segments?: number;
  tone?: "primary" | "success" | "warning" | "error";
  className?: string;
}

export function ProgressBar({ value, max = 100, label, valueText, segments, tone = "primary", className }: ProgressBarProps): HTMLElement {
  const v = Math.max(0, Math.min(max, Number.isFinite(value) ? value : 0));
  const attrs = { role: "progressbar", "aria-label": label, "aria-valuemin": 0, "aria-valuemax": max, "aria-valuenow": v, "aria-valuetext": valueText ?? null };
  if (segments && segments > 0) {
    return h("div", { class: ["aui-progress", "aui-progress--segments", `aui-progress--${tone}`, className], ...attrs },
      Array.from({ length: segments }, (_, i) => h("span", { class: "aui-progress__seg", "data-state": i < v ? "done" : i === Math.floor(v) ? "current" : "todo" })));
  }
  const fill = h("span", { class: "aui-progress__fill", style: { inlineSize: `${(v / max) * 100}%` } });
  return h("div", { class: ["aui-progress", `aui-progress--${tone}`, className], ...attrs }, fill);
}
