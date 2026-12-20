// CanvasCard: the small card a canvas leaves in the chat. One title, one line of state, one button.
import { describe, expect, it, vi } from "vitest";
import { CanvasCard, type CanvasCardProps } from "../../src/primitives/CanvasCard.ts";
import { click } from "./helpers.ts";

const show = (props: Partial<CanvasCardProps> = {}) => document.body.appendChild(CanvasCard({ title: "Revenue, October 2026", ...props }));
const text = (el: Element, name: string) => el.querySelector(`.aui-canvas-card__${name}`)?.textContent ?? null;
const button = (el: Element) => el.querySelector("button")!;

describe("CanvasCard", () => {
  it("closed: the title, its line of state, and Open, which names what it opens", () => {
    const onOpen = vi.fn();
    const el = show({ line: "2 of 5 done", onOpen });
    expect([text(el, "title"), text(el, "line"), button(el).textContent]).toEqual(["Revenue, October 2026", "2 of 5 done", "Open"]);
    expect(button(el).getAttribute("aria-label")).toBe("Open Revenue, October 2026");
    click(button(el));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("open: says where it is, and the button is Opened and does nothing; it can still hold the focus", () => {
    const onOpen = vi.fn();
    const el = show({ line: "2 of 5 done", open: true, onOpen });
    expect([text(el, "line"), button(el).textContent]).toEqual(["Open beside the chat", "Opened"]);
    expect([button(el).disabled, button(el).getAttribute("aria-disabled")]).toEqual([false, "true"]);
    expect(button(el).getAttribute("aria-label")).toBe("Opened Revenue, October 2026");
    click(button(el));
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("a change of its line is read out; no line leaves none", () => {
    expect(show({ line: "2 of 5 done" }).querySelector(".aui-canvas-card__line")!.getAttribute("role")).toBe("status");
    expect(text(show(), "line")).toBeNull();
  });

  it("what is too long to show is cut, with the whole of it in title", () => {
    const el = show({ title: "A very long title", line: "A very long line" });
    expect([...el.querySelectorAll("[title]")].map((x) => x.getAttribute("title"))).toEqual(["A very long title", "A very long line"]);
  });

  it("loading: the same card with bones, and no button to press yet", () => {
    const el = show({ title: "", loading: true, onOpen() {} });
    expect([el.getAttribute("aria-busy"), el.getAttribute("role"), el.textContent]).toEqual(["true", "status", "Loading…"]);
    expect(el.querySelectorAll(".aui-bone").length).toBe(2);
    expect(el.querySelector("button")).toBeNull();
    expect(text(show({ loading: true }), "title")).toBe("Revenue, October 2026");
  });

  it("its words can be changed", () => {
    const labels = { open: "Öffnen", opened: "Offen", openBeside: "Neben dem Chat geöffnet", openName: "{title}: {action}" };
    const el = show({ labels, open: true });
    expect([text(el, "line"), button(el).textContent, button(el).getAttribute("aria-label")]).toEqual(["Neben dem Chat geöffnet", "Offen", "Revenue, October 2026: Offen"]);
    expect(button(show({ labels, open: false })).textContent).toBe("Öffnen");
  });

  it("without onOpen (and without open) there is nothing to open: the same box, no button", () => {
    const el = show({ line: "2 of 5 done" });
    expect([text(el, "title"), text(el, "line"), el.querySelector("button")]).toEqual(["Revenue, October 2026", "2 of 5 done", null]);
  });
});
