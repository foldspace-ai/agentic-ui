import { createFormat } from "../core/format.ts";
import { h, type Child } from "../core/dom.ts";
import type { NumberFormat } from "../core/types.ts";
import { Icon } from "./Icon.ts";
import { words, type Words } from "./words.ts";

export const BEFORE_AFTER_LABELS = {
  /** The list's name, when `label` isn't set. */
  changes: "What changes",
  /** On a value that goes. */
  removed: "Removed",
  /** On a value where there was none. */
  added: "New",
  /** Read out before a value that goes. */
  was: "was ",
  /** Read out before the old and the new value. */
  from: "from ",
  to: "to ",
  /** The values true and false. */
  yes: "Yes",
  no: "No",
};

export interface Change {
  /** What changes ("Plan"). */
  label: string;
  /** The value now. Nothing, null or "": there is none. */
  from?: string | number | boolean | null;
  /** The value after it. */
  to?: string | number | boolean | null;
  /** How numbers are written. */
  format?: NumberFormat;
}

export interface BeforeAfterProps {
  changes: Change[];
  /** The list's name for a screen reader. Default "What changes". */
  label?: string;
  locale?: string;
  labels?: Words<typeof BEFORE_AFTER_LABELS>;
  className?: string;
}

/** Each thing that changes, with its value before and after. A row whose value stays the same isn't drawn. */
export function BeforeAfter(props: BeforeAfterProps): HTMLElement {
  const word = words(BEFORE_AFTER_LABELS, props.labels), format = createFormat(props.locale!);
  const say = (v: unknown, c: Change): string => (typeof v === "number" ? (Number.isFinite(v) ? format.number(v, c.format) : "") : typeof v === "boolean" ? word(v ? "yes" : "no") : typeof v === "string" ? v : "");
  const sr = (key: "was" | "from" | "to") => h("span", { class: "aui-sr" }, word(key));

  const rows = (Array.isArray(props.changes) ? props.changes : []).flatMap((c) => {
    if (!c || typeof c.label !== "string") return [];
    const from = say(c.from, c), to = say(c.to, c);
    if (from === to) return [];
    const kind = !to ? "removed" : !from ? "added" : "changed";
    const values: Child[] = kind === "removed" ? [h("del", {}, sr("was"), from), h("span", { class: "aui-changes__tag", "data-tone": "error" }, Icon("x", 11), word("removed"))]
      : kind === "added" ? [h("span", { class: "aui-changes__tag" }, Icon("plus", 11), word("added")), h("ins", {}, to)]
      : [h("del", {}, sr("from"), from), Icon("arrowRight", 14), h("ins", {}, sr("to"), to)];
    return [h("li", { class: "aui-changes__row", "data-change": kind },
      h("span", { class: "aui-changes__label" }, c.label), h("span", { class: "aui-changes__values aui-num" }, values))];
  });
  // list-style: none takes the list away from Safari's screen reader; the role gives it back.
  return h("ul", { class: ["aui-changes", props.className], role: "list", "aria-label": props.label ?? word("changes"), hidden: !rows.length }, rows);
}
