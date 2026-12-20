// A strict CSP (no inline styles; scripts only with a nonce): everything renders with the CSS file, no violation.
import { expect, test } from "@playwright/test";

test("renders and themes under a strict CSP with no violation", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto("/tests/fixtures/csp/");
  await expect(page.locator("#tag .aui-kpi__tile")).toHaveCount(4);
  await expect(page.locator("#js .aui-kpi__tile")).toHaveCount(4);
  await expect(page.locator(".aui-error")).toHaveCount(1);
  await expect(page.locator(".aui-sk-tile")).toHaveCount(4);
  const look = await page.evaluate(() => ({
    tagMode: document.querySelector("#tag .aui-kpi")!.getAttribute("data-aui-mode"),
    tagBg: getComputedStyle(document.querySelector("#tag .aui-kpi__card")!).backgroundColor,
    jsRadius: getComputedStyle(document.querySelector("#js .aui-kpi__link")!).borderTopLeftRadius,
    jsMargin: getComputedStyle(document.querySelector("#js .aui-kpi")!).marginTop,
    bone: getComputedStyle(document.querySelector(".aui-sk-tile .aui-bone")!).width,
  }));
  expect(look.tagMode).toBe("dark");
  expect(look.tagBg).not.toBe("rgb(255, 255, 255)");
  expect(look.jsRadius).toBe("12px");
  expect(look.jsMargin).toBe("8px");
  expect(look.bone).not.toBe("0px");
  expect(await page.evaluate(() => (window as any).violations)).toEqual([]);
  expect(errors).toEqual([]);
});
