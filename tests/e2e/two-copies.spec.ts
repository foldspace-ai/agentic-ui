// The library loaded twice (an embedded widget's copy and the app's): no error, one warning, both copies render.
import { expect, test } from "@playwright/test";

test("classic script + ES module on one page", async ({ page }) => {
  await page.goto("/tests/fixtures/two-copies/");
  await page.waitForFunction(() => (window as any).ready);
  await expect(page.locator("#tag .aui-kpi__tile")).toHaveCount(4);
  await expect(page.locator("#second .aui-kpi__tile")).toHaveCount(4);
  await expect(page.locator("body > div:last-of-type .aui-kpi__tile")).toHaveCount(4);
  const { warnings, errors } = await page.evaluate(() => ({ warnings: (window as any).warnings, errors: (window as any).errors }));
  expect(errors).toEqual([]);
  expect(warnings).toHaveLength(1);
  expect(warnings[0]).toContain("aui-kpi-tiles");
});

test("the classic script twice", async ({ page }) => {
  const warnings: string[] = [];
  const errors: string[] = [];
  page.on("console", (m) => { if (m.type() === "warning") warnings.push(m.text()); });
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/tests/fixtures/purity/");
  for (let i = 0; i < 2; i++) await page.addScriptTag({ url: `/dist/cdn/agentic-ui.js?copy=${i}` });
  await page.addStyleTag({ url: "/dist/agentic-ui.css" });
  await page.evaluate(() => {
    const el = document.createElement("aui-kpi-tiles") as any;
    el.data = { title: "Twice", metrics: [{ label: "A", value: 1 }, { label: "B", value: 2 }] };
    document.body.append(el);
  });
  await expect(page.locator(".aui-kpi__tile")).toHaveCount(2);
  expect(errors).toEqual([]);
  expect(warnings).toHaveLength(1);
});
