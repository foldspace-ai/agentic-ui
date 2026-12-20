// What the user is typing and what the app has: shared after a pause, merged when the app's own data changes meanwhile.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDraft } from "../../src/core/draft.ts";
import { defineComponent } from "../../src/core/define.ts";

const same = (a: string, b: string) => a === b;
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe("createDraft", () => {
  it("sends once, 600 ms after the last change; nothing when nothing changed", () => {
    const send = vi.fn();
    const d = createDraft<string>("a", same, send);
    d.later();
    vi.advanceTimersByTime(600);
    expect(send).not.toHaveBeenCalled();
    d.model = "ab";
    d.later();
    vi.advanceTimersByTime(400);
    d.model = "abc";
    d.later();
    vi.advanceTimersByTime(599);
    expect(send).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(send.mock.calls).toEqual([["abc"]]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("flush sends what is left now, once", () => {
    const send = vi.fn();
    const d = createDraft<string>("a", same, send);
    d.model = "ab";
    d.later();
    d.flush();
    d.flush();
    vi.advanceTimersByTime(5000);
    expect(send.mock.calls).toEqual([["ab"]]);
  });

  it("the app's echo, also a late one, and the data it already had are no news", () => {
    const d = createDraft<string>("a", same, () => {});
    expect(d.news("a")).toBe(false);
    d.model = "ab"; d.flush();
    expect(d.news("a"), "redrawn before it took the change").toBe(false);
    d.model = "abc"; d.flush();
    expect(d.news("ab"), "an older echo").toBe(false);
    expect(d.news("abc")).toBe(false);
    expect(d.base).toBe("abc");
  });

  it("other data is news, and the base until then is what to merge with", () => {
    const d = createDraft<string>("a", same, () => {});
    d.model = "ab"; d.flush();
    expect(d.news("agent")).toBe(true);
    expect(d.base).toBe("ab");
    d.take("agent", "agent");
    expect([d.base, d.model]).toEqual(["agent", "agent"]);
    expect(d.news("a"), "back to the first data").toBe(true);
  });

  it("what the app answers while it is told is its answer, also the data it had", () => {
    const heard: boolean[] = [];
    const d = createDraft<string>("a", same, () => { heard.push(d.news("a")); });
    d.model = "ab";
    d.flush();
    expect(heard).toEqual([true]);
  });

  it("merging writing on top of news shares it, but never sends the same again and again", () => {
    const send = vi.fn();
    const d = createDraft<string>("a", same, send);
    d.model = "a ";
    d.flush();
    for (let i = 0; i < 3; i++) { // an app that trims what it gets, while the user is in the field
      if (d.news("A")) d.take("A", "a ");
      vi.advanceTimersByTime(1000);
    }
    expect(send.mock.calls).toEqual([["a "]]);
    if (d.news("B")) d.take("B", "B c");
    vi.advanceTimersByTime(600);
    expect(send.mock.calls).toEqual([["a "], ["B c"]]);
  });
});

describe("a component's cleanup knows when it is removed", () => {
  it("a redraw calls it without, the removal with true, while the component is still on the page", () => {
    const calls: unknown[][] = [];
    const C = defineComponent<object, never, object>({
      name: "Sample", tag: "aui-sample", kind: "canvas", meta: { title: "", whenToUse: "", whenNotToUse: "", mobile: "desktop-only" }, parts: [], labels: {}, events: {}, reports: [],
      render: (ctx) => (removed) => { calls.push([removed, ctx.root.isConnected]); },
    });
    const handle = C.mount(document.body.appendChild(document.createElement("div")), {});
    handle.update({});
    handle.destroy();
    expect(calls).toEqual([[undefined, true], [true, true]]);
  });
});
