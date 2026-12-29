// Combobox: a dropdown the user can search. Where its list lands on the page is in tests/e2e/combobox.spec.ts.
import { afterEach, describe, expect, it, vi } from "vitest";
import { patch } from "../../src/core/dom.ts";
import { Combobox, type ComboboxProps } from "../../src/primitives/Combobox.ts";
import { click } from "./helpers.ts";

const PEOPLE = [
  { value: "dana", label: "Dana Ortiz", hint: "Finance" }, { value: "marcus", label: "Marcus Reed", hint: "Legal" },
  { value: "zoe", label: "Zoë Adams", hint: "Finance" }, { value: "tom", label: "Tom Alvarez", disabled: true }, { value: "adam", label: "Adam Fox" },
];
const key = (el: Element, name: string, more: KeyboardEventInit = {}) => {
  const e = new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...more });
  el.dispatchEvent(e);
  return e;
};
const show = (props: Partial<ComboboxProps> = {}) => {
  const box = document.body.appendChild(document.createElement("div"));
  const onChange = vi.fn();
  const draw = (more: Partial<ComboboxProps> = {}) => patch(box, Combobox({ id: "owner", label: "Owner", options: PEOPLE, onChange, ...props, ...more }));
  draw();
  const input = box.querySelector("input")!;
  return {
    box, draw, onChange, input,
    type: (text: string) => { input.focus(); input.value = text; input.dispatchEvent(new Event("input", { bubbles: true })); },
    options: () => [...box.querySelectorAll("[role=option]")].map((o) => o.querySelector(".aui-combo__label")!.textContent),
    active: () => box.querySelector(`#${input.getAttribute("aria-activedescendant")}`)?.querySelector(".aui-combo__label")!.textContent,
    open: () => input.getAttribute("aria-expanded") === "true" && box.querySelector(".aui-combo__pop")!.hasAttribute("data-open"),
    option: (text: string) => [...box.querySelectorAll("[role=option]")].find((o) => o.textContent!.includes(text))!,
  };
};
afterEach(() => (document.activeElement as HTMLElement | null)?.blur());

describe("Combobox", () => {
  it("is a named combobox with the chosen label in it; the list is closed and not drawn", () => {
    const { input, box, options, open } = show({ value: "marcus", hint: "Who follows up", required: true });
    expect([input.getAttribute("role"), input.value, input.getAttribute("aria-autocomplete"), input.required]).toEqual(["combobox", "Marcus Reed", "list", true]);
    expect(box.querySelector("label")!.getAttribute("for")).toBe(input.id);
    expect(box.querySelector(`#${input.getAttribute("aria-describedby")}`)!.textContent).toBe("Who follows up");
    expect(box.querySelector(`#${input.getAttribute("aria-controls")}`)!.getAttribute("role")).toBe("listbox");
    expect([open(), options()]).toEqual([false, []]);
  });

  it("a click opens all of it at the chosen one; a click on another picks it", () => {
    const { input, options, active, onChange, option, open, box } = show({ value: "marcus" });
    input.focus();
    expect(open()).toBe(false);
    click(input);
    expect(open()).toBe(true);
    expect(options()).toHaveLength(5);
    expect(active()).toBe("Marcus Reed");
    expect([...box.querySelectorAll("[aria-selected=true]")].map((o) => o.textContent)).toEqual(["Marcus ReedLegal"]);
    click(option("Zoë"));
    expect([open(), input.value, document.activeElement === input]).toEqual([false, "Zoë Adams", true]);
    expect(onChange.mock.calls).toEqual([["zoe", { other: false }]]);
  });

  it("typing filters by label and hint, without accents, what starts with it first; Enter picks the first", () => {
    const { type, options, active, input, onChange } = show();
    type("ada");
    expect(options()).toEqual(["Adam Fox", "Zoë Adams"]);
    expect(active()).toBe("Adam Fox");
    type("zoe");
    expect(options()).toEqual(["Zoë Adams"]);
    type("finance or");
    expect(options()).toEqual(["Dana Ortiz"]);
    expect(key(input, "Enter").defaultPrevented).toBe(true);
    expect([input.value, onChange.mock.calls]).toEqual(["Dana Ortiz", [["dana", { other: false }]]]);
    expect(key(input, "Enter").defaultPrevented).toBe(false); // closed: the form's own Enter
  });

  it("arrows open it, move over the ones that can be picked, and go round", () => {
    const { input, active, open } = show();
    key(input, "ArrowDown");
    expect([open(), active()]).toEqual([true, "Dana Ortiz"]);
    key(input, "ArrowDown"); key(input, "ArrowDown");
    expect(active()).toBe("Zoë Adams");
    key(input, "ArrowDown");
    expect(active()).toBe("Adam Fox");
    key(input, "ArrowDown");
    expect(active()).toBe("Dana Ortiz");
    key(input, "ArrowUp");
    expect(active()).toBe("Adam Fox");
  });

  it("an option that is off can't be picked", () => {
    const { input, option, onChange, open, type } = show();
    click(input);
    expect(option("Tom").getAttribute("aria-disabled")).toBe("true");
    click(option("Tom"));
    expect([open(), onChange.mock.calls.length]).toEqual([true, 0]);
    type("tom");
    key(input, "Enter");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("Escape puts the choice back and stays in the field; only a closed one lets the page have it", () => {
    const outside = vi.fn();
    const { box, type, input, open, onChange } = show({ value: "dana" });
    box.addEventListener("keydown", outside);
    type("mar");
    expect(key(input, "Escape").defaultPrevented).toBe(true);
    expect([open(), input.value, outside.mock.calls.length, onChange.mock.calls.length]).toEqual([false, "Dana Ortiz", 0, 0]);
    key(input, "Escape");
    expect(outside).toHaveBeenCalledOnce();
  });

  it("leaving it: a whole name counts, half a name goes back, an emptied field is no choice", () => {
    const { type, input, onChange, open } = show({ value: "dana" });
    type("adam fox");
    input.blur();
    expect([open(), input.value]).toEqual([false, "Adam Fox"]);
    type("mar");
    input.blur();
    expect(input.value).toBe("Adam Fox");
    type("");
    input.blur();
    expect(onChange.mock.calls).toEqual([["adam", { other: false }], [null, { other: false }]]);
  });

  it("other: a text of the user's own, offered last and taken on Enter or on leaving", () => {
    const { type, options, input, onChange, active } = show({ other: true });
    type("dana");
    expect(options()).toEqual(["Dana Ortiz", "Use “dana”"]);
    type("Priya Raman");
    expect([options(), active()]).toEqual([["Use “Priya Raman”"], "Use “Priya Raman”"]);
    key(input, "Enter");
    type(" priya@example.com ");
    input.blur();
    type("dana ortiz");
    expect(options()).toEqual(["Dana Ortiz"]);
    input.blur();
    expect(onChange.mock.calls).toEqual([["Priya Raman", { other: true }], ["priya@example.com", { other: true }], ["dana", { other: false }]]);
    expect(show({ other: true, value: "Someone else", id: "b" }).input.value).toBe("Someone else");
    expect(show({ value: "Someone else", id: "c" }).input.value).toBe("");
  });

  it("says when nothing matches, and how many there are", () => {
    const { type, box, options } = show();
    type("xyz");
    expect(options()).toEqual([]);
    expect(box.querySelector(".aui-combo__none")!.textContent).toBe("Nothing matches “xyz”.");
    const said = box.querySelector("[role=status]")!;
    type("fin");
    expect(said.textContent).toBe("2 options");
    type("dana");
    expect(said.textContent).toBe("1 option");
  });

  it("a long list draws 50 and says the rest are a few letters away", () => {
    const options = Array.from({ length: 300 }, (_, i) => ({ value: `v${i}`, label: `Country ${i}` }));
    const { input, box, type, options: drawn } = show({ options, value: "v200" });
    click(input);
    expect(drawn()).toHaveLength(50);
    expect(drawn()).toContain("Country 200");
    expect(box.querySelector(".aui-combo__more")!.textContent).toBe("250 more. Type to find them.");
    type("country 29");
    expect(drawn()).toHaveLength(13); // 29, 290 to 299, 129, 229
    expect(box.querySelector(".aui-combo__more")).toBeNull();
  });

  it("the arrows never leave what is drawn, also past the 50th of a search", () => {
    const options = Array.from({ length: 120 }, (_, i) => ({ value: `v${i}`, label: `Country ${i}` }));
    const { input, type, active, options: drawn } = show({ options });
    type("country");
    key(input, "ArrowUp");
    expect([active(), drawn().length]).toEqual(["Country 119", 50]);
    key(input, "ArrowDown");
    expect(active()).toBe("Country 0");
    for (let i = 0; i < 60; i++) key(input, "ArrowDown");
    expect([active(), drawn().length]).toEqual(["Country 60", 50]);
  });

  it("options that go while it is open can't be picked any more", () => {
    const { input, draw, active, options, onChange, open } = show();
    key(input, "ArrowUp");
    expect(active()).toBe("Adam Fox");
    draw({ options: PEOPLE.slice(0, 2) });
    expect([options(), input.hasAttribute("aria-activedescendant")]).toEqual([["Dana Ortiz", "Marcus Reed"], false]);
    key(input, "Enter");
    expect([open(), onChange.mock.calls.length]).toEqual([true, 0]);
    key(input, "ArrowDown");
    expect(active()).toBe("Dana Ortiz");
  });

  it("a redraw of the component around it keeps it open, with what is typed and where the user is", () => {
    const { type, draw, input, box, open, active, options } = show();
    type("a");
    key(input, "ArrowDown");
    const before = [active(), options(), box.querySelector("[role=option]")];
    draw({ error: "Choose an owner." });
    expect([active(), options(), box.querySelector("[role=option]")]).toEqual(before);
    expect([open(), input.value, input.getAttribute("aria-invalid"), document.activeElement === input]).toEqual([true, "a", "true", true]);
    draw({ value: "tom", error: undefined });
    key(input, "Escape");
    expect(input.value).toBe("Tom Alvarez");
  });

  it("keys while a word is being composed are the input method's", () => {
    const { type, input, onChange, open } = show();
    type("dana");
    key(input, "Enter", { isComposing: true });
    expect([open(), onChange.mock.calls.length]).toEqual([true, 0]);
  });

  it("bare: only the control, named by the label; its own handlers run when the list doesn't need the key", () => {
    const onkeydown = vi.fn();
    const { box, input } = show({ bare: true, attrs: { "aria-describedby": "hint", onkeydown } });
    expect([box.querySelector("label"), input.getAttribute("aria-label"), input.getAttribute("aria-describedby")]).toEqual([null, "Owner", "hint"]);
    key(input, "Enter");
    key(input, "ArrowDown");
    key(input, "Enter");
    expect(onkeydown).toHaveBeenCalledOnce();
  });

  it("off, it doesn't open; bad options and values never throw", () => {
    const { input, open } = show({ disabled: true });
    click(input);
    expect([input.disabled, open()]).toEqual([true, false]);
    const bad = show({ id: "bad", options: [null, {}, { value: 3 }, { value: "x", label: "X" }, { value: "x", label: "Again" }] as never, value: 7 as never });
    click(bad.input);
    expect([bad.input.value, bad.options()]).toEqual(["", ["X"]]);
  });

  it("takes its words from labels", () => {
    const { type, box } = show({ labels: { none: "Keine Treffer für {query}" } });
    type("xyz");
    expect(box.querySelector(".aui-combo__none")!.textContent).toBe("Keine Treffer für xyz");
  });
});

describe("Combobox: a script gives it a value", () => {
  it.each([["the value", "b"], ["the name", "Beta"]])("%s, with an input and a change event, is a choice", (_, text) => {
    const onChange = vi.fn();
    const el = Combobox({ label: "L", options: [{ value: "a", label: "Alpha" }, { value: "b", label: "Beta" }], onChange });
    document.body.append(el);
    const input = el.querySelector("input")!;
    input.value = text;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
    expect(onChange.mock.calls).toEqual([["b", { other: false }]]);
    expect(input.value).toBe("Beta");
  });
});
