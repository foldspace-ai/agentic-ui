// OnboardingCanvas: dragging the panel across 520 px switches once per crossing
// (no room below 500px, the canvas again at 540px), without room it asks for a computer, and the step the user opened stays open.
import { expect, test } from "@playwright/test";

test("switches once per crossing, \"Open on a computer\" where there is no room, the open step stays open", async ({ page }) => {
  await page.goto("/tests/fixtures/surface/onboarding.html");
  const setWidth = (w: number) => page.evaluate((x) => (window as any).setWidth(x), w);
  await setWidth(700);
  const root = page.locator(".aui-onboarding");
  await expect(root).toHaveAttribute("data-size", "full");
  await page.locator('[data-step="invite"] .aui-onboarding__toggle').click();
  await expect(page.locator('[data-step="invite"]')).toHaveAttribute("data-open", "");

  // Wobble around the line without crossing the band: nothing happens.
  for (const w of [530, 515, 505, 525, 510]) {
    await setWidth(w);
    await page.waitForTimeout(40);
  }
  expect(await page.evaluate(() => (window as any).switches)).toEqual([]);

  // Cross down: the small box. Wobble inside the band: still the box.
  await setWidth(480);
  await expect(root).toHaveAttribute("data-size", "compact");
  await expect(page.getByText("Open on a computer")).toBeVisible();
  await expect(page.locator(".aui-onboarding__page")).toHaveCount(0);
  for (const w of [495, 530, 535]) {
    await setWidth(w);
    await page.waitForTimeout(40);
  }
  await expect(page.getByText("Open on a computer")).toBeVisible();

  // Cross back up: the page again, with the step the user opened still open.
  await setWidth(470);
  await page.waitForTimeout(40);
  await setWidth(560);
  await expect.poll(() => page.evaluate(() => (window as any).switches)).toEqual(["compact", "full"]);
  await expect(page.locator('[data-step="invite"]')).toHaveAttribute("data-open", "");
  await expect(page.locator('[data-step="invite"] .aui-onboarding__detail')).toContainText("invite link");
  await expect(page.locator('[data-step="calendar"]')).not.toHaveAttribute("data-open", "");
});
