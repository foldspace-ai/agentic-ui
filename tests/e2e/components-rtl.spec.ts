// Confirm and OnboardingCanvas: dir="rtl" and he-IL mirror the layout, flip the arrows, format numbers.
import { expect, test } from "@playwright/test";

test("OnboardingCanvas mirrors: the dots on the right of the steps, the step button's arrow points left", async ({ page }) => {
  await page.goto("/tests/fixtures/gallery/?only=onboarding&dir=rtl");
  await page.waitForFunction(() => (window as any).ready);
  const m = await page.evaluate(() => {
    const box = (s: string) => document.querySelector(s)!.getBoundingClientRect();
    return {
      dotRight: box('#onboarding-ready [data-step="calendar"] .aui-onboarding__dot').right,
      titleRight: box('#onboarding-ready [data-step="calendar"] .aui-onboarding__stepTitle').right,
      chevron: getComputedStyle(document.querySelector("#onboarding-ready .aui-onboarding__cta .aui-icon")!).scale,
      lang: document.querySelector("#onboarding-ready .aui-onboarding")!.closest("[lang]")!.getAttribute("lang"),
    };
  });
  expect(m.dotRight).toBeGreaterThan(m.titleRight);
  expect(m.chevron).toBe("-1 1");
  expect(m.lang).toBe("he-IL");
});

test("Confirm mirrors: the field on the right, the values on the left, the arrow flips, Israeli currency", async ({ page }) => {
  await page.goto("/tests/fixtures/gallery/?only=confirm&dir=rtl");
  await page.waitForFunction(() => (window as any).ready);
  const m = await page.evaluate(() => {
    const row = document.querySelectorAll("#confirm-ready .aui-confirm__row")[1]!;
    const box = (el: Element) => el.getBoundingClientRect();
    return {
      fieldX: box(row.querySelector(".aui-confirm__field")!).x, valuesX: box(row.querySelector(".aui-confirm__values")!).x,
      arrow: getComputedStyle(row.querySelector(".aui-confirm__values .aui-icon")!).scale,
      price: row.querySelector("ins")!.lastChild!.textContent,
      cancelX: box(document.querySelector("#confirm-ready .aui-confirm__cancel")!).x, goX: box(document.querySelector("#confirm-ready .aui-confirm__confirm")!).x,
    };
  });
  expect(m.fieldX).toBeGreaterThan(m.valuesX);
  expect(m.arrow).toBe("-1 1");
  expect(m.price).toBe(new Intl.NumberFormat("he-IL", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(1975));
  expect(m.cancelX).toBeGreaterThan(m.goX); // the button row mirrors too: Confirm at the end (left)
});
