// A phone (375px, touch): no sideways scrolling, every tap target at least 44px.
import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });

const TARGETS = "a[href], button, [role=switch], select, input:not([type=checkbox]), textarea, label.aui-check, summary";

for (const [name, url] of <[string, string][]>[["KpiTiles", "/tests/fixtures/static/"], ["KpiTiles states and primitives", "/tests/fixtures/gallery/"]]) {
  test(`${name}: no horizontal scroll, targets ≥ 44px`, async ({ page }) => {
    await page.goto(url);
    await page.waitForSelector(".aui-kpi__tile");
    const { scrollWidth, clientWidth } = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
    const small = await page.evaluate((sel) => [...document.querySelectorAll(sel)]
      .filter((el) => el.closest(".aui") && (el as HTMLElement).offsetParent !== null)
      .map((el) => ({ el: `${el.tagName.toLowerCase()}.${(el.getAttribute("class") ?? "").split(" ")[0]} "${el.textContent?.trim().slice(0, 20)}"`, ...(({ width, height }) => ({ width, height }))(el.getBoundingClientRect()) }))
      .filter((r) => r.height < 44 || r.width < 44), TARGETS);
    expect(small).toEqual([]);
  });
}
