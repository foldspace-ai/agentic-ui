// An SPA mounts and unmounts a component 1,000 times, in each form (JS mount, element, React). DOM nodes, event
// listeners, JS heap, timers, animation frames and observers come back to where they were. The app listens to the flow
// events (onTrack and a document listener for aui-track), so their listeners and the "left" event are covered too.
// Chromium only: the counts come from the DevTools protocol (Performance.getMetrics, HeapProfiler.collectGarbage).
import { expect, test, type CDPSession, type Page } from "@playwright/test";
import { COMPONENTS } from "./components.ts";
import { countLive } from "./live-count.ts";

const N = 1000;
const FORMS = ["js", "element", "react"] as const;

const metrics = async (page: Page, cdp: CDPSession) => {
  await page.evaluate(() => new Promise((r) => setTimeout(r, 50))); // let detached teardown (one microtask) and frames finish
  await cdp.send("HeapProfiler.collectGarbage");
  await cdp.send("HeapProfiler.collectGarbage");
  const { metrics: m } = await cdp.send("Performance.getMetrics");
  const get = (name: string) => m.find((x) => x.name === name)?.value ?? NaN;
  return { nodes: get("Nodes"), listeners: get("JSEventListeners"), heap: get("JSHeapUsedSize"), live: await page.evaluate(() => (window as any).__live()) };
};

for (const form of FORMS) {
  for (const name of COMPONENTS) {
    test(`${name} (${form}): ${N}× mount and unmount leaves no DOM nodes, listeners, memory, timers or observers @cdp`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.addInitScript(countLive);
      await page.goto("/tests/fixtures/leaks/");
      await page.evaluate(() => {
        const tracked: Record<string, number> = ((window as any).tracked = {});
        document.addEventListener("aui-track", (e) => { const n = (e as CustomEvent).detail.event; tracked[n] = (tracked[n] ?? 0) + 1; });
      });
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Performance.enable");
      // Warm up: code compiled and optimized, caches filled, the first mount's one-time work done. The browser is busy with that for
      // some hundred mounts and it takes about 1 MB, once; a leak goes on after it.
      await page.evaluate(([f, n]) => (window as any).cycle(f, n, 500), [form, name]);
      const before = await metrics(page, cdp);
      await page.evaluate(([f, n, count]) => (window as any).cycle(f, n, count), [form, name, N] as const);
      const after = await metrics(page, cdp);
      const tracked = await page.evaluate(() => (window as any).tracked);

      // The flow events fired: shown on every mount, and the guide's "left" on every unmount (it has one; the cards end otherwise).
      expect(tracked.shown, "shown events").toBeGreaterThanOrEqual(N);
      if (name.startsWith("OnboardingCanvas")) expect(tracked.left, "left events").toBeGreaterThanOrEqual(N);
      expect(after.live, "timers, frames and observers still live").toEqual(before.live);
      expect(after.nodes - before.nodes, "DOM nodes").toBeLessThanOrEqual(50);
      expect(after.listeners - before.listeners, "event listeners").toBeLessThanOrEqual(10);
      // Under 1 kB a cycle: anything a mount keeps alive (a node, a closure over the data) is well above that.
      let grown = after.heap - before.heap;
      if (grown >= N * 1024) {
        // The browser makes a table of its own bigger now and then: some 640 kB, once. A leak is there in the next round too.
        await page.evaluate(([f, n, count]) => (window as any).cycle(f, n, count), [form, name, N] as const);
        grown = Math.min(grown, (await metrics(page, cdp)).heap - after.heap);
      }
      expect(grown, "JS heap (bytes)").toBeLessThan(N * 1024);
    });
  }
}
