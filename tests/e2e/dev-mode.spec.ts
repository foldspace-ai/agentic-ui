// The CDN files have no bundler after them: development warnings are off, and globalThis.AUI_DEV = true (set before the
// script) turns them on.
import { expect, test, type Page } from "@playwright/test";

async function warningsFor(page: Page, aui: boolean): Promise<string[]> {
  const warnings: string[] = [];
  page.on("console", (m) => { if (m.type() === "warning") warnings.push(m.text()); });
  await page.goto("/tests/fixtures/purity/");
  if (aui) await page.evaluate(() => { (globalThis as any).AUI_DEV = true; });
  await page.addScriptTag({ url: "/dist/cdn/agentic-ui.js" });
  await page.evaluate(() => {
    const el = document.body.appendChild(document.createElement("div"));
    (window as any).AgenticUI.KpiTiles.mount(el, { data: { title: "T", metrics: [{ label: "A", value: "x" }, { label: 3, value: 1 }] }, labels: { nope: "x" } });
  });
  await expect(page.locator(".aui-kpi__tile")).toHaveCount(1);
  return warnings;
}

test("CDN: no development warnings by default", async ({ page }) => {
  expect(await warningsFor(page, false)).toEqual([]);
});

test("CDN: AUI_DEV = true turns them on", async ({ page }) => {
  const w = await warningsFor(page, true);
  expect(w.some((t) => t.includes('unknown label "nope"'))).toBe(true);
  expect(w.some((t) => t.includes("data.metrics[1].label"))).toBe(true);
});
