import { control } from "../core/control.ts";
import { createFormat } from "../core/format.ts";
import { h, patch, type Child } from "../core/dom.ts";
import { Icon } from "./Icon.ts";
import { words, type Words } from "./words.ts";

export const PAGER_LABELS = {
  /** Which rows show. {from} {to} {total} */
  range: "{from}–{to} of {total}",
  previous: "Previous page",
  next: "Next page",
};

export interface PagerProps {
  /** What is paged, for a screen reader ("Invoices"). */
  label: string;
  /** The page that shows, from 1. */
  page: number;
  /** Rows on a page. Default 10. */
  size?: number;
  /** Rows on all pages. */
  total: number;
  onPage?(page: number): void;
  /** The next page is loading: no other can be asked for. */
  busy?: boolean;
  /** Between the range and the arrows: one small control for the list. */
  middle?: Child;
  locale?: string;
  labels?: Words<typeof PAGER_LABELS>;
  className?: string;
}

const whole = (n: unknown, least: number, otherwise: number) => (typeof n === "number" && Number.isFinite(n) && n >= least ? Math.floor(n) : otherwise);

/** "11–20 of 143" and the buttons to the page before and after. One page has no buttons; no rows, no pager. */
export function Pager(props: PagerProps): HTMLElement {
  const { label, onPage, busy, locale, className } = props;
  const word = words(PAGER_LABELS, props.labels), format = createFormat(locale!);
  const total = whole(props.total, 0, 0), size = whole(props.size, 1, 10), pages = Math.max(1, Math.ceil(total / size));

  const inside = (page: number): Child[] => {
    const turn = (step: 1 | -1, name: "previous" | "next") => {
      const off = busy || page + step < 1 || page + step > pages;
      return h("button", {
        ...control("input", step < 0 ? "page-prev" : "page-next"),
        class: ["aui-btn aui-btn--ghost aui-pager__turn", step > 0 && "aui-pager__next"], type: "button", "aria-label": word(name), title: word(name),
        "aria-disabled": off ? "true" : null, // not disabled: the last page would take the focus away
        onclick: (e: Event) => {
          if (off) return;
          patch((e.currentTarget as HTMLElement).closest(".aui-pager")!, inside(page + step));
          onPage?.(page + step);
        },
      }, Icon(step < 0 ? "left" : "right", 16));
    };
    const from = format.number((page - 1) * size + 1), to = format.number(Math.min(total, page * size));
    return [
      h("span", { class: "aui-pager__range aui-num", role: "status" }, total > 0 && word("range", { from, to, total: format.number(total) })),
      props.middle,
      pages > 1 && h("span", { class: "aui-pager__turns" }, turn(-1, "previous"), turn(1, "next")),
    ];
  };
  return h("div", { class: ["aui-pager", className], role: "group", "aria-label": label, "aria-busy": busy ? "true" : null, hidden: !total }, inside(Math.min(pages, whole(props.page, 1, 1))));
}
