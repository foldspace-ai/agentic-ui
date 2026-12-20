// The classic CDN script adds only window.AgenticUI (and registers the elements).
import { expect, test } from "@playwright/test";

test("agentic-ui.js adds only window.AgenticUI", async ({ page }) => {
  await page.goto("/tests/fixtures/purity/");
  const before = await page.evaluate(() => Object.getOwnPropertyNames(window));
  await page.addScriptTag({ url: "/dist/cdn/agentic-ui.js" });
  const after = await page.evaluate(() => Object.getOwnPropertyNames(window));
  expect(after.filter((k) => !before.includes(k))).toEqual(["AgenticUI"]);
  expect(await page.evaluate(() => !!customElements.get("aui-kpi-tiles"))).toBe(true);
  expect(await page.evaluate(() => Object.keys((window as any).AgenticUI).sort())).toEqual(
    expect.arrayContaining(["KpiTiles", "applyTheme", "validate", "defineElements"]));
});

test("agentic-ui.mjs adds nothing to window", async ({ page }) => {
  await page.goto("/tests/fixtures/purity/");
  const before = await page.evaluate(() => Object.getOwnPropertyNames(window));
  await page.evaluate((u) => import(u), "/dist/cdn/agentic-ui.mjs");
  const after = await page.evaluate(() => Object.getOwnPropertyNames(window));
  expect(after.filter((k) => !before.includes(k))).toEqual([]);
});
