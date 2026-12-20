// Tabs: one of a few views, by click and by arrow keys.
import { describe, expect, it, vi } from "vitest";
import { h, patch } from "../../src/core/dom.ts";
import { Tabs, type TabsProps } from "../../src/primitives/Tabs.ts";
import { click } from "./helpers.ts";

const TABS = [
  { id: "all", label: "All", count: 12 }, { id: "open", label: "Open", count: 1200 }, { id: "late", label: "Late", disabled: true }, { id: "done", label: "Done" },
];
const show = (props: Partial<TabsProps> = {}, dir = "ltr") => {
  const box = document.body.appendChild(document.createElement("div"));
  box.dir = dir;
  box.style.direction = dir;
  const onSelect = vi.fn();
  const draw = (more: Partial<TabsProps> = {}) => patch(box, Tabs({ label: "Invoices", tabs: TABS, onSelect, ...props, ...more }));
  draw();
  const tabs = () => [...box.querySelectorAll<HTMLElement>("[role=tab]")];
  return {
    box, draw, onSelect, tabs,
    on: () => tabs().filter((t) => t.getAttribute("aria-selected") === "true").map((t) => t.dataset.id),
    stops: () => tabs().filter((t) => t.tabIndex === 0).map((t) => t.dataset.id),
    key: (name: string, more: KeyboardEventInit = {}) => {
      const e = new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...more });
      document.activeElement!.dispatchEvent(e);
      return e.defaultPrevented;
    },
  };
};

describe("Tabs", () => {
  it("is a named tab list with one selected tab, the only one Tab stops at", () => {
    const { box, tabs, on, stops } = show({ selected: "open" });
    expect(box.querySelector("[role=tablist]")!.getAttribute("aria-label")).toBe("Invoices");
    expect(tabs().map((t) => t.textContent)).toEqual(["All12", "Open1,200", "Late", "Done"]);
    expect([on(), stops()]).toEqual([["open"], ["open"]]);
    expect(tabs()[2]!.getAttribute("aria-disabled")).toBe("true");
  });

  it("without a choice, or with one it doesn't know or that is off, the first that can be picked is on", () => {
    expect(show().on()).toEqual(["all"]);
    expect(show({ selected: "nope" }).on()).toEqual(["all"]);
    expect(show({ selected: "late" }).on()).toEqual(["all"]);
    expect(show({ tabs: [TABS[2]!, TABS[3]!] }).on()).toEqual(["done"]);
  });

  it("a click picks once; the one that is on and one that is off do nothing", () => {
    const { tabs, on, stops, onSelect } = show();
    click(tabs()[3]);
    expect([on(), stops()]).toEqual([["done"], ["done"]]);
    click(tabs()[3]);
    click(tabs()[2]);
    expect(onSelect.mock.calls).toEqual([["done"]]);
  });

  it("arrows, Home and End move over the ones that can be picked, and go round", () => {
    const { tabs, on, key, onSelect } = show();
    tabs()[0]!.focus();
    expect(key("ArrowRight")).toBe(true);
    key("ArrowRight");
    expect([on(), (document.activeElement as HTMLElement).dataset.id]).toEqual([["done"], "done"]);
    key("ArrowRight"); key("ArrowLeft"); key("Home"); key("End");
    expect(onSelect.mock.calls.flat()).toEqual(["open", "done", "all", "done", "all", "done"]);
    expect([key("ArrowDown"), key("a"), key("ArrowLeft", { altKey: true }), key("ArrowLeft", { metaKey: true })]).toEqual([false, false, false, false]);
  });

  it("right to left, the left arrow goes on", () => {
    const { tabs, on, key } = show({}, "rtl");
    tabs()[0]!.focus();
    key("ArrowLeft");
    expect(on()).toEqual(["open"]);
    key("ArrowRight");
    expect(on()).toEqual(["all"]);
  });

  it("with panel, it draws the one of the tab that is on, named by it", () => {
    const panel = vi.fn((id: string) => h("p", {}, `Rows of ${id}`));
    const { box, tabs } = show({ panel });
    const shown = () => box.querySelector("[role=tabpanel]")!;
    expect([shown().textContent, shown().getAttribute("aria-labelledby")]).toEqual(["Rows of all", tabs()[0]!.id]);
    expect(tabs()[0]!.getAttribute("aria-controls")).toBe(shown().id);
    click(tabs()[1]);
    expect([shown().textContent, shown().getAttribute("aria-labelledby")]).toEqual(["Rows of open", tabs()[1]!.id]);
    expect(panel.mock.calls.flat()).toEqual(["all", "open"]);
  });

  it("without panel it points at nothing; controls names the app's own", () => {
    expect(show().tabs()[0]!.hasAttribute("aria-controls")).toBe(false);
    expect(show({ controls: "rows" }).tabs()[0]!.getAttribute("aria-controls")).toBe("rows");
  });

  it("a component that draws again decides: the focus stays on the tab", () => {
    const { draw, tabs, on, key } = show({ selected: "all" });
    tabs()[0]!.focus();
    key("ArrowRight");
    draw({ selected: "open" });
    expect([on(), (document.activeElement as HTMLElement).dataset.id]).toEqual([["open"], "open"]);
    draw({ selected: "all" });
    expect(on()).toEqual(["all"]);
  });

  it("bad tabs never throw; none draws nothing to pick", () => {
    expect(show({ tabs: [null, {}, { id: "a", label: "A" }, { id: "a", label: "Again" }] as never }).tabs()).toHaveLength(1);
    expect(show({ tabs: undefined as never }).tabs()).toHaveLength(0);
  });
});
