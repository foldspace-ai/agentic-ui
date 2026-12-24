// Pages: a long list a page at a time. Nothing scrolls in the card, and nothing is dropped without saying so.
import { describe, expect, it, vi } from "vitest";
import { h, patch, type Child } from "../../src/core/dom.ts";
import { Pages, keepPageHeight, type PagesProps } from "../../src/primitives/Pages.ts";
import { click } from "./helpers.ts";

const NAMES = Array.from({ length: 12 }, (_, i) => `Row ${i + 1}`);
const rows = (from: number, to: number): Child => h("ul", {}, NAMES.slice(from, to).map((n) => h("li", { key: n }, n)));
const show = (props: Partial<PagesProps> = {}) => {
  const box = document.body.appendChild(document.createElement("div"));
  const draw = (more: Partial<PagesProps> = {}) => patch(box, Pages({ label: "Materials", total: 12, rows, ...props, ...more }));
  draw();
  return {
    box, draw, names: () => [...box.querySelectorAll("li")].map((li) => li.textContent),
    next: () => box.querySelector<HTMLElement>(".aui-pager__next")!, range: () => box.querySelector("[role=status]")?.textContent,
    list: () => box.querySelector<HTMLElement>(".aui-pages__list")!,
  };
};

describe("Pages", () => {
  it("draws five rows, says which ones, and has no \"Show all\"", () => {
    const { names, range, box } = show();
    expect(names()).toEqual(NAMES.slice(0, 5));
    expect(range()).toBe("1–5 of 12");
    expect(box.textContent).not.toMatch(/show all|show less/i);
  });

  it("nothing in it scrolls: the list has no tabindex and no scroll box of its own", () => {
    const { list } = show();
    expect([list().hasAttribute("tabindex"), list().hasAttribute("data-open")]).toEqual([false, false]);
  });

  it("turns the page by itself, with the focus still on the arrow, and tells the app", () => {
    const onPage = vi.fn();
    const { names, next, range } = show({ onPage });
    next().focus();
    click(next());
    expect([names(), range(), document.activeElement === next()]).toEqual([NAMES.slice(5, 10), "6–10 of 12", true]);
    click(next());
    expect([names(), range(), onPage.mock.calls.flat()]).toEqual([NAMES.slice(10), "11–12 of 12", [2, 3]]);
  });

  it("a component that draws again passes the page", () => {
    const { draw, names } = show({ page: 2 });
    expect(names()).toEqual(NAMES.slice(5, 10));
    draw({ page: 9 });
    expect(names()).toEqual(NAMES.slice(10));
  });

  it("an app can ask for up to 15 rows on a page, and no fewer than 1", () => {
    expect(show({ size: 8 }).names()).toHaveLength(8);
    expect(show({ size: 40, total: 12 }).names()).toHaveLength(12);
    const many = Array.from({ length: 40 }, (_, i) => h("li", {}, `${i}`));
    const big = show({ size: 40, total: 40, rows: (a, b) => h("ul", {}, many.slice(a, b)) });
    expect([big.names().length, big.range()]).toEqual([15, "1–15 of 40"]);
    expect(show({ size: 0 }).names()).toHaveLength(5);
  });

  it("a list that fits on one page has no pager; one row past the page is not worth a second page", () => {
    const short = show({ total: 5 });
    expect([short.names().length, short.box.querySelector(".aui-pager")]).toEqual([5, null]);
    const six = show({ total: 6 });
    expect([six.names().length, six.box.querySelector(".aui-pager")]).toEqual([6, null]);
  });

  it("where there is room, everything shows", () => {
    const { names, box } = show({ all: true });
    expect([names().length, box.querySelector(".aui-pager")]).toEqual([12, null]);
  });

  it("rows past the maximum are counted, never silently dropped", () => {
    expect(show({ notShown: 30 }).box.querySelector(".aui-pages__rest")!.textContent).toBe("and 30 more");
    expect(show().box.querySelector(".aui-pages__rest")).toBeNull();
  });

  it("keeps the height of a full page once it was measured, so a short page doesn't move what is under it", () => {
    const hold = { height: 240 };
    const { box, list, draw } = show({ hold, page: 1 });
    keepPageHeight(box, hold);
    box.dispatchEvent(new Event("pointerdown", { bubbles: true })); // the user is in it
    draw({ page: 3 });
    expect(list().style.minHeight).toBe("240px");
    draw({ page: 1 });
    expect(list().style.minHeight).toBe("240px");
  });

  it("until the user is in the card no height is kept: a page measured while a server page comes alive doesn't hold the list", () => {
    const tall = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get");
    try {
      const hold: { height?: number } = {};
      const { box, list, draw } = show({ hold, page: 1 });
      tall.mockReturnValue(516); // not settled yet
      keepPageHeight(box, hold);
      draw({ page: 1 });
      keepPageHeight(box, hold);
      expect(list().style.minHeight).toBe("");
      // And nothing was measured: asking for a height there makes Safari lay the rows out for a width that is about to change, and keep it.
      expect(tall).not.toHaveBeenCalled();
      tall.mockReturnValue(423); // settled
      box.dispatchEvent(new Event("input", { bubbles: true }));
      draw({ page: 3 });
      expect(list().style.minHeight).toBe("423px");
    } finally { tall.mockRestore(); }
  });

  it("the card got narrower and its rows taller: the full page is measured again before the next one is drawn", () => {
    const tall = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get");
    try {
      const hold: { height?: number } = {};
      const { box, list, draw } = show({ hold, page: 1 });
      tall.mockReturnValue(205);
      keepPageHeight(box, hold);
      box.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true })); // the user is in it
      keepPageHeight(box, hold);
      expect(hold.height).toBe(205);
      tall.mockReturnValue(289); // the same page, in a narrower card
      draw({ page: 3 });
      expect(list().style.minHeight).toBe("289px");
    } finally { tall.mockRestore(); }
  });
});
