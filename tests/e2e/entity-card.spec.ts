// EntityCard in a browser: its links by keyboard and pointer, a photo, a narrow card, a phone, RTL, light and dark.
import { expect, test } from "@playwright/test";
import { axe, calls, cutOff, open, PHONE, ring, tabKey, tooSmall } from "./records.ts";

test("keyboard: Tab reaches each link with a ring, an update keeps the focus, Enter clicks it", async ({ page, browserName }) => {
  await open(page, "EntityCard", {}, { on: ["onLinkClick"], returns: false });
  await page.keyboard.press(tabKey(browserName));
  await expect(page.locator(".aui-entity__value a")).toBeFocused();
  expect(await ring(page)).toBe(true);
  await page.keyboard.press(tabKey(browserName));
  const link = page.locator(".aui-entity__link");
  await expect(link).toBeFocused();
  expect(await ring(page)).toBe(true);
  await page.evaluate(() => { const h = (window as any).handle; h.update({ data: { ...h.props.data, subtitle: "Moved to Denver, CO" } }); });
  await expect(page.locator(".aui-entity__subtitle")).toHaveText("Moved to Denver, CO");
  await expect(link).toBeFocused();
  await page.keyboard.press("Enter");
  expect(await calls(page)).toEqual([["onLinkClick", { label: "Open account", id: "open", href: "/accounts/acc_10482" }]]);
  expect(page.url()).toContain("/tests/fixtures/static/");
});

test("pointer: a link nobody stops goes to its page", async ({ page }) => {
  await page.route("**/accounts/**", (r) => r.fulfill({ contentType: "text/html", body: "<h1>The account</h1>" }));
  await open(page, "EntityCard");
  await page.locator(".aui-entity__link").click();
  await expect(page).toHaveURL(/\/accounts\/acc_10482$/);
});

test("a photo that doesn't load leaves the initials; one that loads covers them", async ({ page }) => {
  await page.route("**/logo.svg", (r) => r.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>' }));
  await page.route("**/missing.svg", (r) => r.fulfill({ status: 404 }));
  await open(page, "EntityCard", { data: { name: "Acme Logistics", fields: [], owner: { name: "Dana Ortiz", avatarUrl: "/missing.svg" }, avatarUrl: "/logo.svg" } });
  const img = page.locator(".aui-entity__avatar img");
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(10);
  expect(await img.boundingBox()).toEqual(await page.locator(".aui-entity__avatar").boundingBox());
  await expect(page.locator(".aui-entity__ownerAvatar img")).toHaveCount(0);
  await expect(page.locator(".aui-entity__ownerAvatar")).toHaveText("DO");
});

test("a narrow card: the status goes under the name, then the fields go to one column; nothing is cut", async ({ page }) => {
  await open(page, "EntityCard");
  const look = () => page.evaluate(() => {
    const box = (s: string) => document.querySelector(s)!.getBoundingClientRect();
    return [box(".aui-entity__status").top >= box(".aui-entity__name").bottom, getComputedStyle(document.querySelector(".aui-entity__fields")!).gridTemplateColumns.split(" ").length];
  });
  for (const [width, under, columns] of [[400, false, 2], [340, true, 2], [260, true, 1]] as const) {
    expect(await cutOff(page, width), `${width}px`).toEqual([]);
    expect(await look(), `${width}px`).toEqual([under, columns]);
  }
});

test.describe("a phone", () => {
  test.use(PHONE);
  test("every target is 44px and nothing scrolls sideways, right to left too", async ({ page }) => {
    for (const props of [{}, { dir: "rtl", locale: "he-IL" }]) {
      await open(page, "EntityCard", props);
      await expect(page.locator(".aui-entity")).toHaveAttribute("data-size", "compact");
      expect(await tooSmall(page)).toEqual([]);
    }
  });
});

test("right to left: the avatar is on the right, the links on the left", async ({ page }) => {
  await open(page, "EntityCard", { dir: "rtl", locale: "he-IL" });
  const x = (s: string) => page.locator(s).evaluate((el) => el.getBoundingClientRect().x);
  expect(await x(".aui-entity__avatar")).toBeGreaterThan(await x(".aui-entity__name"));
  expect(await x(".aui-entity__link")).toBeLessThan(await x(".aui-entity__owner"));
});

for (const mode of ["light", "dark"]) {
  test(`axe, ${mode}: ready, loading, empty and error`, async ({ page }) => {
    for (const example of ["default", "loading", "empty", "error"]) {
      await open(page, "EntityCard", { theme: { mode, motion: "none" } }, { example });
      expect(await axe(page), example).toEqual([]);
    }
  });
}
