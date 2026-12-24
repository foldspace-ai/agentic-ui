// Next.js App Router pages using the React KpiTiles, Confirm, OnboardingCanvas and OnboardingCanvas.Card
// (tests/fixtures/next). The server sends a skeleton of the right size, nothing touches `document` on the server,
// hydration is clean, and with the documented pre-paint snippet dark mode never flashes. The fixture's layout IS the
// documented snippet. Every page is served with a strict style policy (style-src 'self', no 'unsafe-inline'): the
// server HTML has no inline style attribute and the browser refuses nothing.
import { expect, test, type Page } from "@playwright/test";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
// @ts-expect-error: a plain .mjs file of the fixture app
import { CSP_NONCE, NONCE } from "../fixtures/next/csp.mjs";

const APP = resolve("tests/fixtures/next");
// Next's own server: the fixture server's port (AUI_E2E_PORT) + 1, so two worktrees can run side by side.
const PORT = Number(process.env.AUI_E2E_PORT || 4417) + 1;
const URL_ = `http://127.0.0.1:${PORT}/`;
const DARK_PAPER = "rgb(21, 26, 33)"; // DARK.paper in src/core/theme.ts
const LIGHT_PAPER = "rgb(255, 255, 255)";
const SERVER_ERRORS = /document is not defined|window is not defined|ReferenceError|Error occurred prerendering/i;

let server: ChildProcess | undefined;
let buildLog = "";
let serverLog = "";

// One server for the file: tests run in order in one worker, and one failure does not skip the others.
test.describe.configure({ mode: "default" });

test.beforeAll(async () => {
  test.setTimeout(240_000);
  const env = { ...process.env, NEXT_TELEMETRY_DISABLED: "1", NODE_ENV: "production" };
  const next = join(APP, "node_modules/next/dist/bin/next");
  const b = spawnSync(process.execPath, [next, "build"], { cwd: APP, env, encoding: "utf8" });
  buildLog = `${b.stdout}${b.stderr}`;
  if (b.status !== 0) throw new Error(`next build failed:\n${buildLog}`);
  server = spawn(process.execPath, [next, "start", "-p", String(PORT), "-H", "127.0.0.1"], { cwd: APP, env });
  server.stdout!.on("data", (d) => (serverLog += d));
  server.stderr!.on("data", (d) => (serverLog += d));
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(URL_)).ok) return;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`next start didn't answer:\n${serverLog}`);
});

test.afterAll(() => { server?.kill(); });

function watch(page: Page) {
  const problems: string[] = [];
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") problems.push(`${m.type()}: ${m.text()}`); });
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  return problems;
}

test("the layout is the documented pre-paint snippet, word for word", () => {
  const doc = readFileSync("docs/sections/server-rendering.md", "utf8");
  const block = /```jsx\n(\/\/ app\/layout\.jsx[\s\S]*?)\n```/.exec(doc);
  expect(block, "docs/sections/server-rendering.md has the app/layout.jsx block").toBeTruthy();
  expect(readFileSync(join(APP, "app/layout.jsx"), "utf8").trim()).toBe(block![1]!.trim());
});

test("builds and serves with no 'document is not defined' (or any server error)", async ({ request }) => {
  expect(buildLog).not.toMatch(SERVER_ERRORS);
  expect((await request.get(URL_)).status()).toBe(200);
  expect(serverLog).not.toMatch(SERVER_ERRORS);
});

test("the server HTML is a skeleton in the card's shape: one tile per metric, the title, no live markup", async ({ request }) => {
  const html = await (await request.get(URL_)).text();
  expect(html).toContain("aui-ssr");
  expect(html.match(/aui-sk-tile"/g)).toHaveLength(4);
  expect(html).toContain("Pipeline this quarter");
  expect(html).toContain("Q4 · updated 2 min ago"); // the subtitle, and the footer, are known on the server too
  expect(html).toContain("aui-kpi__footer");
  // No live tiles: no tile roles, no formatted values (the locale is only known in the browser).
  expect(html).not.toContain('role="group"');
  expect(html).not.toContain("$1,284,000");
});

test("a Confirm answered before: the server HTML already says so, with nothing to press and nothing loading", async ({ request }) => {
  const done = await (await request.get(URL_ + "confirm-done")).text(), cancelled = await (await request.get(URL_ + "confirm-cancelled")).text();
  expect(done).toContain("5 seats added");
  expect(cancelled).toContain("Cancelled. Your plan stays at 20 seats.");
  for (const html of [done, cancelled]) expect(/<main[\s\S]*<\/main>/.exec(html)![0]).not.toMatch(/aui-bone|aria-busy|aui-confirm__actions|<button/);
});

// The live card, not the server's skeleton: the skeleton has the same card and tile classes, and goes away at mount.
const LIVE_CARD = ".aui-kpi[data-state=ready] .aui-kpi__card";
const LIVE_TILE = ".aui-kpi[data-state=ready] .aui-kpi__tile";

/** Every page: its path, the live root once mounted, and a part that shows the live component is up (compact: how many of it a chat's card has). */
const PAGES = [
  // Every part (subtitle, deltas, trends, footer) …
  { path: "", root: ".aui-kpi[data-state=ready]", live: ".aui-kpi__tile", count: 4 },
  // … and none of them.
  { path: "minimal", root: ".aui-kpi[data-state=ready]", live: ".aui-kpi__tile", count: 3 },
  { path: "long-numbers", root: ".aui-kpi[data-state=ready]", live: LIVE_TILE, count: 4 },
  { path: "confirm", root: ".aui-confirm[data-state=ready]", live: ".aui-confirm__row", count: 3 },
  // 8 changes: in a chat the first 5, and arrows to the rest.
  { path: "confirm-long", root: ".aui-confirm[data-state=ready]", live: ".aui-confirm[data-state=ready] .aui-confirm__row", count: 8, compact: 5 },
  { path: "confirm-long-rtl", root: ".aui-confirm[data-state=ready]", live: ".aui-confirm[data-state=ready] .aui-confirm__row", count: 3 },
  // 200% zoom: the card is half as wide as the window, a chat's.
  { path: "confirm-long-zoom", root: ".aui-confirm[data-state=ready]", live: ".aui-confirm[data-state=ready] .aui-confirm__row", count: 8, compact: 5 },
  // Answered before (a saved chat): one line.
  { path: "confirm-done", root: ".aui-confirm[data-state=ready]", live: ".aui-confirm__done", count: 1 },
  { path: "confirm-cancelled", root: ".aui-confirm[data-state=ready]", live: ".aui-confirm__cancelled", count: 1 },
  // The canvas in its panel (a fixed-size box): it fills the panel, before and after mount.
  { path: "onboarding", root: ".aui-onboarding[data-state=ready]", live: ".aui-onboarding__step", count: 5 },
  // As wide as the window: the canvas on a desktop, "Open on a computer" on a phone.
  { path: "onboarding-wide", root: ".aui-onboarding[data-state=ready]", live: ".aui-onboarding__step, .aui-canvas-card", count: 5, compact: 1 },
  { path: "onboarding-card", root: ".aui-onboarding[data-state=ready]", live: ".aui-canvas-card", count: 1 },
  // ThemeProvider without a nonce (the theme goes on at mount).
  { path: "theme", root: ".aui-kpi[data-state=ready]", live: ".aui-kpi__tile", count: 4 },
] as const;

test("long numbers: the server's first frame has the live card's tiles, in the same places and sizes, from a phone up", async ({ browser }) => {
  const tiles = (page: Page, root: string) => page.locator(`${root} .aui-kpi__tile`).evaluateAll((els) => {
    const from = els[0]!.parentElement!.getBoundingClientRect(); // the skeleton's card may still be sliding in
    return els.map((el) => { const r = el.getBoundingClientRect(); return [r.x - from.x, r.y - from.y, r.width, r.height]; });
  });
  const at = async (width: number, javaScriptEnabled: boolean) => {
    const ctx = await browser.newContext({ javaScriptEnabled, viewport: { width, height: 900 } });
    const page = await ctx.newPage();
    await page.goto(URL_ + "long-numbers");
    if (javaScriptEnabled) await expect(page.locator(LIVE_TILE)).toHaveCount(4);
    const out = await tiles(page, javaScriptEnabled ? ".aui-kpi[data-state=ready]" : ".aui-ssr");
    await ctx.close();
    return out;
  };
  for (const width of [320, 360, 390, 414, 440, 480, 560, 600, 640, 768]) {
    const live = await at(width, true);
    expect(live).toHaveLength(4);
    const server = await at(width, false);
    expect(server).toHaveLength(4);
    // Not by more than 1px, measured unrounded.
    const moved = server.filter((tile, i) => tile.some((x, k) => Math.abs(x - live[i]![k]!) > 1));
    expect(moved, `a ${width}px window: the live tiles are at ${JSON.stringify(live)}`).toEqual([]);
  }
});

/** How many of a page's part the live card has in a window this wide. */
const liveCount = (p: (typeof PAGES)[number], width: number) => ("compact" in p && (width < 640 || p.path.endsWith("zoom")) ? p.compact : p.count);

/**
 * WebKit compares a container's width in zoomed px with the px of an @container rule, so inside an element with CSS zoom
 * the server's frame takes the desktop layout on a card from 320 to 640px at zoom 2. (The live card measures itself, and is right.)
 */
const zoomLimit = (browserName: string, path: string) => browserName === "webkit" && path.endsWith("zoom");

for (const path of ["confirm", "confirm-long", "confirm-long-rtl", "confirm-long-zoom"]) {
  test(`Confirm doesn't move when it loads: rows, buttons and height are the live card's, 280 to 500 px and wide (/${path})`, async ({ browser, browserName }) => {
    test.setTimeout(90_000);
    /** Each part's box in the card, in the card's own px, by the card's width. */
    const boxes = async (javaScriptEnabled: boolean) => {
      const ctx = await browser.newContext({ javaScriptEnabled, viewport: { width: 1000, height: 900 } });
      const page = await ctx.newPage();
      await page.goto(URL_ + path);
      const root = page.locator(javaScriptEnabled ? ".aui-confirm[data-state=ready]" : ".aui-ssr");
      // The server sends the chat's drawing and the wide one; the page's width shows one of them.
      await expect(root.locator(".aui-confirm__row:visible").first()).toBeVisible();
      const margin = 16 / (path.endsWith("zoom") ? 2 : 1); // the body's
      const zoom = path.endsWith("zoom") ? 2 : 1, out: Record<number, unknown> = {};
      // 680, not 640: a live card that grows takes the wide layout a little past 640, so one on the edge doesn't flicker.
      for (const card of [...Array.from({ length: 28 }, (_, i) => 280 + i * 8), 500, 560, 680]) {
        await page.setViewportSize({ width: (card + margin) * zoom, height: 900 });
        const read = () => root.evaluate((el, zoom) => {
          const shown = [...el.querySelectorAll<HTMLElement>(".aui-card")].filter((c) => c.offsetParent);
          if (shown.length !== 1) throw new Error(`${shown.length} cards show`);
          el = shown[0]!;
          const at = el.getBoundingClientRect(); // the card: the skeleton's may still be sliding in
          const parts = [...el.querySelectorAll(".aui-confirm__alert, .aui-confirm__row, .aui-confirm__impact, .aui-confirm__type, .aui-input, .aui-confirm__actions > *")];
          return { width: at.width / zoom, height: at.height / zoom, parts: parts.map((p) => { const r = p.getBoundingClientRect(); return [p.className.split(" ").filter((c) => /^aui-confirm__|aui-input/.test(c)).pop(), (r.top - at.top) / zoom, r.height / zoom]; }) };
        }, zoom);
        // The live card hears of its new width a frame later.
        if (javaScriptEnabled) await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        let last = await read();
        if (javaScriptEnabled) await expect.poll(async () => { const now = await read(), same = JSON.stringify(now) === JSON.stringify(last); last = now; return same; }, { intervals: [60, 60, 100] }).toBe(true);
        out[card] = last;
      }
      await ctx.close();
      return out as Record<number, { width: number; height: number; parts: [string, number, number][] }>;
    };
    const server = await boxes(false), live = await boxes(true);
    const moves: string[] = [];
    for (const [w, l] of Object.entries(live)) {
      // There the server shows the wide drawing. Below 320px, and from 640px, the two are the same again.
      if (zoomLimit(browserName, path) && Number(w) >= 320 && Number(w) < 640) continue;
      const s = server[Number(w)]!;
      expect(s.parts.map(([name]) => name), `${w}px: the same parts`).toEqual(l.parts.map(([name]) => name));
      expect(s.width).toBeCloseTo(l.width, 0);
      if (Math.abs(s.height - l.height) > 2) moves.push(`${Math.round(l.width)}px: the card is ${Math.round(s.height)}px high, then ${Math.round(l.height)}px`);
      l.parts.forEach(([name, top, height], i) => {
        const [, t, h] = s.parts[i] ?? ["", NaN, NaN];
        if (!(Math.abs(t - top) <= 2 && Math.abs(h - height) <= 1)) moves.push(`${Math.round(l.width)}px: ${name} ${i} at ${Math.round(t)}, ${Math.round(h)}px high, then at ${Math.round(top)}, ${Math.round(height)}px`);
      });
    }
    expect(moves).toEqual([]);
  });
}

/** Records the page's CSP violations (from before the first byte is parsed). */
async function cspViolations(page: Page) {
  await page.addInitScript(() => {
    (window as any).__csp = [];
    document.addEventListener("securitypolicyviolation", (e) => (window as any).__csp.push(`${e.violatedDirective}: ${e.sample || e.blockedURI}`));
  });
  return () => page.evaluate(() => (window as any).__csp as string[]);
}

for (const p of PAGES) {
  test(`the server HTML has no inline style attribute, under a strict CSP header (/${p.path})`, async ({ request }) => {
    const res = await request.get(URL_ + p.path);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-security-policy"]).toBe("style-src 'self'");
    const html = await res.text();
    expect(html).toContain("aui-ssr");
    expect(html.match(/<[a-z][^>]*\sstyle=("[^"]*"|'[^']*')/gi) ?? []).toEqual([]);
  });

  for (const width of [1000, 375]) {
    test(`the server skeleton is the live size, no layout shift on mount (/${p.path}, ${width}px)`, async ({ browser, browserName }) => {
      // An expected failure, not a skip: it reports when WebKit has it right.
      test.fail(zoomLimit(browserName, p.path) && width === 1000, "WebKit: @container under CSS zoom");
      // Without JavaScript: the server's skeleton. With it: the live component after mount.
      const noJs = await browser.newContext({ javaScriptEnabled: false, viewport: { width, height: 900 } });
      const p1 = await noJs.newPage();
      await p1.goto(URL_ + p.path);
      const skeleton = await p1.locator(".aui-ssr").boundingBox();
      await noJs.close();
      const js = await browser.newContext({ viewport: { width, height: 900 } });
      const p2 = await js.newPage();
      await p2.goto(URL_ + p.path);
      await expect(p2.locator(p.live)).toHaveCount(liveCount(p, width));
      await expect(p2.locator(".aui-ssr")).toHaveCount(0);
      const live = await p2.locator(p.root).boundingBox();
      const { size, room } = await p2.locator(p.root).evaluate((el) => ({ size: (el as HTMLElement).dataset.size, room: (el as HTMLElement).offsetWidth }));
      await js.close();
      expect(size, `${room}px wide`).toBe(room < (/Canvas|onboarding/i.test(p.root) ? 520 : 640) ? "compact" : "full");
      expect(skeleton, "the server sent a skeleton").toBeTruthy();
      expect(Math.abs(skeleton!.width - live!.width), `skeleton ${skeleton!.width}px wide vs live ${live!.width}px`).toBeLessThanOrEqual(1);
      expect(Math.abs(skeleton!.height - live!.height), `skeleton ${skeleton!.height}px vs live ${live!.height}px`).toBeLessThanOrEqual(2);
    });
  }

  test(`hydrates with no hydration warning, no console error and no CSP violation (/${p.path})`, async ({ page }) => {
    const problems = watch(page);
    const violations = await cspViolations(page);
    await page.goto(URL_ + p.path);
    await expect(page.locator(p.live)).toHaveCount(liveCount(p, 1280));
    await page.waitForTimeout(300);
    expect(problems).toEqual([]);
    expect(await violations()).toEqual([]);
    expect(serverLog).not.toMatch(SERVER_ERRORS);
  });
}

/** Holds Next's JavaScript until release(), so the page shows what the server sent (before hydration). */
async function holdScripts(page: Page) {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  await page.route("**/_next/static/**/*.js", async (route) => { await gate; await route.continue(); });
  return release;
}

const paper = (page: Page, sel: string) => page.locator(sel).first().evaluate((el) => getComputedStyle(el).backgroundColor);

/** Records the paper of every card in every frame, from the first byte on: a flash is one color more. */
async function recordPapers(page: Page) {
  await page.addInitScript(() => {
    const seen = ((window as any).__papers = [] as string[]);
    const frame = () => {
      for (const el of document.querySelectorAll(".aui-kpi .aui-card")) {
        const color = getComputedStyle(el).backgroundColor;
        if (!seen.includes(color)) seen.push(color);
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  return () => page.evaluate(() => (window as any).__papers as string[]);
}

for (const [name, setup] of [
  ["the user's saved choice (dark) in localStorage", { stored: "dark", scheme: "light" }],
  ["mode auto with a dark OS setting", { stored: null, scheme: "dark" }],
] as const) {
  test(`no dark-mode flash: ${name}`, async ({ browser }) => {
    const ctx = await browser.newContext({ colorScheme: setup.scheme });
    if (setup.stored) await ctx.addInitScript((m) => localStorage.setItem("aui-mode", m), setup.stored);
    const page = await ctx.newPage();
    const problems = watch(page);
    const papers = await recordPapers(page);
    const release = await holdScripts(page);
    await page.goto(URL_, { waitUntil: "commit" });
    // First paint: only the server HTML and the pre-paint snippet have run.
    await expect(page.locator(".aui-ssr .aui-card")).toHaveCount(1);
    expect(await paper(page, ".aui-ssr .aui-card")).toBe(DARK_PAPER);
    release();
    await expect(page.locator(LIVE_TILE)).toHaveCount(4);
    expect(await paper(page, LIVE_CARD)).toBe(DARK_PAPER);
    await page.waitForTimeout(300);
    expect(await papers(), "the card's paper in every frame, skeleton and live").toEqual([DARK_PAPER]);
    expect(problems).toEqual([]);
    await ctx.close();
  });
}

test("without a saved choice and a light OS setting it stays light (the snippet doesn't force dark)", async ({ browser }) => {
  const ctx = await browser.newContext({ colorScheme: "light" });
  const page = await ctx.newPage();
  await page.goto(URL_);
  await expect(page.locator(LIVE_TILE)).toHaveCount(4);
  expect(await paper(page, LIVE_CARD)).toBe(LIGHT_PAPER);
  await ctx.close();
});

// ThemeProvider under a strict policy. With the page's nonce (/theme-nonce): the variables are in the server HTML as a
// <style nonce>, so the skeleton is themed before hydration and the browser refuses nothing. Without one (/theme): no
// inline style at all; the default paper shows until mount (the documented cost), then the theme.
const THEMED_PAPER = "rgb(253, 246, 227)"; // tests/fixtures/next/app/theme.js

test("ThemeProvider with a nonce: the server HTML has a <style nonce> and no style attribute; the page's policy has the nonce", async ({ request }) => {
  const res = await request.get(URL_ + "theme-nonce");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-security-policy"]).toBe(CSP_NONCE);
  const html = await res.text();
  expect(html.match(/<[a-z][^>]*\sstyle=("[^"]*"|'[^']*')/gi) ?? []).toEqual([]);
  expect(html).toContain(`<style nonce="${NONCE}">`);
  expect(html).toContain("--aui-paper:#fdf6e3;");
});

for (const [path, before] of [["theme-nonce", THEMED_PAPER], ["theme", LIGHT_PAPER]] as const) {
  test(`ThemeProvider (/${path}): paper ${before === THEMED_PAPER ? "themed" : "default"} before hydration, themed after; no CSP violation, no warning`, async ({ browser }) => {
    const ctx = await browser.newContext({ colorScheme: "light" });
    const page = await ctx.newPage();
    const problems = watch(page);
    const violations = await cspViolations(page);
    const release = await holdScripts(page);
    await page.goto(URL_ + path, { waitUntil: "commit" });
    // What the server sent, before any of Next's scripts.
    await expect(page.locator(".aui-ssr .aui-card")).toHaveCount(1);
    expect(await paper(page, ".aui-ssr .aui-card")).toBe(before);
    release();
    await expect(page.locator(LIVE_TILE)).toHaveCount(4);
    // With a nonce the live card is themed from its first frame; without one the variables land during hydration.
    if (path === "theme-nonce") expect(await paper(page, LIVE_CARD)).toBe(THEMED_PAPER);
    else await expect.poll(() => paper(page, LIVE_CARD)).toBe(THEMED_PAPER);
    await page.waitForTimeout(300);
    expect(problems).toEqual([]);
    expect(await violations()).toEqual([]);
    await ctx.close();
  });
}
