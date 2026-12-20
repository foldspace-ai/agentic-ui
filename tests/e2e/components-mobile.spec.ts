// Confirm and OnboardingCanvas: a phone (375px, touch): no sideways scrolling, tap targets at least 44px,
// and the canvas says that it needs a computer.
import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });

const TARGETS = "a[href], button, [role=switch], select, input:not([type=checkbox]), textarea, label.aui-check, summary";

for (const only of ["confirm", "onboarding"]) {
  test(`${only}: no horizontal scroll, targets ≥ 44px`, async ({ page }) => {
    await page.goto(`/tests/fixtures/gallery/?only=${only}`);
    await page.waitForFunction(() => (window as any).ready);
    const { scrollWidth, clientWidth } = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
    const small = await page.evaluate((sel) => [...document.querySelectorAll(sel)]
      .filter((el) => el.closest(".aui") && (el as HTMLElement).offsetParent !== null)
      .map((el) => ({ el: `${el.tagName.toLowerCase()}.${(el.getAttribute("class") ?? "").split(" ")[0]} "${el.textContent?.trim().slice(0, 20)}"`, ...(({ width, height }) => ({ width, height }))(el.getBoundingClientRect()) }))
      .filter((r) => r.height < 44 || r.width < 44), TARGETS);
    expect(small).toEqual([]);
  });
}

test("the canvas has no room on a phone: its title and \"Open on a computer\", nothing to press", async ({ page }) => {
  await page.goto("/tests/fixtures/gallery/?only=onboarding");
  await page.waitForFunction(() => (window as any).ready);
  const guide = page.locator("#onboarding-ready");
  await expect(guide.locator(".aui-onboarding")).toHaveAttribute("data-size", "compact");
  await expect(guide.locator(".aui-canvas-card")).toHaveText("Set up your workspaceOpen on a computer");
  await expect(guide.locator(".aui-onboarding__page, button, a")).toHaveCount(0);
});

test("Confirm on a phone: both buttons in one row in the card, the confirm button at its end, a 16px input", async ({ page }) => {
  await page.goto("/tests/fixtures/gallery/?only=confirm");
  await page.waitForFunction(() => (window as any).ready);
  const m = await page.evaluate(() => {
    const box = (s: string) => document.querySelector(s)!.getBoundingClientRect();
    return {
      go: box("#confirm-destructive .aui-confirm__confirm"), cancel: box("#confirm-destructive .aui-confirm__cancel"),
      card: box("#confirm-destructive .aui-confirm__card"), inputFont: getComputedStyle(document.querySelector("#confirm-destructive .aui-confirm__input")!).fontSize,
    };
  });
  expect(m.go.y).toBe(m.cancel.y);
  expect(m.go.x).toBeGreaterThan(m.cancel.x + m.cancel.width);
  expect(m.cancel.x).toBeGreaterThan(m.card.x);
  expect(m.go.x + m.go.width).toBeLessThan(m.card.x + m.card.width);
  expect(m.inputFont).toBe("16px");
});
