// SearchField: the box over a list that filters it as the user types.
import { describe, expect, it, vi } from "vitest";
import { patch } from "../../src/core/dom.ts";
import { SearchField, type SearchFieldProps } from "../../src/primitives/SearchField.ts";
import { click } from "./helpers.ts";

const show = (props: Partial<SearchFieldProps> = {}) => {
  const box = document.body.appendChild(document.createElement("div"));
  const draw = (more: Partial<SearchFieldProps> = {}) => patch(box, SearchField({ label: "Search 9 items", ...props, ...more }));
  draw();
  return { box, draw, input: box.querySelector("input")!, clear: () => box.querySelector("button")! };
};
const type = (input: HTMLInputElement, value: string) => { input.value = value; input.dispatchEvent(new Event("input", { bubbles: true })); };
const press = (el: Element, key: string) => { const e = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }); el.dispatchEvent(e); return e; };

describe("SearchField", () => {
  it("is a search box with a name, and shows the name until something is typed", () => {
    const { input, box } = show();
    expect([input.type, input.getAttribute("aria-label"), input.placeholder]).toEqual(["search", "Search 9 items", "Search 9 items"]);
    expect(input.getAttribute("autocomplete")).toBe("off");
    expect(box.querySelector("svg")!.getAttribute("aria-hidden")).toBe("true");
    expect(show({ placeholder: "Name or email" }).input.placeholder).toBe("Name or email");
  });

  it("gives each change, also an emptied one", () => {
    const onInput = vi.fn();
    const { input } = show({ onInput });
    type(input, "rid");
    type(input, "");
    expect(onInput.mock.calls.map((c) => c[0])).toEqual(["rid", ""]);
  });

  it("Clear empties it once, tells the app and leaves the focus in the field", () => {
    const onInput = vi.fn();
    const { input, clear } = show({ value: "ridge", onInput });
    expect(clear().getAttribute("aria-label")).toBe("Clear the search");
    click(clear());
    expect(input.value).toBe("");
    expect(document.activeElement).toBe(input);
    expect(onInput.mock.calls.map((c) => c[0])).toEqual([""]);
  });

  it("Escape clears a search and goes no further; in an empty one it is the page's", () => {
    const outside = vi.fn(), onInput = vi.fn();
    document.body.addEventListener("keydown", outside, { once: false });
    const { input } = show({ value: "ridge", onInput });
    expect(press(input, "Escape").defaultPrevented).toBe(true);
    expect([input.value, onInput.mock.calls.length, outside.mock.calls.length]).toEqual(["", 1, 0]);
    expect(press(input, "Escape").defaultPrevented).toBe(false);
    expect([onInput.mock.calls.length, outside.mock.calls.length]).toEqual([1, 1]);
    document.body.removeEventListener("keydown", outside);
  });

  it("a redraw keeps what is typed; the component can empty it", () => {
    const { input, draw, box } = show({ value: "" });
    type(input, "ridge");
    draw();
    expect(input.value).toBe("ridge");
    draw({ value: "ridge" });
    draw({ value: "" });
    expect(input.value).toBe("");
    expect(box.querySelector("input")).toBe(input);
  });

  it("says how many it found, only while there is a count", () => {
    const { box, draw } = show();
    const found = box.querySelector("[role=status]")!;
    expect(found.textContent).toBe("");
    draw({ found: 3, total: 9 });
    expect(found.textContent).toBe("3 of 9");
    draw({ found: 0, total: 9, labels: { found: "{found} von {total}" } });
    expect(found.textContent).toBe("0 von 9");
    draw();
    expect(found.textContent).toBe("");
  });

  it("shows an error on the field, and can be off", () => {
    const { input, box, draw } = show({ error: "The search didn't answer." });
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(box.querySelector(`#${input.getAttribute("aria-describedby")}`)!.textContent).toBe("The search didn't answer.");
    draw({ error: undefined, disabled: true });
    expect([input.hasAttribute("aria-invalid"), input.hasAttribute("aria-describedby"), input.disabled, box.querySelector("button")]).toEqual([false, false, true, null]);
  });

  it("takes more attributes and handlers for its input, next to its own", () => {
    const onkeydown = vi.fn();
    const { input } = show({ value: "x", attrs: { "aria-controls": "list", onkeydown } });
    expect(input.getAttribute("aria-controls")).toBe("list");
    press(input, "ArrowDown");
    press(input, "Escape");
    expect(onkeydown).toHaveBeenCalledTimes(2);
    expect(input.value).toBe("");
  });
});
