// Browser zoom 200% (a 1280 px window shows 640 CSS px at twice the density), Windows high contrast
// (forced-colors: active) and reduced motion. Text stays readable (nothing clipped, no sideways scroll), the focus ring
// is visible on every control, and with reduced motion no animation or transition runs and no frame loop is left.
import { expect, test, type Page } from "@playwright/test";
import { countLive } from "./live-count.ts";

const open = async (page: Page) => {
  await page.goto("/tests/fixtures/modes/");
  await page.waitForFunction(() => (window as any).ready);
  await page.evaluate(() => document.fonts.ready);
};

/** The numbers have counted up to their final value. Before that a shorter one fits where the real one doesn't. */
const counted = (page: Page) => expect(page.locator(".aui-kpi__value").first()).toHaveText("$1,284,000");

/** Text that is cut off: an element that clips (overflow hidden / clip) holding more than it shows. */
const clipped = (page: Page) => page.evaluate(() => {
  const out: string[] = [];
  for (const el of document.querySelectorAll<HTMLElement>(".aui *")) {
    if (el.closest(".aui-sr") || el.closest("[aria-hidden='true']")) continue; // screen-reader text, decoration
    const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
    if (!text) continue;
    const cs = getComputedStyle(el);
    const clips = /hidden|clip/.test(cs.overflowX + cs.overflowY);
    if (!clips) continue;
    // A one-line label that ends in "…" on purpose is readable in full from its title (KpiTiles' labels).
    if (cs.textOverflow === "ellipsis" && el.title) continue;
    if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) out.push(`${el.className}: "${el.textContent!.trim().slice(0, 40)}"`);
  }
  if (document.documentElement.scrollWidth > innerWidth + 1) out.push(`the page scrolls sideways (${document.documentElement.scrollWidth} > ${innerWidth})`);
  return out;
});

/** Tabs through every control; returns the ones without a visible focus ring. */
const focusRings = async (page: Page, browserName: string) => {
  const count = await page.evaluate(() => [...document.querySelectorAll(".aui a[href], .aui button:not([disabled]), .aui input:not([disabled])")].filter((el) => (el as HTMLElement).offsetParent !== null).length);
  const missing: string[] = [];
  let seen = 0;
  for (let i = 0; i < count + 2; i++) {
    await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
    const f = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || !el.closest(".aui")) return null;
      const s = getComputedStyle(el);
      const outline = s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0 && !/rgba\(\d+, \d+, \d+, 0\)|transparent/.test(s.outlineColor);
      return { name: `${el.className} "${(el.textContent ?? "").trim().slice(0, 20)}"`, ring: outline || s.boxShadow !== "none" };
    });
    if (!f) continue;
    seen++;
    if (!f.ring) missing.push(f.name);
  }
  return { count, seen, missing };
};

test("zoom 200%: readable, nothing clipped, no sideways scroll, focus visible", async ({ browser, browserName, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 640, height: 400 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  await open(page);
  await counted(page);
  expect(await clipped(page)).toEqual([]);
  const f = await focusRings(page, browserName);
  expect(f.seen).toBeGreaterThanOrEqual(f.count);
  expect(f.missing).toEqual([]);
  await context.close();
});

test("CSS zoom 200% on the page: readable, nothing clipped", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  await page.evaluate(() => { document.documentElement.style.zoom = "2"; });
  await counted(page);
  expect(await clipped(page)).toEqual([]);
});

test("forced colors (Windows high contrast): controls keep a visible edge and text, focus visible", async ({ page, browserName }) => {
  // Forced colors is a Windows mode of Chromium-based browsers and Firefox; Safari has none, and WebKit's emulation
  // only flips the media query without forcing any color, so there is nothing real to check there.
  test.skip(browserName === "webkit", "Safari has no forced-colors mode");
  await page.emulateMedia({ forcedColors: "active" });
  await open(page);
  expect(await page.evaluate(() => matchMedia("(forced-colors: active)").matches)).toBe(true);
  // Every button and input is told apart from the page by a border or an outline the system colors draw, and its
  // text color differs from its background.
  const bad = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".aui button, .aui input, .aui a.aui-btn")]
    .filter((el) => el.offsetParent !== null)
    .flatMap((el) => {
      const s = getComputedStyle(el);
      const transparent = (c: string) => c === "transparent" || /rgba\(\d+, \d+, \d+, 0\)/.test(c);
      const edge = (parseFloat(s.borderTopWidth) > 0 && s.borderTopStyle !== "none" && !transparent(s.borderTopColor)) || el.matches("a, .aui-onboarding__toggle");
      const problems = [];
      if (!edge && !el.matches(".aui-btn--link")) problems.push("no visible edge");
      if (s.color === s.backgroundColor) problems.push("text color = background");
      return problems.map((p) => `${el.className}: ${p}`);
    }));
  expect(bad).toEqual([]);
  const f = await focusRings(page, browserName);
  expect(f.missing).toEqual([]);
});

test("reduced motion: no animation or transition runs, no frame loop, nothing counts up", async ({ page }) => {
  await page.addInitScript(countLive);
  // Control: without the setting the cards animate in and the numbers count up, so the check below can fail.
  await open(page);
  expect(await page.evaluate(() => document.getAnimations().length), "animations with motion on").toBeGreaterThan(0);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  const state = await page.evaluate(() => ({
    animations: document.getAnimations().map((a) => (a as CSSAnimation).animationName ?? (a as CSSTransition).transitionProperty ?? a.constructor.name),
    live: (window as any).__live(),
    values: [...document.querySelectorAll(".aui-kpi__value")].map((v) => v.textContent),
  }));
  expect(state.animations).toEqual([]);
  expect(state.live.frames, "animation frames requested").toBe(0);
  expect(state.values[0], "the final value, not a count from 0").not.toMatch(/^\$?0(\.0+)?$/);
  // Hovering and pressing start no transition either.
  await page.locator(".aui-btn--primary").first().hover();
  await page.locator(".aui-kpi__tile").first().hover();
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});
