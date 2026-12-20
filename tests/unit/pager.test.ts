// Pager: "11–20 of 143" and the buttons to the page before and after.
import { describe, expect, it, vi } from "vitest";
import { patch } from "../../src/core/dom.ts";
import { Pager, type PagerProps } from "../../src/primitives/Pager.ts";
import { click } from "./helpers.ts";

const show = (props: Partial<PagerProps> = {}) => {
  const box = document.body.appendChild(document.createElement("div"));
  const onPage = vi.fn();
  const draw = (more: Partial<PagerProps> = {}) => patch(box, Pager({ label: "Invoices", page: 1, size: 10, total: 143, onPage, ...props, ...more }));
  draw();
  const button = (name: string) => box.querySelector<HTMLElement>(`button[aria-label="${name}"]`)!;
  return { box, draw, onPage, back: () => button("Previous page"), on: () => button("Next page"), range: () => box.querySelector("[role=status]")!.textContent };
};

describe("Pager", () => {
  it("is a named group that says which rows show", () => {
    const { box, range } = show({ page: 2 });
    expect([box.querySelector("[role=group]")!.getAttribute("aria-label"), range()]).toEqual(["Invoices", "11–20 of 143"]);
  });

  it("the buttons ask for the page before and after; at an end the button stays, and does nothing", () => {
    const { back, on, onPage, draw, range } = show();
    expect([back().getAttribute("aria-disabled"), on().getAttribute("aria-disabled")]).toEqual(["true", null]);
    click(back());
    on().focus();
    click(on());
    draw({ page: 2 });
    click(on());
    draw({ page: 15 });
    expect([range(), on().getAttribute("aria-disabled"), document.activeElement === on()]).toEqual(["141–143 of 143", "true", true]);
    click(on());
    click(back());
    expect(onPage.mock.calls.flat()).toEqual([2, 3, 14]);
  });

  it("alone it turns by itself, and the focus stays; what draws it again decides", () => {
    const { on, range, onPage, draw } = show({ page: 14 });
    on().focus();
    click(on());
    expect([range(), document.activeElement === on(), on().getAttribute("aria-disabled")]).toEqual(["141–143 of 143", true, "true"]);
    draw({ page: 14 });
    click(on());
    expect([range(), onPage.mock.calls.flat()]).toEqual(["141–143 of 143", [15, 15]]);
  });

  it("on one page it says the range and has no buttons; with nothing it isn't there", () => {
    const one = show({ total: 7 });
    expect([one.range(), one.box.querySelectorAll("button").length]).toEqual(["1–7 of 7", 0]);
    expect(show({ total: 0 }).box.querySelector(".aui-pager")!.hasAttribute("hidden")).toBe(true);
  });

  it("a page past the end is the last one, and bad numbers never throw", () => {
    expect(show({ page: 99 }).range()).toBe("141–143 of 143");
    expect(show({ page: -3 }).range()).toBe("1–10 of 143");
    expect(show({ page: NaN, size: 0, total: 3.7 }).range()).toBe("1–3 of 3");
    expect(show({ total: "many" as never }).box.querySelector(".aui-pager")!.hasAttribute("hidden")).toBe(true);
  });

  it("while a page loads, no button asks for another", () => {
    const { on, onPage, box } = show({ busy: true });
    click(on());
    expect([onPage.mock.calls.length, box.querySelector("[role=group]")!.getAttribute("aria-busy"), on().getAttribute("aria-disabled")]).toEqual([0, "true", "true"]);
  });

  it("numbers are in the locale, words from labels", () => {
    const { range } = show({ page: 200, total: 12345, locale: "de-DE", labels: { range: "{from} bis {to} von {total}" } });
    expect(range()).toBe("1.991 bis 2.000 von 12.345");
    expect(show({ locale: "not a locale" }).range()).toContain("143");
  });
});
