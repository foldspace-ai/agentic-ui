// dir="rtl" and he-IL: the layout mirrors, arrows flip, numbers are in Israeli format.
import { expect, test } from "@playwright/test";

test("mirrors: the icon chip sits on the right of the title, the link arrow points left, Israeli numbers", async ({ page }) => {
  await page.goto("/tests/fixtures/rtl/");
  await expect(page.locator(".aui-kpi__tile")).toHaveCount(4);
  const m = await page.evaluate(() => {
    const box = (s: string) => document.querySelector(s)!.getBoundingClientRect();
    const chev = document.querySelector(".aui-kpi__link .aui-icon")!;
    const firstTile = box(".aui-kpi__tile:nth-child(1)");
    const secondTile = box(".aui-kpi__tile:nth-child(2)");
    return {
      chipRight: box(".aui-kpi__icon").right, titleRight: box(".aui-kpi__title").right,
      chevronScale: getComputedStyle(chev).scale,
      firstTileX: firstTile.x, secondTileX: secondTile.x,
      value: document.querySelector(".aui-kpi__value")!.textContent,
      lang: document.querySelector(".aui-kpi")!.closest("[lang]")!.getAttribute("lang"),
    };
  });
  expect(m.chipRight).toBeGreaterThan(m.titleRight); // chip first, on the right
  expect(m.chevronScale).toBe("-1 1");
  expect(m.firstTileX).toBeGreaterThan(m.secondTileX); // tiles flow right to left
  expect(m.value).toBe(new Intl.NumberFormat("he-IL", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(1284000));
  expect(m.lang).toBe("he-IL");
});

test("in LTR the same arrow is not flipped", async ({ page }) => {
  await page.goto("/tests/fixtures/static/");
  await expect(page.locator("#tag .aui-kpi__link .aui-icon")).toHaveCSS("scale", "none");
});
