// countUp: the number climbs from zero to its value, and never goes below zero on the way.
import { afterEach, describe, expect, it, vi } from "vitest";
import { countUp } from "../../src/core/motion.ts";

const dollars = (v: number) => "$" + Math.round(v).toLocaleString("en-US");

describe("countUp", () => {
  afterEach(() => vi.restoreAllMocks());

  /** Runs the count with frames at the given times (ms). The clock says 1000 when the count starts. */
  const run = (frames: number[]) => {
    const el = document.createElement("span");
    document.body.append(el);
    const queue: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((fn) => queue.push(fn));
    vi.spyOn(window.performance, "now").mockReturnValue(1000);
    countUp(el, 482300, dollars, "$482,300");
    const seen = [el.textContent];
    for (const at of frames) {
      queue.shift()?.(at);
      seen.push(el.textContent);
    }
    return { seen, left: queue.length };
  };

  it("a frame whose time is older than the start shows zero, not a negative number", () => {
    // A busy page hands over a frame time from before the count began (here 210 ms before).
    const { seen } = run([790, 1010, 1350, 1700]);
    expect(seen[1]).toBe("$0");
    expect(seen.some((text) => text!.includes("-"))).toBe(false);
    expect(seen.at(-1)).toBe("$482,300");
  });

  it("a late first frame doesn't stretch the count: it ends 700 ms after the start and asks for no more frames", () => {
    const { seen, left } = run([790, 1700]);
    expect(seen.at(-1)).toBe("$482,300");
    expect(left).toBe(0);
  });
});
