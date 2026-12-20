// What Picker and Comparison leave in the chat after the answer has the same check as every other card's receipt.
import { expect, test, type Page } from "@playwright/test";
import { open } from "./records.ts";

/** How the check looks: its circle and the icon in it. */
const check = (page: Page, sel: string) => page.locator(sel).evaluate((el) => {
  const s = getComputedStyle(el), box = el.getBoundingClientRect(), icon = el.querySelector("svg")!.getBoundingClientRect();
  return { width: box.width, height: box.height, radius: s.borderRadius, color: s.color, background: s.backgroundColor, border: s.borderTopWidth, icon: [icon.width, icon.height] };
});

for (const look of ["light", "dark", "high contrast"]) {
  test(`the check is the receipt's, round and as big, ${look}`, async ({ page, browserName }) => {
    test.skip(look === "high contrast" && browserName === "webkit", "WebKit has no forced colors");
    if (look === "high contrast") await page.emulateMedia({ forcedColors: "active" });
    const theme = { mode: look === "dark" ? "dark" : "light", motion: "none" };
    await open(page, "Confirm", { theme, answer: { confirmed: true } });
    const receipt = await check(page, ".aui-receipt__icon");
    expect(receipt.radius).toBe("50%");
    const data = { title: "Owner", options: [{ id: "dana", label: "Dana Ortiz" }, { id: "sam", label: "Sam Lee" }] };
    await open(page, "Picker", { theme, data, answer: { selected: ["dana"], labels: ["Dana Ortiz"] } });
    expect(await check(page, ".aui-choice__ok"), "Picker").toEqual(receipt);
    await open(page, "Comparison", { theme, answer: { chosen: "team", label: "Team" } });
    expect(await check(page, ".aui-choice__ok"), "Comparison").toEqual(receipt);
  });

  test(`a cancelled card has the receipt's cross, ${look}`, async ({ page, browserName }) => {
    test.skip(look === "high contrast" && browserName === "webkit", "WebKit has no forced colors");
    if (look === "high contrast") await page.emulateMedia({ forcedColors: "active" });
    const theme = { mode: look === "dark" ? "dark" : "light", motion: "none" };
    await open(page, "Confirm", { theme, answer: { confirmed: false } });
    const receipt = await check(page, ".aui-receipt__icon");
    const data = { title: "Owner", options: [{ id: "dana", label: "Dana Ortiz" }, { id: "sam", label: "Sam Lee" }] };
    await open(page, "Picker", { theme, data, answer: { cancelled: true } });
    expect(await check(page, ".aui-choice__off"), "Picker").toEqual(receipt);
    await open(page, "Comparison", { theme, answer: { cancelled: true } });
    expect(await check(page, ".aui-choice__off"), "Comparison").toEqual(receipt);
  });
}
