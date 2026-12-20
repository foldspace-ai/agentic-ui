// The rules every component keeps, in every example of ./testing (typical data, empty, error, loading and its own ones):
// no serious accessibility issue, all of it reached by keyboard with a visible focus, a phone, zoom 200% and 320 px, Windows
// high contrast, reduced motion, a strict CSP. The components come from the library's own list, so a new one is in here by itself.
// What only one component does is in its own spec.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { COMPONENTS } from "./components.ts";
import { countLive } from "./live-count.ts";

const open = async (page: Page, component: string, query = "", file = "") => {
  await page.goto(`/tests/fixtures/every/${file}?c=${component}${query}`);
  await page.waitForFunction(() => (window as any).ready);
  await page.evaluate(async () => {
    await document.fonts.ready;
    for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r)); // it has heard of its width
  });
  expect(await page.locator("section .aui").count(), "examples on the page").toBeGreaterThanOrEqual(query.includes("only=") ? 1 : 4);
};

/** Text that is cut off (an element that clips and holds more than it shows), and a page that scrolls sideways. */
const cutOff = (page: Page) => page.evaluate(() => {
  const out: string[] = [];
  for (const el of document.querySelectorAll<HTMLElement>(".aui *")) {
    if (el.closest(".aui-sr, [aria-hidden='true'], svg") || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())) continue;
    const s = getComputedStyle(el);
    if (!/hidden|clip/.test(s.overflowX + s.overflowY)) continue;
    if (s.textOverflow === "ellipsis" && el.title) continue; // one line on purpose, readable in full from its title
    if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) out.push(`${el.closest("section")!.id}: ${el.className} "${el.textContent!.trim().slice(0, 40)}"`);
  }
  if (document.documentElement.scrollWidth > innerWidth + 1) out.push(`the page scrolls sideways: ${document.documentElement.scrollWidth} > ${innerWidth}`);
  return out;
});

/** Tabs through the page: the controls Tab never reached, and the ones without a visible focus ring. */
const tabThrough = async (page: Page, browserName: string) => {
  const count = await page.evaluate(() => {
    const groups = new Set<string>();
    const stops = [...document.querySelectorAll<HTMLElement>(".aui :is(a[href], button, input, select, textarea, summary, [tabindex], [contenteditable='true'])")].filter((el) => {
      if (el.tabIndex < 0 || el.matches(":disabled") || !el.getClientRects().length || getComputedStyle(el).visibility === "hidden" || el.closest("[inert]")) return false;
      if (el.matches("[contenteditable='true'] a")) return false; // text being edited: no browser tabs to its links
      if (!el.matches("input[type=radio]")) return true;
      const { name, checked } = el as HTMLInputElement; // a radio group is one stop: the chosen one, or the first
      if (!checked && document.querySelector(`input[type=radio][name="${CSS.escape(name)}"]:checked`)) return false;
      return groups.has(name) ? false : !!groups.add(name);
    });
    (window as any).stops = stops;
    // Chromium stops at each part of a date or a time, and at its calendar button.
    return stops.length + 6 * stops.filter((el) => el.matches("input:is([type=date], [type=time], [type=datetime-local], [type=month], [type=week])")).length;
  });
  const missing = new Set<string>();
  for (let i = 0; i < count + 2; i++) {
    // Safari moves focus to links and buttons with Option+Tab.
    await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
    const bare = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el?.closest(".aui")) return null;
      (window as any).stops = (window as any).stops.filter((x: Element) => x !== el);
      const ring = (x: Element) => {
        const s = getComputedStyle(x);
        return s.boxShadow !== "none" || (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0 && !/rgba\(\d+, \d+, \d+, 0\)|transparent/.test(s.outlineColor));
      };
      const editor = el.closest(".aui-code__editor"); // the code scrolls inside its editor: the ring is around that
      return ring(el) || (editor && ring(editor)) ? null : `${el.closest("section")!.id}: ${el.tagName} ${el.className} "${(el.textContent ?? "").trim().slice(0, 20)}"`;
    });
    if (bare) missing.add(bare);
  }
  const unreached = await page.evaluate(() => (window as any).stops.map((el: HTMLElement) => `${el.closest("section")!.id}: ${el.tagName} ${el.className}`) as string[]);
  return { unreached, withoutRing: [...missing] };
};
const ALL = { unreached: [], withoutRing: [] };

for (const component of COMPONENTS) {
  test.describe(component, () => {
    for (const mode of ["light", "dark"]) for (const dir of ["ltr", "rtl"]) {
      test(`no serious accessibility issue, ${mode} ${dir}`, async ({ page }) => {
        await open(page, component, `&mode=${mode}&dir=${dir}`);
        const { violations } = await new AxeBuilder({ page }).include("#app").analyze();
        expect(violations.filter((v) => v.impact === "serious" || v.impact === "critical").flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")}`))).toEqual([]);
      });
    }

    test("keyboard: Tab reaches every control and gets out again, with a visible focus", async ({ page, browserName }) => {
      await open(page, component);
      expect(await tabThrough(page, browserName)).toEqual(ALL);
    });

    for (const width of [320, 375]) {
      test(`a phone of ${width} px: nothing cut off, no sideways scroll, targets of 44 px, no zoom on typing`, async ({ browser, browserName, baseURL }) => {
        const context = await browser.newContext({ baseURL, viewport: { width, height: 812 }, hasTouch: true, deviceScaleFactor: 2, ...(browserName === "firefox" ? {} : { isMobile: true }) });
        const page = await context.newPage();
        await open(page, component);
        expect(await cutOff(page)).toEqual([]);
        expect(await page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".aui :is(a[href], button, [role=switch], select, input:not([type=checkbox], [type=radio]), textarea, label.aui-check, summary)")]
          .filter((el) => el.getClientRects().length && !el.closest(".aui-sr"))
          .flatMap((el) => {
            const { width, height } = el.getBoundingClientRect(), what = `${el.closest("section")!.id}: ${el.tagName} ${el.className} "${(el.textContent ?? "").trim().slice(0, 20)}"`;
            return [
              ...(width < 43.9 || height < 43.9 ? [`${what} is ${Math.round(width)}x${Math.round(height)}`] : []),
              // Safari on an iPhone zooms the page in when a field with smaller text gets the focus.
              ...(el.matches("input, select, textarea") && parseFloat(getComputedStyle(el).fontSize) < 16 ? [`${what} has text under 16px`] : []),
            ];
          }))).toEqual([]);
        await context.close();
      });
    }

    test("zoom 200%: nothing cut off, no sideways scroll", async ({ browser, baseURL }) => {
      const context = await browser.newContext({ baseURL, viewport: { width: 640, height: 400 }, deviceScaleFactor: 2 });
      const page = await context.newPage();
      await open(page, component);
      expect(await cutOff(page)).toEqual([]);
      await context.close();
    });

    test("Windows high contrast: buttons and fields have an edge, text is visible, focus too", async ({ page, browserName }) => {
      test.skip(browserName === "webkit", "Safari has no forced-colors mode");
      await page.emulateMedia({ forcedColors: "active" });
      await open(page, component);
      expect(await page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".aui :is(button, input, select, textarea, a.aui-btn)")].filter((el) => el.getClientRects().length && !el.closest(".aui-sr")).flatMap((el) => {
        // A radio or a checkbox that isn't painted itself: what the user sees is its label.
        const seen = getComputedStyle(el).opacity === "0" ? el.closest("label") ?? el : el;
        const s = getComputedStyle(seen), clear = (c: string) => c === "transparent" || /rgba\(\d+, \d+, \d+, 0\)/.test(c);
        const what = `${el.closest("section")!.id}: ${el.className}`;
        const needsEdge = el.matches(".aui-btn:not(.aui-btn--link), input, select, textarea"); // a row or a heading that is a button reads as text
        return [
          ...(needsEdge && (parseFloat(s.borderTopWidth) === 0 || s.borderTopStyle === "none" || clear(s.borderTopColor)) ? [`${what}: no edge`] : []),
          ...(s.color === s.backgroundColor ? [`${what}: text in the color of its background`] : []),
        ];
      }))).toEqual([]);
      expect(await tabThrough(page, browserName)).toEqual(ALL);
    });

    test("reduced motion: nothing moves", async ({ page }) => {
      await page.addInitScript(countLive);
      await page.addInitScript(() => {
        (window as any).started = 0;
        for (const e of ["animationstart", "transitionrun"]) addEventListener(e, () => { (window as any).started++; }, true);
      });
      // Control: without the setting every component's loading state moves, so the check below can fail. (Counted as it starts:
      // on a slow machine it is over before the test can look.)
      await page.goto(`/tests/fixtures/every/?c=${component}&motion=on&only=loading`);
      await expect.poll(() => page.evaluate(() => (window as any).started), "animations with motion on").toBeGreaterThan(0);
      await page.emulateMedia({ reducedMotion: "reduce" });
      for (const state of ["loading", "default"]) {
        await open(page, component, `&motion=on&only=${state}`);
        expect(await page.evaluate(() => document.getAnimations().map((a) => (a as CSSAnimation).animationName ?? a.constructor.name)), state).toEqual([]);
        expect(await page.evaluate(() => (window as any).__live().frames), `animation frames, ${state}`).toBe(0);
      }
    });

    for (const form of ["js", "tag"]) for (const only of ["", "bad"]) {
      test(`a strict CSP: no violation, no error (${form}${only && ", bad data"})`, async ({ page }) => {
        const errors: string[] = [];
        page.on("pageerror", (e) => errors.push(e.message));
        page.on("console", (m) => { if (m.type() === "error" && !/^\[agentic-ui\]/.test(m.text())) errors.push(m.text()); });
        await open(page, component, `&form=${form}${only && "&only=bad"}`, "csp.html");
        expect(await page.evaluate(() => (window as any).violations)).toEqual([]);
        expect(errors).toEqual([]);
      });
    }
  });
}
