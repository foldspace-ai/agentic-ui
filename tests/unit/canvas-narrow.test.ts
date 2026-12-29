// The 7 canvases are for desktop. Where one has no room (size "compact") it is one small box: its title and "Open on a
// computer". What the user wrote waits there until there is room again. Its Card is an optional box for a chat.
import { describe, expect, it, vi } from "vitest";
import * as lib from "../../src/index.ts";
import type { Component, ScreenState } from "../../src/index.ts";
import { fixtures } from "../../src/testing/index.ts";
import { click, tick } from "./helpers.ts";

interface Handle { update(p: object): void; screen(): ScreenState; destroy(): void }
type Canvas = Component<any> & { Card: Component<any> };
const NAMES = ["OnboardingCanvas", "ReportCanvas", "ArticleCanvas", "FormCanvas", "TableCanvas", "CodeCanvas", "CustomCanvas"] as const;
const still = { theme: { motion: "none" as const }, locale: "en-US" };
const host = () => document.body.appendChild(document.createElement("div"));
const dataOf = (name: (typeof NAMES)[number]) => {
  const { data, defaultData } = fixtures[name].default as { data?: object; defaultData?: object };
  return structuredClone(data ?? defaultData) as { title: string };
};
const mount = (C: Component<any>, props: object) => {
  const el = host();
  return { el, handle: C.mount(el, { ...still, ...props }) as Handle, root: el.firstElementChild as HTMLElement };
};
const controls = (el: Element) => el.querySelectorAll("button, input, textarea, select, a, ul, ol, dl, table, [contenteditable], [role=progressbar]").length;

it("every canvas is here", () => {
  expect(Object.values(lib).filter((x) => (x as Canvas)?.def?.kind === "canvas").map((x) => (x as Canvas).name).sort()).toEqual([...NAMES].sort());
});

describe.each(NAMES)("%s", (name) => {
  const C = lib[name] as unknown as Canvas;

  it("with no room: its title and \"Open on a computer\", and nothing else", () => {
    const data = dataOf(name), { el, root } = mount(C, { defaultData: data, size: "compact" });
    expect(root.querySelector("h3")!.textContent).toBe(data.title);
    expect(root.textContent).toBe(`${data.title}Open on a computer`);
    expect(root.children).toHaveLength(1);
    expect(controls(el)).toBe(0);
  });

  it("isn't counted as shown, until there is room for the canvas; then once", async () => {
    const events: string[] = [], onTrack = (d: { event: string }) => events.push(d.event);
    const { handle } = mount(C, { defaultData: dataOf(name), size: "compact", onTrack });
    await tick();
    expect(events).toEqual([]);
    handle.update({ size: "full" });
    await tick();
    handle.update({ size: "compact" });
    handle.update({ size: "full" });
    await tick();
    expect(events.filter((e) => e === "shown")).toHaveLength(1);
  });

  it("taken away while it only said that: no \"left\" either", async () => {
    const events: string[] = [], { handle } = mount(C, { defaultData: dataOf(name), size: "compact", onTrack: (d: { event: string }) => events.push(d.event) });
    await tick();
    handle.destroy();
    expect(events).toEqual([]);
  });

  it("the line is a label", () => {
    expect(mount(C, { defaultData: dataOf(name), size: "compact", labels: { onComputer: "Am Computer öffnen" } }).root.textContent).toContain("Am Computer öffnen");
  });

  it("there it ignores what opens a card", () => {
    expect(controls(mount(C, { defaultData: dataOf(name), size: "compact", open: true, onOpen() {} }).el)).toBe(0);
  });

  it("loading, empty and error still say so, and go on to the box", () => {
    const retry = vi.fn(), data = dataOf(name), { el, root, handle } = mount(C, { defaultData: data, size: "compact", state: "loading" });
    expect(root.querySelector("[role=status]")!.getAttribute("aria-busy")).toBe("true");
    expect(root.querySelector("[role=status]")!.textContent).toMatch(/Loading/);
    expect(handle.screen().phase).toBe("loading");
    handle.update({ state: { kind: "empty", title: "Nothing here" } });
    expect(root.textContent).toContain("Nothing here");
    handle.update({ state: { kind: "error", text: "No answer", retry } });
    expect(root.textContent).toContain("No answer");
    click([...el.querySelectorAll("button")].find((b) => b.textContent === "Try again")!);
    expect(retry).toHaveBeenCalledTimes(1);
    handle.update({ state: "ready" });
    expect(root.textContent).toBe(`${data.title}Open on a computer`);
  });

  it("tells the agent that the user can't see it there, and nothing about its content", () => {
    const data = dataOf(name), { handle } = mount(C, { defaultData: data, size: "compact" });
    expect(handle.screen()).toEqual({
      component: name, phase: "ready", text: `"${data.title}" needs a computer: there is no room for it here, so the user can't see its content.`,
    });
    handle.update({ size: "full" });
    expect(handle.screen().text).not.toContain("needs a computer");
  });

  it("without a title it is the line alone, or what the canvas calls itself", () => {
    const { root, handle } = mount(C, { defaultData: { ...dataOf(name), title: "" }, size: "compact" });
    expect(root.textContent).toMatch(/^(Untitled)?Open on a computer$/);
    expect([...root.querySelectorAll("h3")].every((h) => h.textContent)).toBe(true);
    expect(handle.screen().text).toMatch(/^The canvas needs a computer: /);
  });

  it("says it is for desktop only", () => {
    expect([C.def.meta.mobile, C.Card.def.meta.mobile]).toEqual(["desktop-only", "same"]);
  });

  it("its Card without onOpen: the same box, without a button; nobody is told that the user didn't open it", () => {
    const data = dataOf(name), without = mount(C.Card, { data }), opens = mount(C.Card, { data, onOpen() {} });
    const text = (el: Element, part: string) => el.querySelector(`.aui-canvas-card__${part}`)?.textContent;
    expect(without.root.children).toHaveLength(1);
    expect([text(without.el, "title"), text(without.el, "line")]).toEqual([data.title, text(opens.el, "line")]);
    expect(text(without.el, "line")).toBeTruthy();
    expect([controls(without.el), opens.el.querySelectorAll("button").length]).toEqual([0, 1]);
    const { text: said, shown } = without.handle.screen();
    expect(said).toContain(`"${data.title}"`);
    expect(said).not.toMatch(/hasn't opened|open beside/);
    expect(shown).toBeUndefined();
  });
});

describe("what the user wrote, while there is no room", () => {
  const type = (el: HTMLInputElement | HTMLTextAreaElement, value: string) => {
    el.value = value;
    el.dispatchEvent(new Event("input", { bubbles: true }));
  };
  // TableCanvas's half-typed cell is in table-canvas.test.ts.
  const FIELDS = [["FormCanvas", "[data-field] input:not([type=checkbox]):not([type=radio])"], ["ArticleCanvas", "[data-field=title]"], ["CodeCanvas", "textarea"], ["CustomCanvas", "input[data-item]:not([type=checkbox])"]] as const;

  it.each(FIELDS)("%s keeps it, shares it, and shows it again when there is room", (name, field) => {
    vi.useFakeTimers();
    try {
      const onDataChange = vi.fn(), { el, handle } = mount(lib[name] as Canvas, { defaultData: dataOf(name), size: "full", onDataChange });
      const input = () => el.querySelector<HTMLInputElement>(field)!;
      type(input(), "Written by the user");
      handle.update({ size: "compact" });
      expect(controls(el)).toBe(0);
      vi.advanceTimersByTime(700);
      expect(JSON.stringify(onDataChange.mock.calls)).toContain("Written by the user");
      handle.update({ size: "full" });
      expect(input().value).toBe("Written by the user");
    } finally { vi.useRealTimers(); }
  });

  it("OnboardingCanvas: the step the user opened is still open", () => {
    const { el, handle } = mount(lib.OnboardingCanvas, { defaultData: dataOf("OnboardingCanvas"), size: "full" });
    const toggle = () => el.querySelector('[data-step="notify"] button')!;
    click(toggle());
    handle.update({ size: "compact" });
    handle.update({ size: "full" });
    expect(toggle().getAttribute("aria-expanded")).toBe("true");
  });
});

describe("an answer that comes while there is no room", () => {
  const timeout = () => Promise.reject(Object.assign(new Error("timeout"), { name: "TimeoutError" }));
  it("FormCanvas: the box stays, the phase is the answer's, and the form says the rest when there is room", async () => {
    const data = { title: "A form", sections: [{ id: "s", title: "S", fields: [{ id: "a", label: "A" }] }], values: { a: "x" } };
    const { el, root, handle } = mount(lib.FormCanvas, { defaultData: data, size: "full", onSubmit: timeout });
    click(el.querySelector(".aui-form-canvas__submit")!);
    handle.update({ size: "compact" });
    await vi.waitFor(() => expect(handle.screen().phase).toBe("unknown"));
    expect(root.textContent).toBe("A formOpen on a computer");
    expect(handle.screen().text).toMatch(/^"A form" needs a computer: /);
    handle.update({ size: "full" });
    expect(el.textContent).toContain("We don't know if it went through");
  });
});
