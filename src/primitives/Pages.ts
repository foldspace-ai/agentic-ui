import { h, patch, type Child } from "../core/dom.ts";
import { Pager } from "./Pager.ts";
import { words, type Words } from "./words.ts";

// Written out, not spread from the pager's: a bundler can't drop a spread, and every app would carry these words.
export const PAGES_LABELS = {
  /** Which rows show. {from} {to} {total} */
  range: "{from}–{to} of {total}",
  previous: "Previous page",
  next: "Next page",
  /** Rows past the maximum, which no page brings. {count} */
  notShown: "and {count} more",
};

/** Rows on a page where the app doesn't say. */
export const PAGE_ROWS = 5;
/** The most rows an app can ask for on a page. */
export const MAX_PAGE_ROWS = 15;

export interface PagesProps {
  /** Draws rows `from` up to (not including) `to`, in the list, table or grid they belong in. Give each row a key. */
  rows(from: number, to: number): Child;
  /** How many rows there are on all pages. */
  total: number;
  /** What the rows are ("Materials"), for a screen reader. */
  label: string;
  /** Rows on a page: 1 to 15. Default 5. */
  size?: number;
  /** Everything shows and there is no pager: where there is room for it. */
  all?: boolean;
  /** The page that shows, from 1. Pass it, with onPage, in a component that draws again; without it the part keeps it itself. */
  page?: number;
  onPage?(page: number): void;
  /** How many rows there are past the maximum: "and 12 more". */
  notShown?: number;
  /** One small control for the list: on the pager's line, and on the same line without a pager. */
  foot?: Child;
  /** Kept by the component between draws: the height of a full page, so a short page or a search with few rows doesn't move what is under the list. */
  hold?: { height?: number };
  locale?: string;
  labels?: Words<typeof PAGES_LABELS>;
  className?: string;
}

const whole = (n: number | undefined) => (Number.isFinite(n) ? Math.max(0, Math.floor(n!)) : 0);

/** Rows on a page: what the app asked for, within 1 to 15. */
export const pageRows = (size: unknown): number => (typeof size === "number" && Number.isFinite(size) && size >= 1 ? Math.min(MAX_PAGE_ROWS, Math.floor(size)) : PAGE_ROWS);
/** How many pages a list has: a second page that would bring one row is not worth its place. */
export const pagesOf = (total: number, size: number): number => (total <= size + 1 ? 1 : Math.ceil(total / size));

/** The list each kept height was read from. */
const live = /* @__PURE__ */ new WeakMap<object, HTMLElement>();

/** The holds whose card the user has pressed, typed or keyed in, and each watched root's hold. */
const used = /* @__PURE__ */ new WeakSet<object>();
const watched = /* @__PURE__ */ new WeakMap<ParentNode, object>();
/** The full page that is on the screen, measured again before the next draw: the card may be narrower than it was. */
function measure(hold: { height?: number }): void {
  const shown = live.get(hold);
  if (!shown?.isConnected || !shown.hasAttribute("data-full")) return;
  const kept = shown.style.minHeight;
  shown.style.minHeight = "";
  const tall = shown.offsetHeight;
  shown.style.minHeight = kept;
  if (tall) hold.height = tall;
}

/** A long list a page at a time: five rows, "1–5 of 12" and the arrows. Nothing scrolls in itself, and the card keeps its height. */
export function Pages(props: PagesProps): HTMLElement {
  const word = words(PAGES_LABELS, props.labels);
  const total = whole(props.total), rest = whole(props.notShown), size = pageRows(props.size);
  const pages = props.all ? 1 : pagesOf(total, size);
  const hold = props.hold ?? {};
  // Until the user is in the card it may still find its size (a server page coming alive, its fonts): no height is kept.
  const keep = used.has(hold);
  if (keep) measure(hold);

  const inside = (page: number): Child[] => {
    const from = pages > 1 ? (page - 1) * size : 0, to = pages > 1 ? Math.min(total, page * size) : total;
    const full = pages > 1 && to - from >= size;
    const list = h("div", { class: "aui-pages__list", "data-full": full && "", style: (keep || used.has(hold)) && hold.height ? { minHeight: `${hold.height}px` } : null }, props.rows(from, to));
    return [
      list,
      rest > 0 && h("p", { class: "aui-pages__rest" }, word("notShown", { count: rest })),
      pages > 1 && Pager({
        className: "aui-pages__pager", label: props.label, page, size, total, locale: props.locale, middle: props.foot,
        labels: { range: (p) => word("range", p), previous: () => word("previous"), next: () => word("next") },
        onPage: (to) => {
          if (props.page === undefined) {
            used.add(hold);
            measure(hold);
            patch(root, inside(to));
            keepPageHeight(root, hold);
          }
          props.onPage?.(to);
        },
      }),
      pages < 2 && props.foot && h("div", { class: "aui-pages__pager aui-pages__foot" }, props.foot),
    ];
  };
  const root = h("div", { class: ["aui-pages", props.className] }, inside(Math.min(pages, Math.max(1, whole(props.page) || 1))));
  if (props.page === undefined) keepPageHeight(root, hold, true);
  return root;
}

/**
 * Call after drawing a component that passes `hold`: reads the height of a full page from the page and keeps it, so the
 * next draw (a short last page, a search with two rows) is as tall. Without a layout (a server, a test) it does nothing.
 */
export function keepPageHeight(root: ParentNode, hold: { height?: number }, later = false): void {
  if (!watched.has(root)) {
    const start = () => { const now = watched.get(root); if (now) used.add(now); };
    for (const type of ["pointerdown", "keydown", "input"]) root.addEventListener(type, start, true);
  }
  watched.set(root, hold);
  const read = () => {
    const list = root.querySelector<HTMLElement>(".aui-pages__list");
    if (list) live.set(hold, list);
    // Not before the user is in the card: nothing is kept until then, and reading a height forces a layout while the card
    // may still be finding its width (Safari then keeps the rows wrapped for the old width).
    if (!list?.hasAttribute("data-full") || !used.has(hold)) return;
    const tall = list.offsetHeight;
    if (tall > (hold.height ?? 0)) hold.height = tall;
  };
  // Not on the page yet (a part drawn by itself): once it is.
  if (later && typeof requestAnimationFrame === "function") requestAnimationFrame(read); else read();
}

/** What a card keeps between draws: the user's page (from 1) and the height of a full one. */
export interface PageState { page: number; hold: { height?: number } }
const states = /* @__PURE__ */ new WeakMap<Element, PageState>();
/** The page state of the card drawn in `root`. It stays when the data or the size changes. */
export function pageState(root: Element): PageState {
  let state = states.get(root);
  if (!state) states.set(root, (state = { page: 1, hold: {} }));
  return state;
}
