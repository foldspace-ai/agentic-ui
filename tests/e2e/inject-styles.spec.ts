// A strict CSP whose style-src allows only a nonce (no <link> possible): AgenticUI.injectStyles({ nonce }) styles the
// components; without the call nothing is injected and the components are unstyled.
import { expect, test, type Page } from "@playwright/test";

const look = (page: Page) => page.evaluate(() => ({
  styles: document.querySelectorAll("style[data-agentic-ui]").length,
  grid: getComputedStyle(document.querySelector(".aui-kpi__grid")!).display,
  radius: getComputedStyle(document.querySelector(".aui-kpi__link")!).borderTopLeftRadius,
  violations: (window as any).violations as string[],
}));

test("injectStyles({ nonce }) styles the page under a nonce-only style-src, once, with no violation", async ({ page }) => {
  await page.goto("/tests/fixtures/csp-nonce/?inject=2");
  await expect(page.locator("#tag .aui-kpi__tile")).toHaveCount(4);
  expect(await look(page)).toEqual({ styles: 1, grid: "grid", radius: "12px", violations: [] });
});

test("without the call nothing is injected: no styles", async ({ page }) => {
  await page.goto("/tests/fixtures/csp-nonce/");
  await expect(page.locator("#tag .aui-kpi__tile")).toHaveCount(4);
  const l = await look(page);
  expect(l.styles).toBe(0);
  expect(l.grid).toBe("block");
  expect(l.radius).toBe("0px");
});
