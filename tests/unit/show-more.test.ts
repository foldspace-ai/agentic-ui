// ShowMore: the first rows of a long list, then "Show all 12". Nothing is dropped without saying so.
import { describe, expect, it, vi } from "vitest";
import { h, patch, type Child } from "../../src/core/dom.ts";
import { ShowMore, type ShowMoreProps } from "../../src/primitives/ShowMore.ts";
import { click } from "./helpers.ts";

const NAMES = Array.from({ length: 12 }, (_, i) => `Row ${i + 1}`);
const rows = (count: number): Child => h("ul", {}, NAMES.slice(0, count).map((n) => h("li", { key: n }, n)));
const show = (props: Partial<ShowMoreProps> = {}) => {
  const box = document.body.appendChild(document.createElement("div"));
  box.append(ShowMore({ label: "Materials", total: 12, rows, ...props }));
  return { box, count: () => box.querySelectorAll("li").length, button: () => box.querySelector("button"), list: () => box.querySelector<HTMLElement>(".aui-more__list")! };
};

describe("ShowMore", () => {
  it("draws only the first five rows, and the button says how many there are", () => {
    const { count, button, list } = show();
    expect(count()).toBe(5);
    expect(button()!.textContent).toBe("Show all 12");
    expect(button()!.getAttribute("aria-expanded")).toBe("false");
    expect(button()!.getAttribute("aria-controls")).toBe(list().id);
    expect(list().hasAttribute("tabindex")).toBe(false);
  });

  it("opens and closes by itself, with the focus still on the button, and tells the app", () => {
    const onToggle = vi.fn();
    const { count, button, list } = show({ first: 3, onToggle });
    const pressed = button()!;
    pressed.focus();
    click(pressed);
    expect(count()).toBe(12);
    expect(button()).toBe(pressed);
    expect(document.activeElement).toBe(pressed);
    expect(pressed.textContent).toBe("Show less");
    expect(pressed.getAttribute("aria-expanded")).toBe("true");
    expect(pressed.getAttribute("aria-controls")).toBe(list().id);
    // It scrolls in itself: a keyboard can reach it, and a screen reader says what it is.
    expect(list().getAttribute("tabindex")).toBe("0");
    expect(list().getAttribute("role")).toBe("group");
    expect(list().getAttribute("aria-label")).toBe("Materials");
    click(pressed);
    expect(count()).toBe(3);
    expect(onToggle.mock.calls).toEqual([[true], [false]]);
  });

  it("with open given, only asks: the component draws it again", () => {
    const box = document.body.appendChild(document.createElement("div"));
    let open = false;
    const draw = () => patch(box, ShowMore({ label: "Materials", total: 12, rows, open, onToggle: (o) => { open = o; } }));
    draw();
    const pressed = box.querySelector("button")!;
    const first = box.querySelector("li");
    click(pressed);
    expect(box.querySelectorAll("li")).toHaveLength(5);
    draw();
    expect(box.querySelectorAll("li")).toHaveLength(12);
    expect(box.querySelector("li")).toBe(first);
    expect(box.querySelector("button")).toBe(pressed);
  });

  it("needs no button when all rows show", () => {
    expect(show({ total: 5 }).button()).toBeNull();
    const all = show({ all: true });
    expect(all.button()).toBeNull();
    expect(all.count()).toBe(12);
    expect(all.list().hasAttribute("tabindex")).toBe(false);
  });

  it("says how many rows past the maximum are not there", () => {
    expect(show({ notShown: 12 }).box.querySelector(".aui-more__rest")!.textContent).toBe("and 12 more");
    expect(show({ all: true, notShown: 1 }).box.textContent).toContain("and 1 more");
    for (const notShown of [0, -2, Number.NaN]) expect(show({ notShown }).box.querySelector(".aui-more__rest")).toBeNull();
  });

  it("takes its words from labels, also as functions", () => {
    const { button, box } = show({ notShown: 3, labels: { showAll: ({ total }) => `Alle ${total} anzeigen`, showLess: "Weniger", notShown: "und {count} weitere" } });
    expect(button()!.textContent).toBe("Alle 12 anzeigen");
    expect(box.textContent).toContain("und 3 weitere");
    click(button());
    expect(button()!.textContent).toBe("Weniger");
  });

  it("bad numbers never throw", () => {
    expect(show({ total: Number.NaN }).count()).toBe(0);
    expect(show({ total: -1 }).count()).toBe(0);
    expect(show({ first: Number.NaN }).count()).toBe(5);
    expect(show({ first: 0 }).count()).toBe(1);
  });
});
