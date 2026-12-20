// A mid-range phone, as a slower CPU (DevTools protocol). How much slower depends on the machine: each one first measures
// itself (slowdown()), so the limits mean the same phone on a fast laptop and on a slow CI runner. Each component's first
// render, in each form (mount plus style and layout, our code and CSS cold), has two limits:
// - 100 ms on a page that has already drawn itself, as when a card arrives in a chat;
// - 200 ms on a cold page: nothing drawn yet, so the render also pays the page's one-time costs (the first text in the
//   font, the first number and date formatted, React's own first render).
// From the mount on no task runs longer than the page's limit, the mount's own included. Once the entrance is over nothing
// runs while the page is idle: no timer, interval or frame. One exception: a running job shows the time it takes, so it has
// one interval, and only until it ends.
// Chromium only (@cdp): CPU throttling and the long-task observer are Chromium's.
import { expect, test, type Browser } from "@playwright/test";
import { COMPONENTS } from "./components.ts";
import { countLive } from "./live-count.ts";

const FORMS = ["js", "element", "react"] as const;
const PAGES = [{ page: "warm", what: "on a page that has drawn itself", limit: 100 }, { page: "cold", what: "on a cold page", limit: 200 }] as const;
type PageKind = (typeof PAGES)[number]["page"];
/** What a component keeps while the page is idle: the clock of a job that runs. Nothing else has a timer. */
const CLOCKS: Record<string, number> = { JobProgress: 1 };
/** Fresh pages per test, until one is under the limit: one scheduling hiccup on a busy CI machine doesn't fail it. */
const ATTEMPTS = 3;

/**
 * How long the phone takes for work() below: 4× as long as the laptop these limits were set on (an Apple M-series one).
 * A change here moves every limit, so it needs a measurement on a real phone.
 */
const PHONE_MS = 26;

/** A fixed piece of what a render is: text, elements, styles, layout and some plain code. Never change it without PHONE_MS. */
function work(): number {
  const t0 = performance.now(), box = document.body.appendChild(document.createElement("div"));
  let sum = 0;
  for (let i = 0; i < 600; i++) {
    const row = box.appendChild(document.createElement("div"));
    row.style.cssText = `display: flex; gap: ${i % 9}px; padding: ${i % 5}px; border-bottom: 1px solid #ccc`;
    for (const text of [`Row ${i}`, JSON.stringify({ id: i, name: `n${i * 7}` }), String(Math.sqrt(i))]) row.appendChild(document.createElement("span")).textContent = text;
    for (let j = 0; j < 400; j++) sum = (sum * 31 + i * j) % 1_000_003;
  }
  box.dataset.sum = String(sum);
  void box.offsetHeight;
  const ms = performance.now() - t0;
  box.remove();
  return ms;
}

let rate: Promise<number> | undefined;
/** The CPU slowdown that makes this machine the phone. The fastest of many runs counts: the others were held up by something. */
const slowdown = (browser: Browser) => (rate ??= (async () => {
  const page = await browser.newPage();
  const runs: number[] = [];
  for (let i = 0; i < 30; i++) runs.push(await page.evaluate(work));
  await page.close();
  const here = Math.min(...runs), by = Math.max(1, PHONE_MS / here);
  console.log(`speed: this machine takes ${here.toFixed(1)} ms where the phone takes ${PHONE_MS} ms, so its CPU is slowed ${by.toFixed(2)}×`);
  return by;
})());

function watchLongTasks(): void {
  const w = window as any;
  w.longTasks = [];
  new PerformanceObserver((list) => { for (const e of list.getEntries()) w.longTasks.push({ start: e.startTime, duration: e.duration }); })
    .observe({ type: "longtask", buffered: true });
}

/**
 * The app's own first screen, in its own code (none of ours): a header, a chat with a few messages, a table with numbers
 * and dates, a form. With React, in a React tree. Afterwards the font, the Intl data and React have run once.
 */
function drawApp(form: string): void {
  const money = new Intl.NumberFormat(navigator.language, { style: "currency", currency: "USD" }), day = new Intl.DateTimeFormat(navigator.language, { dateStyle: "medium" });
  const app = document.body.insertBefore(document.createElement("main"), document.body.firstChild);
  app.style.font = "14px system-ui, sans-serif";
  const add = (to: Element, tag: string, text = "") => { const el = to.appendChild(document.createElement(tag)); el.textContent = text; return el; };
  add(add(app, "header"), "h1", "Acme workspace");
  const chat = add(app, "section");
  for (let i = 0; i < 6; i++) add(chat, "p", i % 2 ? "Here are the numbers for this quarter. Do you want me to add seats?" : "How is the pipeline doing?");
  const table = add(app, "table");
  for (let i = 0; i < 10; i++) { const row = add(table, "tr"); add(row, "td", `Deal ${i}`); add(row, "td", money.format(1234.5 * i)); add(row, "td", day.format(new Date(2026, i, 1))); }
  const form_ = add(app, "form");
  add(form_, "input"); add(form_, "button", "Send");
  if (form === "react") (window as any).LeakReact.warm(app.appendChild(document.createElement("div")));
  void document.body.offsetHeight;
}

async function firstRender(browser: Browser, baseURL: string, kind: PageKind, form: string, name: string, checkIdle: boolean) {
  const context = await browser.newContext({ baseURL });
  try {
    await context.addInitScript(countLive);
    await context.addInitScript(watchLongTasks);
    const page = await context.newPage();
    await page.goto("/tests/fixtures/leaks/");
    const cdp = await context.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: await slowdown(browser) });
    await page.evaluate(() => new Promise((r) => setTimeout(r, 300))); // the page's own load is over
    if (kind === "warm") {
      await page.evaluate(drawApp, form);
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)))); // painted
    }
    // The mount runs in a task of its own (as an app's handler would), so the long-task check sees only our work.
    const { ms, start } = await page.evaluate(([f, n]) => new Promise<{ ms: number; start: number }>((resolve) => setTimeout(() => {
      const t0 = performance.now();
      (window as any).mountOnce(f, n);
      void document.getElementById("host")!.offsetHeight; // style and layout are part of the render
      resolve({ ms: performance.now() - t0, start: t0 });
    })), [form, name] as const);
    const longTasks = await page.evaluate((s) => (window as any).longTasks.filter((t: { start: number }) => t.start + 1 >= s), start);
    if (!checkIdle) return { ms, longTasks };
    // The entrance (fade-in, count-up) is over well within a second; then a second of idle, watched from outside.
    await page.evaluate(() => new Promise((r) => setTimeout(r, 1200)));
    const calls = await page.evaluate(() => (window as any).__calls());
    const live = await page.evaluate(() => (window as any).__live());
    await page.waitForTimeout(1000);
    const idleCalls = (await page.evaluate(() => (window as any).__calls())) - calls;
    return { ms, longTasks, idle: { live, idleCalls } };
  } finally {
    await context.close();
  }
}

for (const { page, what, limit } of PAGES) for (const form of FORMS) {
  for (const name of COMPONENTS) {
    test(`${name} (${form}), on a mid-range phone, ${what}: first render under ${limit} ms, no task over it, idle after @cdp`, async ({ browser, baseURL }) => {
      test.setTimeout(60_000);
      const runs: Awaited<ReturnType<typeof firstRender>>[] = [];
      for (let i = 0; i < ATTEMPTS && !runs.some((r) => r.ms < limit && r.longTasks.every((t: { duration: number }) => t.duration <= limit)); i++) runs.push(await firstRender(browser, baseURL!, page, form, name, i === 0));
      const best = runs.reduce((a, b) => (b.ms < a.ms ? b : a));
      test.info().annotations.push({ type: "first render (ms)", description: runs.map((r) => r.ms.toFixed(1)).join(", ") });
      expect(best.ms, `first render (ms), best of ${runs.map((r) => r.ms.toFixed(1)).join(", ")}`).toBeLessThan(limit);
      test.info().annotations.push({ type: "long tasks (ms)", description: best.longTasks.map((t: { duration: number }) => t.duration).join(", ") });
      expect(best.longTasks.filter((t: { duration: number }) => t.duration > limit), `tasks over ${limit} ms from the mount on`).toEqual([]);
      const idle = runs[0]!.idle!;
      expect(idle.idleCalls, "timers or frames scheduled while idle").toBe(0);
      expect(idle.live, "timers, intervals and frames live when idle").toMatchObject({ timeouts: 0, intervals: CLOCKS[name] ?? 0, frames: 0 });
    });
  }
}

test("JobProgress: one clock while the job runs, none once it has ended @cdp", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL });
  try {
    await context.addInitScript(countLive);
    const page = await context.newPage();
    await page.goto("/tests/fixtures/leaks/");
    // Mounted ended, and ended while it is on the page.
    for (const end of ["done", "partial", "failed", "cancelled"]) {
      const live = await page.evaluate(async (status) => {
        const w = window as any, all = w.eval("FIXTURES").JobProgress, host = document.getElementById("host")!;
        const settle = () => new Promise((r) => setTimeout(r, 1200));
        const running = w.AgenticUI.JobProgress.mount(host, { data: all.default.data, locale: "en-US" });
        await settle();
        const during = w.__live().intervals;
        running.update({ data: { ...all.default.data, status } });
        const ended = w.AgenticUI.JobProgress.mount(host, { data: { ...all.default.data, status }, locale: "en-US" });
        await settle();
        const after = w.__live();
        running.destroy();
        ended.destroy();
        return { during, after };
      }, end);
      expect(live.during, `${end}: while it runs`).toBe(1);
      expect(live.after, `${end}: after`).toMatchObject({ timeouts: 0, intervals: 0, frames: 0 });
    }
  } finally {
    await context.close();
  }
});
