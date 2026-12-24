// Light / dark / auto (and the OS switch under auto), AA contrast, and a theme on one container only.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const paper = (page: Page, sel: string) => page.locator(`${sel} .aui-kpi__card`).evaluate((el) => getComputedStyle(el).backgroundColor);
const contrastIssues = async (page: Page) =>
  (await new AxeBuilder({ page }).withRules(["color-contrast"]).analyze()).violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")} ${n.failureSummary}`));

test("light and dark swap the colors, both AA", async ({ page }) => {
  await page.goto("/tests/fixtures/theme/?mode=light");
  await page.waitForFunction(() => (window as any).ready);
  const light = await paper(page, "#plain");
  expect(await contrastIssues(page)).toEqual([]);
  await page.goto("/tests/fixtures/theme/?mode=dark");
  await page.waitForFunction(() => (window as any).ready);
  const dark = await paper(page, "#plain");
  expect(light).toBe("rgb(255, 255, 255)");
  expect(dark).not.toBe(light);
  expect(await contrastIssues(page)).toEqual([]);
});

test("auto follows the OS setting, live, and stays AA", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/tests/fixtures/theme/?mode=auto");
  await page.waitForFunction(() => (window as any).ready);
  const light = await paper(page, "#plain");
  expect(await contrastIssues(page)).toEqual([]);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(() => paper(page, "#plain")).not.toBe(light);
  expect(await contrastIssues(page)).toEqual([]);
  await page.emulateMedia({ colorScheme: "light" });
  await expect.poll(() => paper(page, "#plain")).toBe(light);
});

test("a theme on one container: purple, 12px corners and its font inside, unchanged outside", async ({ page }) => {
  await page.goto("/tests/fixtures/theme/");
  await page.waitForFunction(() => (window as any).ready);
  const look = (sel: string) => page.evaluate((s) => {
    const link = document.querySelector(`${s} .aui-kpi__link`)!;
    const root = document.querySelector(`${s} .aui-kpi`)!;
    return { link: getComputedStyle(link).color, radius: getComputedStyle(link).borderTopLeftRadius, font: getComputedStyle(root).fontFamily };
  }, sel);
  const inside = await look("#scoped");
  const outside = await look("#plain");
  expect(inside.link).toBe("rgb(124, 58, 237)");
  expect(inside.radius).toBe("12px");
  expect(inside.font).toMatch(/^Georgia/);
  expect(outside.link).toBe("rgb(24, 66, 239)");
  expect(outside.radius).toBe("6px");
  expect(outside.font).not.toMatch(/Georgia/);
});
