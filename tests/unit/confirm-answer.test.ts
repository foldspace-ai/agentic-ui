// Confirm's answer prop: an answer the app saved ({ confirmed }) draws the line the card showed after it. No buttons, no
// callback, no event of any kind, at mount and on update; it wins over the card's own state and over `state`.
import { afterEach, describe, expect, it, vi } from "vitest";
import { Confirm, type ConfirmProps } from "../../src/index.ts";
import { fixtures } from "../../src/components/confirm/fixtures.ts";
import { captureWarnings, click, tick } from "./helpers.ts";

const data = () => structuredClone(fixtures.default);
const DONE = "5 seats added", CANCELLED = "Cancelled. Your plan stays at 20 seats.";

/** A mounted card with every callback a spy, and every DOM event of the component collected. */
function mount(props: Partial<ConfirmProps> = {}) {
  const el = document.body.appendChild(document.createElement("div"));
  const events: string[] = [];
  for (const name of ["ready", "retry", "submit", "cancel", "track"]) {
    document.addEventListener(`aui-${name}`, (e) => {
      if (el.contains(e.target as Node) || e.target === document) events.push(name === "track" ? `track:${(e as CustomEvent).detail.event}` : name);
    });
  }
  const calls = { onReady: vi.fn(), onRetry: vi.fn(), onSubmit: vi.fn(), onCancel: vi.fn(), onTrack: vi.fn() };
  const handle = Confirm.mount(el, { data: data(), theme: { motion: "none" }, ...calls, ...props });
  return {
    el, handle, events, calls,
    q: <T extends Element = HTMLElement>(sel: string) => el.querySelector<T>(sel)!,
    phase: () => el.querySelector(".aui-confirm__card")?.getAttribute("data-phase"),
    /** Which callbacks were called (those mount() made). */
    called: () => Object.entries(calls).filter(([, f]) => f.mock.calls.length).map(([k]) => k),
  };
}
function deferred() {
  let resolve!: (v?: unknown) => void, reject!: (e: unknown) => void;
  const promise = new Promise<any>((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
}
/** What a browser does to a focused button that is turned off: the focus drops to the body. (jsdom leaves it, and ignores blur() there.) */
const lose = () => {
  const other = document.body.appendChild(document.createElement("input"));
  other.focus();
  other.remove();
  expect(document.activeElement).toBe(document.body);
};
const buttons = (el: Element) => el.querySelectorAll("button, input").length;

describe("answer at mount", () => {
  it("true: the done line with its text and link; nothing to press, no callback, no event, also after it is removed", async () => {
    const c = mount({ answer: { confirmed: true } });
    expect(c.phase()).toBe("done");
    expect(c.q(".aui-confirm__doneTitle").textContent).toBe(DONE);
    expect(c.q(".aui-confirm__doneText").textContent).toContain("25 seats on the Team plan");
    expect(c.q("a.aui-confirm__link").getAttribute("href")).toBe("/settings/billing");
    expect(c.q("[role=status]")).not.toBeNull();
    expect(buttons(c.el)).toBe(0);
    await tick();
    c.handle.destroy();
    await tick();
    expect([c.called(), c.events]).toEqual([[], []]);
  });

  it("false: the cancelled line; the same silence", async () => {
    const c = mount({ answer: { confirmed: false } });
    expect(c.phase()).toBe("cancelled");
    expect(c.q(".aui-confirm__cancelled").textContent).toBe(CANCELLED);
    expect(buttons(c.el)).toBe(0);
    await tick();
    expect([c.called(), c.events]).toEqual([[], []]);
  });

  it("without data: the default words", () => {
    expect(mount({ data: undefined, answer: { confirmed: true } }).q(".aui-confirm__doneTitle").textContent).toBe("Done");
    expect(mount({ data: undefined, answer: { confirmed: false }, labels: { cancelled: "Not done" } }).q(".aui-confirm__cancelled").textContent).toBe("Not done");
  });

  it.each(["loading", { kind: "empty" }, { kind: "error", text: "x" }] as const)("wins over state %j", (state) => {
    const c = mount({ state, answer: { confirmed: true } });
    expect(c.q(".aui-confirm__doneTitle").textContent).toBe(DONE);
    expect(c.q(".aui-confirm").getAttribute("data-state")).toBe("ready");
    expect(buttons(c.el)).toBe(0);
  });

  it("a destructive change with a word to type: no field either", () => {
    const c = mount({ data: structuredClone(fixtures.destructive), answer: { confirmed: true } });
    expect(c.q(".aui-confirm__doneTitle").textContent).toBe("3 automations deleted");
    expect(buttons(c.el)).toBe(0);
  });
});

describe("answer on update", () => {
  it.each([[true, "done"], [false, "cancelled"]] as const)("%s on a waiting card: the line, no callback, no further event", async (confirmed, phase) => {
    const c = mount();
    await tick();
    expect(c.events).toEqual(["ready", "track:shown"]);
    c.handle.update({ answer: { confirmed } });
    expect(c.phase()).toBe(phase);
    expect(buttons(c.el)).toBe(0);
    await tick();
    c.handle.destroy();
    expect(c.events).toEqual(["ready", "track:shown"]);
    expect(c.called()).toEqual(["onReady", "onTrack"]);
  });

  it("in the same task as the mount: never shown as a question, so not even ready and shown", async () => {
    const c = mount();
    c.handle.update({ answer: { confirmed: true } });
    await tick();
    expect([c.called(), c.events]).toEqual([[], []]);
  });

  it("another answer changes the line; undefined takes it away: the card asks again, with ready and shown once", async () => {
    const c = mount({ answer: { confirmed: true } });
    c.handle.update({ answer: { confirmed: false } });
    expect(c.phase()).toBe("cancelled");
    c.handle.update({ labels: { cancel: "Back" } }); // update() merges: the answer stays
    expect(c.phase()).toBe("cancelled");
    c.handle.update({ answer: undefined });
    expect(c.phase()).toBe("idle");
    await tick();
    expect(c.events).toEqual(["ready", "track:shown"]);
    click(c.q(".aui-confirm__confirm"));
    expect(c.calls.onSubmit).toHaveBeenCalledTimes(1);
    expect(c.events).toEqual(["ready", "track:shown", "track:confirmed", "submit"]);
  });

  it("a click on the done line's link right after the card turned into it (the tail of a double-click) isn't followed", () => {
    const c = mount();
    c.handle.update({ answer: { confirmed: true } });
    const second = new MouseEvent("click", { bubbles: true, cancelable: true });
    c.q("a.aui-confirm__link").dispatchEvent(second);
    expect(second.defaultPrevented).toBe(true);
  });
});

describe("answer while the user is mid-answer", () => {
  it.each(["resolve", "reject"] as const)("onSubmit is running: answer wins at once, and still after the promise %ss", async (how) => {
    const d = deferred();
    const onSubmit = vi.fn(() => d.promise);
    const c = mount({ onSubmit });
    await tick();
    click(c.q(".aui-confirm__confirm"));
    expect(c.phase()).toBe("busy");
    c.handle.update({ answer: { confirmed: false } });
    expect(c.phase()).toBe("cancelled");
    if (how === "resolve") d.resolve(); else d.reject(new Error("too late"));
    await tick();
    expect(c.phase()).toBe("cancelled");
    expect(c.el.textContent).toBe(CANCELLED);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(c.events).toEqual(["ready", "track:shown", "track:confirmed", "submit"]);
  });

  it("onCancel is running: answer true wins", () => {
    const c = mount({ onCancel: () => new Promise(() => {}) });
    click(c.q(".aui-confirm__cancel"));
    expect(c.phase()).toBe("cancelling");
    c.handle.update({ answer: { confirmed: true } });
    expect(c.phase()).toBe("done");
  });

  it("the user typed half the word, or sees an error: gone", async () => {
    const c = mount({ data: structuredClone(fixtures.destructive) });
    c.q<HTMLInputElement>("input").value = "del";
    c.q("input").dispatchEvent(new Event("input", { bubbles: true }));
    c.handle.update({ answer: { confirmed: true } });
    expect(buttons(c.el)).toBe(0);
    const failed = mount({ onSubmit: () => { throw new Error("no"); } });
    click(failed.q(".aui-confirm__confirm"));
    failed.handle.update({ answer: { confirmed: false } });
    expect(failed.el.textContent).toBe(CANCELLED);
  });

  it("the app passes the answer before its own onSubmit settles: the url it resolves to still links the line", async () => {
    const d = deferred();
    const c = mount({ onSubmit: () => d.promise });
    click(c.q(".aui-confirm__confirm"));
    c.handle.update({ answer: { confirmed: true } });
    d.resolve({ url: "/invoice/7" });
    await tick();
    expect(c.q("a.aui-confirm__link").getAttribute("href")).toBe("/invoice/7");
  });
});

describe("an answer that isn't one", () => {
  it.each([[null], [{}], ["yes"], [true], [{ confirmed: "true" }], [[]]])("%j: no throw, the card asks, and a development warning says so", async (answer) => {
    let c!: ReturnType<typeof mount>;
    const warnings = await captureWarnings(() => { c = mount({ answer: answer as never }); });
    expect(c.phase()).toBe("idle");
    expect(warnings.join()).toMatch(/Confirm: answer .*\{ confirmed: boolean \}/);
  });

  it("more than confirmed in it (a note your app saved) is fine, and undefined is no answer", async () => {
    const warnings = await captureWarnings(() => {
      expect(mount({ answer: { confirmed: true, at: 1 } as never }).phase()).toBe("done");
      expect(mount({ answer: undefined }).phase()).toBe("idle");
    });
    expect(warnings).toEqual([]);
  });
});

describe("the answer line takes the focus that was in the card", () => {
  const line = (el: Element) => el.querySelector<HTMLElement>(".aui-confirm__done, .aui-confirm__cancelled")!;
  const outside = () => document.body.appendChild(document.createElement("input"));

  it.each([
    ["Confirm", ".aui-confirm__confirm", true], ["Cancel", ".aui-confirm__cancel", false],
  ] as const)("%s, with the focus on it: the line has it, and is read once (by the focus, not as a live region too)", (_, button, confirmed) => {
    for (const how of ["press", "answer"]) {
      const c = mount();
      c.q(button).focus();
      if (how === "press") click(c.q(button)); else c.handle.update({ answer: { confirmed } });
      expect(document.activeElement, how).toBe(line(c.el));
      expect(["tabindex", "role", "aria-live"].map((a) => line(c.el).getAttribute(a))).toEqual(["-1", "status", "off"]);
      c.handle.update({ labels: { cancel: "Back" } }); // a redraw keeps it
      expect(document.activeElement).toBe(line(c.el));
      expect(line(c.el).getAttribute("aria-live")).toBe("off");
    }
  });

  it("Enter in the typed word, and an answer while typing it", () => {
    for (const how of ["enter", "answer"]) {
      const c = mount({ data: structuredClone(fixtures.destructive) });
      const input = c.q<HTMLInputElement>("input");
      input.focus();
      input.value = "delete";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      if (how === "enter") input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
      else c.handle.update({ answer: { confirmed: true } });
      expect(c.phase()).toBe("done");
      expect(document.activeElement, how).toBe(line(c.el));
    }
  });

  it("without scrolling the page", () => {
    const focus = vi.spyOn(HTMLElement.prototype, "focus");
    const c = mount();
    c.q(".aui-confirm__confirm").focus();
    focus.mockClear();
    click(c.q(".aui-confirm__confirm"));
    expect(focus.mock.calls).toEqual([[{ preventScroll: true }]]);
    focus.mockRestore();
  });

  it("a Promise: the button that is off while busy lost the focus, the line gets it", async () => {
    const d = deferred();
    const c = mount({ onSubmit: () => d.promise });
    c.q(".aui-confirm__confirm").focus();
    click(c.q(".aui-confirm__confirm"));
    lose();
    d.resolve();
    await tick();
    expect(document.activeElement).toBe(line(c.el));
  });

  it("focus elsewhere never moves: in another field, or nowhere, also when the user left while the card was busy", async () => {
    const field = outside();
    field.focus();
    const c = mount();
    c.handle.update({ answer: { confirmed: true } });
    expect(document.activeElement).toBe(field);
    expect(["tabindex", "role", "aria-live"].map((a) => line(c.el).getAttribute(a))).toEqual([null, "status", null]);

    const d = deferred();
    const busy = mount({ onSubmit: () => d.promise });
    busy.q(".aui-confirm__confirm").focus();
    click(busy.q(".aui-confirm__confirm"));
    field.focus();
    d.resolve();
    await tick();
    expect(busy.phase()).toBe("done");
    expect(document.activeElement).toBe(field);

    field.blur();
    mount({ answer: { confirmed: true } });
    const idle = mount();
    idle.q("button").focus();
    idle.q("button").blur(); // the user clicked the page
    idle.handle.update({ answer: { confirmed: true } });
    expect(document.activeElement).toBe(document.body);
  });

  it("the done line's link keeps the focus it has", () => {
    const c = mount({ answer: { confirmed: true } });
    c.q("a").focus();
    c.handle.update({ labels: { cancel: "Back" } });
    expect(document.activeElement).toBe(c.q("a"));
  });

  it("inside a shadow root", () => {
    const shadow = document.body.appendChild(document.createElement("div")).attachShadow({ mode: "open" });
    const el = shadow.appendChild(document.createElement("div"));
    const handle = Confirm.mount(el, { data: data(), theme: { motion: "none" } });
    el.querySelector<HTMLElement>(".aui-confirm__confirm")!.focus();
    handle.update({ answer: { confirmed: true } });
    expect(shadow.activeElement).toBe(line(el));
  });
});

/** As if the card were in a frame: the browser says whether the user is in it. */
function inFrame(hasFocus: boolean) {
  vi.stubGlobal("self", {});
  vi.spyOn(document, "hasFocus").mockReturnValue(hasFocus);
}

describe("in a frame the user has left, the focus stays where they are", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it.each([["a failed save", false], ["a good one", true]] as const)("%s: no focus() at all; with the user still in the frame, the line has it", async (_, ok) => {
    for (const left of [true, false]) {
      const d = deferred();
      const c = mount({ onSubmit: () => d.promise });
      inFrame(true);
      c.q(".aui-confirm__confirm").focus();
      click(c.q(".aui-confirm__confirm"));
      lose();
      inFrame(!left);
      const focus = vi.spyOn(HTMLElement.prototype, "focus");
      if (ok) d.resolve(); else d.reject(new Error("No"));
      await tick();
      expect(focus).toHaveBeenCalledTimes(left ? 0 : 1);
      expect(document.activeElement).toBe(left ? document.body : c.q(ok ? ".aui-confirm__done" : ".aui-confirm__error"));
      focus.mockRestore();
    }
  });

  it("an answer from the app: the frame still remembers its focused button, and the line doesn't take it", () => {
    const c = mount();
    c.q(".aui-confirm__confirm").focus(); // what activeElement says in a frame, also after the user left it
    inFrame(false);
    const focus = vi.spyOn(HTMLElement.prototype, "focus");
    c.handle.update({ answer: { confirmed: true } });
    expect(c.phase()).toBe("done");
    expect(focus).not.toHaveBeenCalled();
  });
});

describe("after a rejection the focus is on the message, where no key can press anything, and it is read once", () => {
  const error = (el: Element) => el.querySelector<HTMLElement>("[role=alert]")!;

  it.each([["onSubmit", ".aui-confirm__confirm"], ["onCancel", ".aui-confirm__cancel"]] as const)("%s: the message, without scrolling; again when the retry fails too", async (callback, button) => {
    let d = deferred();
    const c = mount({ [callback]: () => d.promise });
    expect([error(c.el).hidden, error(c.el).textContent]).toEqual([true, ""]); // there before the error, so a screen reader follows it
    for (const message of ["No seats left", "Still none"]) {
      d = deferred();
      c.q(button).focus();
      click(c.q(button));
      expect(error(c.el).textContent).toBe(""); // emptied, so the same words would be read again
      lose();
      const focus = vi.spyOn(HTMLElement.prototype, "focus");
      d.reject(new Error(message));
      await tick();
      expect(document.activeElement).toBe(error(c.el));
      expect(["tabindex", "aria-live"].map((a) => error(c.el).getAttribute(a))).toEqual(["-1", "off"]); // the focus reads it
      expect(focus.mock.calls).toEqual([[{ preventScroll: true }]]);
      focus.mockRestore();
      expect([error(c.el).hidden, error(c.el).textContent]).toEqual([false, message]);
    }
  });

  it("Enter in the typed word: the message too (Enter in the field would confirm again)", async () => {
    const d = deferred();
    const c = mount({ data: structuredClone(fixtures.destructive), onSubmit: () => d.promise });
    const input = c.q<HTMLInputElement>("input");
    input.focus();
    input.value = "delete";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    lose();
    d.reject(new Error("No"));
    await tick();
    expect(document.activeElement).toBe(error(c.el));
  });

  it("a callback that throws at once: the same (Enter held down would press the button again and again)", () => {
    const c = mount({ onSubmit: () => { throw new Error("No"); } });
    c.q(".aui-confirm__confirm").focus();
    click(c.q(".aui-confirm__confirm"));
    expect(document.activeElement).toBe(error(c.el));
    expect(error(c.el).textContent).toBe("No");
  });

  it("the user moved to another control of the card while it was busy: the focus stays there, and the message is announced", async () => {
    const d = deferred();
    const c = mount({ onSubmit: () => d.promise });
    c.q(".aui-confirm__confirm").focus();
    click(c.q(".aui-confirm__confirm"));
    const summary = c.q(".aui-confirm__summary");
    summary.tabIndex = 0;
    summary.focus();
    d.reject(new Error("No"));
    await tick();
    expect(document.activeElement).toBe(summary);
    expect(error(c.el).getAttribute("aria-live")).toBeNull();
  });

  it.each([
    ["the user left the card's button for it while it was busy", "button", "leaves"],
    ["the user went there while it was busy, after a click that left the focus nowhere (Safari)", "nowhere", "leaves"],
    ["it was there all along", "field", "stays"],
  ] as const)("focus in another field never moves: %s", async (_, before, then) => {
    const field = document.body.appendChild(document.createElement("input"));
    const d = deferred();
    const c = mount({ onSubmit: () => d.promise });
    if (before === "button") c.q(".aui-confirm__confirm").focus();
    else if (before === "field") field.focus();
    else lose();
    click(c.q(".aui-confirm__confirm"));
    if (then === "leaves") field.focus();
    d.reject(new Error("No"));
    await tick();
    expect(document.activeElement).toBe(field);
    expect(error(c.el).textContent).toBe("No");
    expect(error(c.el).getAttribute("aria-live")).toBeNull(); // announced, as the focus doesn't read it
  });

  it("nothing has the focus after a click on the card's own button (Safari doesn't focus it): the message", async () => {
    const d = deferred();
    const c = mount({ onSubmit: () => d.promise });
    lose();
    click(c.q(".aui-confirm__confirm"));
    expect(document.activeElement).toBe(document.body);
    d.reject(new Error("No"));
    await tick();
    expect(document.activeElement).toBe(error(c.el));
    expect(error(c.el).textContent).toBe("No");
  });

  it("a failure the user didn't start from this card moves no focus: the app's error state, another card's failed save", async () => {
    const c = mount(), other = mount({ onSubmit: () => Promise.reject(new Error("No")) });
    lose();
    const focus = vi.spyOn(HTMLElement.prototype, "focus");
    c.handle.update({ state: { kind: "error", text: "No connection" } });
    await tick();
    expect(c.el.textContent).toContain("No connection");
    expect([document.activeElement, focus.mock.calls.length]).toEqual([document.body, 0]);
    focus.mockRestore();
    c.handle.update({ state: "ready" });
    click(other.q(".aui-confirm__confirm"));
    await tick();
    expect(document.activeElement).toBe(error(other.el)); // the card that was clicked, not this one
    expect(error(c.el).textContent).toBe("");
  });

  it("an answer after the message had the focus, with the user elsewhere by then: the line is announced, not focused", async () => {
    const c = mount({ onSubmit: async () => { throw new Error("No"); } });
    c.q(".aui-confirm__confirm").focus();
    click(c.q(".aui-confirm__confirm"));
    await tick();
    expect(document.activeElement).toBe(error(c.el));
    const field = document.body.appendChild(document.createElement("input"));
    field.focus();
    c.handle.update({ answer: { confirmed: true } });
    expect(document.activeElement).toBe(field);
    expect(["tabindex", "aria-live"].map((a) => c.q(".aui-confirm__done").getAttribute(a))).toEqual([null, null]);
  });

  it("an answer that came first keeps the line, and the focus on it", async () => {
    const d = deferred();
    const c = mount({ onSubmit: () => d.promise });
    c.q(".aui-confirm__confirm").focus();
    click(c.q(".aui-confirm__confirm"));
    lose();
    c.handle.update({ answer: { confirmed: true } });
    d.reject(new Error("too late"));
    await tick();
    expect(document.activeElement).toBe(c.q(".aui-confirm__done"));
  });

  it.each([["empty"], ["error"]] as const)("Cancel in the %s state: the same", async (kind) => {
    const d = deferred();
    const c = mount({ state: { kind } as never, onCancel: () => d.promise });
    c.q(".aui-confirm__cancel").focus();
    click(c.q(".aui-confirm__cancel"));
    lose();
    d.reject(new Error("Couldn't reach the server."));
    await tick();
    expect(document.activeElement).toBe(c.q(".aui-confirm__error"));
    expect([...c.el.querySelectorAll("[role=alert]")].map((e) => e.textContent).join()).toContain("Couldn't reach the server.");
  });
});

describe("the warning about a wrong answer", () => {
  it("comes once per card and value, however often the card is drawn", async () => {
    let c!: ReturnType<typeof mount>;
    const count = async (fn: () => void) => (await captureWarnings(fn)).filter((w) => w.includes("Confirm: answer")).length;
    expect(await count(() => { c = mount({ answer: {} as never }); for (let i = 0; i < 50; i++) c.handle.update({ answer: {} as never }); })).toBe(1); // a new {} each time, as in JSX
    expect(await count(() => { c.handle.update({ answer: { confirmed: "yes" } as never }); c.handle.update({ answer: {} as never }); })).toBe(1);
    expect(await count(() => { mount({ answer: {} as never }); }), "another card says it too").toBe(1);
    const loop: Record<string, unknown> = {}; loop.self = loop;
    expect(await count(() => { c.handle.update({ answer: loop as never }); c.handle.update({ answer: 1n as never }); }), "nothing JSON can't write throws").toBeGreaterThan(0);
    expect(c.phase()).toBe("idle");
  });
});

describe("answered in the mount's own task, then cleared", () => {
  it("in the same task: the card asks, with ready and shown once", async () => {
    const c = mount();
    c.handle.update({ answer: { confirmed: true } });
    c.handle.update({ answer: undefined });
    await tick();
    expect(c.phase()).toBe("idle");
    expect(c.events).toEqual(["ready", "track:shown"]);
  });

  it("later: ready and shown come then, once, and the answer's events follow", async () => {
    const c = mount();
    c.handle.update({ answer: { confirmed: true } });
    await tick();
    expect(c.events).toEqual([]);
    c.handle.update({ answer: undefined });
    await tick();
    expect(c.events).toEqual(["ready", "track:shown"]);
    click(c.q(".aui-confirm__confirm"));
    expect(c.events).toEqual(["ready", "track:shown", "track:confirmed", "submit"]);
  });
});
