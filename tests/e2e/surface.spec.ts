// Dragging a panel back and forth across the 520px line: one switch per crossing, no flicker, state kept.
import { expect, test } from "@playwright/test";

test("switches once per crossing (40px hysteresis) and the open step stays open", async ({ page }) => {
  await page.goto("/tests/fixtures/surface/");
  await page.evaluate(() => (window as any).setWidth(700));
  await expect(page.locator(".aui")).toHaveAttribute("data-size", "full");
  await page.locator("li:nth-child(2) button").click();
  await expect(page.locator("li:nth-child(2) .detail")).toHaveText("Add two teammates.");
  const step = await page.locator("li:nth-child(2)").elementHandle();

  // Wobble around the line without crossing the band: nothing happens.
  for (const w of [530, 515, 505, 525, 510]) {
    await page.evaluate((x) => (window as any).setWidth(x), w);
    await page.waitForTimeout(40);
  }
  expect(await page.evaluate(() => (window as any).switches)).toEqual([]);

  // Cross down, wobble inside the band, cross back up.
  for (const w of [480, 495, 530, 535, 470, 560]) {
    await page.evaluate((x) => (window as any).setWidth(x), w);
    await page.waitForTimeout(40);
  }
  await expect.poll(() => page.evaluate(() => (window as any).switches)).toEqual(["compact", "full"]);
  await expect(page.locator("li:nth-child(2) .detail")).toHaveText("Add two teammates.");
  expect(await page.locator("li:nth-child(2)").evaluate((el, old) => el === old, step)).toBe(true);
});

test("starts on the right surface for a narrow container (no desktop flash)", async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 700 });
  await page.goto("/tests/fixtures/surface/");
  await expect(page.locator(".aui")).toHaveAttribute("data-size", "compact");
  expect(await page.evaluate(() => (window as any).switches)).toEqual([]);
});
