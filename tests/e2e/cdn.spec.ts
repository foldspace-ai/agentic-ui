// A plain HTML page with the script tag and <aui-kpi-tiles>, then the same through an import map.
import { expect, test } from "@playwright/test";

for (const [name, url] of <[string, string][]>[["script tag (agentic-ui.js)", "/tests/fixtures/static/"], ["import map (agentic-ui.mjs)", "/tests/fixtures/cdn-esm/"]]) {
  test(`${name}: renders, and the DOM event carries the same detail the callback gets`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(url);
    const tag = page.locator("#tag");
    await expect(tag.locator(".aui-kpi__title")).toHaveText("Pipeline this quarter");
    await expect(tag.locator(".aui-kpi__tile")).toHaveCount(4);
    await expect(tag.locator(".aui-kpi__value").first()).toHaveText("$1,284,000");
    await expect(page.locator("#js .aui-kpi__tile")).toHaveCount(4);
    await tag.locator("a.aui-kpi__link").click();
    await page.locator("#js a.aui-kpi__link").click();
    const { events, callbacks } = await page.evaluate(() => ({ events: (window as any).events, callbacks: (window as any).callbacks }));
    expect(events).toEqual([{ href: "/reports/pipeline" }]);
    expect(callbacks).toEqual(events);
    expect(page.url()).toContain(url); // both prevented: no navigation
    expect(errors).toEqual([]);
  });
}

test("import map: the ESM build exports the same API as npm (validate works)", async ({ page }) => {
  await page.goto("/tests/fixtures/cdn-esm/");
  await page.waitForFunction(() => (window as any).ready);
  expect(await page.evaluate(() => (window as any).issues)).toEqual([]);
});
