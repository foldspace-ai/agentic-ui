import { control } from "../core/control.ts";
import { h, patch, type Child } from "../core/dom.ts";
import { uid } from "../core/ids.ts";
import { words, type Words } from "./words.ts";

// Each on its own, for the labels of the components that have them: a bundler keeps a label that is read from an object.
export const SHOW_ALL = "Show all {total}";
export const SHOW_LESS = "Show less";
export const NOT_SHOWN = "and {count} more";

export const SHOW_MORE_LABELS = {
  /** The button while the rest is hidden. {total} */
  showAll: SHOW_ALL,
  /** The button while everything shows. */
  showLess: SHOW_LESS,
  /** Rows past the maximum, which no button brings. {count} */
  notShown: NOT_SHOWN,
};

export interface ShowMoreProps {
  /** Draws the first `count` rows, in the list, table or grid they belong in. Give each row a key: it stays as more come. */
  rows(count: number): Child;
  /** How many rows can show. */
  total: number;
  /** What the rows are ("Materials"), read out where an open list scrolls. */
  label: string;
  /** Rows shown before the button is pressed. Default 5. */
  first?: number;
  /** Everything shows and there is no button: where there is room for it. */
  all?: boolean;
  /** Whether it is open. Pass it, with onToggle, in a component that draws again; without it the part keeps it itself. */
  open?: boolean;
  onToggle?(open: boolean): void;
  /** How many rows there are past the maximum: "and 12 more". */
  notShown?: number;
  labels?: Words<typeof SHOW_MORE_LABELS>;
  className?: string;
}

const whole = (n: number | undefined) => (Number.isFinite(n) ? Math.max(0, Math.floor(n!)) : 0);

/** The first rows of a long list, then "Show all 12". Open, the list scrolls in itself, so what is under it stays in view. */
export function ShowMore(props: ShowMoreProps): HTMLElement {
  const word = words(SHOW_MORE_LABELS, props.labels);
  const id = uid("aui-more"), total = whole(props.total), rest = whole(props.notShown);
  const first = Math.min(total, Number.isFinite(props.first) ? Math.max(1, whole(props.first)) : 5);
  const button = !props.all && total > first;

  const inside = (open: boolean): Child[] => [
    h("div", {
      class: "aui-more__list", id, "data-open": button && open,
      tabindex: button && open ? "0" : null, role: button && open ? "group" : null, "aria-label": button && open ? props.label : null,
    }, props.rows(button && !open ? first : total)),
    rest > 0 && h("p", { class: "aui-more__rest" }, word("notShown", { count: rest })),
    button && h("button", {
      ...control("input", "more"),
      class: "aui-more__btn", type: "button", "aria-expanded": String(open), "aria-controls": id,
      onclick: (e: Event) => {
        // From the page, not a closure: a part that keeps this itself has drawn itself again since.
        const btn = e.currentTarget as HTMLElement, next = btn.getAttribute("aria-expanded") !== "true";
        if (props.open === undefined) patch(btn.parentElement!, inside(next));
        props.onToggle?.(next);
      },
    }, open ? word("showLess") : word("showAll", { total })),
  ];
  return h("div", { class: ["aui-more", props.className] }, inside(!!props.open));
}
