// A page with hostile globals: Trusted Types enforced (require-trusted-types-for 'script'), a CSP without
// 'unsafe-eval', an AMD define (the classic script must not register as an AMD module), a jQuery, enumerable patches on
// Array.prototype and Object.prototype, and a wrapper over customElements.define. Every component works, the flow
// events fire, and nothing is refused: no eval, no new Function, no HTML string sink.
import { expect, test } from "@playwright/test";
import { readdirSync, readFileSync } from "node:fs";
import { COMPONENTS } from "./components.ts";

/** KpiTiles is <aui-kpi-tiles>, OnboardingCanvas.Card <aui-onboarding-canvas-card>. */
const TAGS = COMPONENTS.map((name) => `aui${name.replace(".", "").replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`);

test("every component works on a page with hostile globals, and the page's policies refuse nothing", async ({ page, browserName }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/tests/fixtures/hostile-globals/");
  await page.waitForFunction(() => (window as any).ready);

  // The classic script set window.AgenticUI and registered its tags through the page's wrapper, not as an AMD module.
  const log = await page.evaluate(() => ({ ...(window as any).log, api: typeof (window as any).AgenticUI?.KpiTiles?.mount, jq: (window as any).$?.fn?.jquery }));
  expect(log.api).toBe("function");
  expect(log.defineCalls, "AMD define() calls").toBe(0);
  expect([...log.definedTags].sort()).toEqual([...TAGS].sort());
  expect(log.jq).toBe("1.12.4-standin");

  // Every component rendered, as tags and from JS.
  await expect(page.locator("#kpi .aui-kpi__tile")).toHaveCount(4);
  await expect(page.locator("#js-kpi .aui-kpi__tile")).toHaveCount(4);
  await expect(page.locator("#confirm .aui-confirm__row")).toHaveCount(3);
  await expect(page.locator("#js-confirm .aui-confirm__row")).toHaveCount(3);
  await expect(page.locator("#onb .aui-onboarding__step")).toHaveCount(5);
  await expect(page.locator("#card .aui-canvas-card")).toHaveCount(1);
  await expect(page.locator("#js-onb .aui-onboarding__step")).toHaveCount(5);

  // They work: confirm, type-to-confirm, a step's button, "I've done this".
  await page.locator("#confirm .aui-confirm__confirm").click();
  await expect(page.locator("#confirm .aui-confirm__doneTitle")).toBeVisible();
  await page.locator("#js-confirm .aui-confirm__input").fill("delete");
  await page.locator("#js-confirm .aui-confirm__confirm").click();
  await expect(page.locator("#js-confirm .aui-confirm__doneTitle")).toBeVisible();
  await page.locator("#js-onb .aui-onboarding__cta").first().click();
  await page.locator("#onb .aui-onboarding__markDone").click();
  await expect(page.locator('#onb .aui-onboarding__step[data-state="done"]')).toHaveCount(3);
  const { events, tracks } = await page.evaluate(() => ({ events: (window as any).events as string[], tracks: (window as any).tracks as string[] }));
  expect(events.filter((e) => e === "aui-submit")).toHaveLength(2);
  expect(events).toContain("aui-step-click");
  expect(events).toContain("aui-data-change");
  // The flow events fire under the same globals.
  for (const t of ["KpiTiles:shown", "Confirm:shown", "Confirm:confirmed", "OnboardingCanvas:shown", "OnboardingCanvas:cta_clicked", "OnboardingCanvas:step_done"]) {
    expect(tracks, t).toContain(t);
  }

  // Nothing was refused (an eval, a new Function, an HTML string into a sink) and nothing threw.
  const after = await page.evaluate(() => (window as any).log);
  expect(after.violations).toEqual([]);
  expect(after.errors).toEqual([]);
  expect(errors).toEqual([]);

  // The page really enforces its policies: an HTML string into innerHTML is refused here (where the browser has
  // Trusted Types), and eval is refused everywhere.
  await page.locator("#probe").click();
  const enforced = await page.evaluate(() => (window as any).enforced as { tt: boolean; html: boolean; evaluated: boolean });
  expect(enforced.evaluated, "eval allowed: the fixture's CSP is not strict").toBe(false);
  if (enforced.tt) expect(enforced.html, "innerHTML allowed: Trusted Types not enforced").toBe(false);
  else test.info().annotations.push({ type: "trusted types", description: `${browserName} has no Trusted Types; the CSP part still ran` });
});

test("the shipped bundles contain no eval and no Function constructor", () => {
  const files = ["cdn/agentic-ui.js", "cdn/agentic-ui.mjs", "cdn/agentic-ui-inline.mjs", "index.js", "elements.js", "react.js", "inline.js", "reporter.js", ...readdirSync("dist/chunks").map((f) => `chunks/${f}`)];
  for (const f of files) {
    const code = readFileSync(`dist/${f}`, "utf8");
    expect(code, f).not.toMatch(/\beval\b/);
    expect(code, f).not.toMatch(/\bFunction\s*\(/);
    expect(code, f).not.toMatch(/\.innerHTML\s*=|\.outerHTML\s*=|insertAdjacentHTML|document\.write/);
  }
});
