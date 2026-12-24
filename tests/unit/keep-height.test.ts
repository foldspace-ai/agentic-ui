// A card never gets shorter while the user works in it: a search with one result or a short step leaves room, and the buttons stay put.
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { keepHeight } from "../../src/core/keep-height.ts";
import { RecordsList } from "../../src/index.ts";
import { fixtures } from "../../src/components/records-list/fixtures.ts";

const heights = new WeakMap<Element, number>();
const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight")!;
Object.defineProperty(HTMLElement.prototype, "offsetHeight", { configurable: true, get(this: HTMLElement) { return heights.get(this) ?? 0; } });
afterEach(() => { document.body.innerHTML = ""; });
afterAll(() => { Object.defineProperty(HTMLElement.prototype, "offsetHeight", original); });

const card = (touched = true) => {
  const root = document.body.appendChild(document.createElement("div"));
  const el = root.appendChild(document.createElement("section"));
  el.className = "aui-card";
  if (touched) { keepHeight(root, true); root.dispatchEvent(new Event("pointerdown", { bubbles: true })); } // the user is in it
  const draw = (height: number, working = true) => { heights.set(el, height); keepHeight(root, working); return [el.style.minHeight, el.hasAttribute("data-held")]; };
  return { root, el, draw };
};

describe("keepHeight", () => {
  it("a card that grows is left alone", () => {
    const { draw } = card();
    expect(draw(400)).toEqual(["", false]);
    expect(draw(460)).toEqual(["", false]);
  });

  it("a card that would get shorter keeps the tallest height it had, and says so for the styles", () => {
    const { draw } = card();
    draw(473);
    expect(draw(249)).toEqual(["473px", true]);
    expect(draw(300)).toEqual(["473px", true]);
    expect(draw(500)).toEqual(["", false]);
    expect(draw(480)).toEqual(["500px", true]);
  });

  it("until the user touches the card nothing is kept: a first drawing that was taller (a server page coming alive) doesn't hold it", () => {
    const { root, draw } = card(false);
    draw(516);
    expect(draw(423)).toEqual(["", false]);
    root.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true }));
    expect(draw(249)).toEqual(["423px", true]); // from the height it had when the user started
  });

  it("once the user answered, the card folds to its line: nothing is kept", () => {
    const { draw } = card();
    draw(473);
    expect(draw(61, false)).toEqual(["", false]);
    expect(draw(40)).toEqual(["", false]); // a new start
  });

  it("without a layout (a server, a test) it does nothing, and with no card neither", () => {
    const { draw } = card();
    expect(draw(0)).toEqual(["", false]);
    const empty = document.body.appendChild(document.createElement("div"));
    expect(() => keepHeight(empty, true)).not.toThrow();
  });

  it("a card that changed its width starts again: the height it had belongs to the other width", () => {
    const { el, draw } = card();
    const wide = vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(412);
    try {
      draw(473);
      wide.mockReturnValue(552);
      expect(draw(380)).toEqual(["", false]);
      expect(draw(300)).toEqual(["380px", true]);
    } finally { wide.mockRestore(); }
    void el;
  });

  it("a card that loads again (a refresh, a retry) keeps the height it had, so the chat under it doesn't move", () => {
    const root = document.body.appendChild(document.createElement("div"));
    const handle = RecordsList.mount(root, { data: fixtures.default, theme: { motion: "none" } });
    const el = () => root.querySelector<HTMLElement>(".aui-card")!;
    heights.set(el(), 420);
    handle.update({ state: "loading" });
    expect(el().style.minHeight).toBe("420px");
    handle.update({ state: "ready" });
    expect(el().style.minHeight).toBe("");
    // The first time it loads there is nothing to keep.
    const first = document.body.appendChild(document.createElement("div"));
    RecordsList.mount(first, { state: "loading" });
    expect(first.querySelector<HTMLElement>(".aui-card")!.style.minHeight).toBe("");
  });
});
