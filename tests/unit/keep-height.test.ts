// A card never gets shorter while the user works in it: a search with one result or a short step leaves room, and the buttons stay put.
import { afterEach, describe, expect, it } from "vitest";
import { keepHeight } from "../../src/core/keep-height.ts";

const heights = new WeakMap<Element, number>();
const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight")!;
Object.defineProperty(HTMLElement.prototype, "offsetHeight", { configurable: true, get(this: HTMLElement) { return heights.get(this) ?? 0; } });
afterEach(() => { document.body.innerHTML = ""; });

const card = () => {
  const root = document.body.appendChild(document.createElement("div"));
  const el = root.appendChild(document.createElement("section"));
  el.className = "aui-card";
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
});
void original;
