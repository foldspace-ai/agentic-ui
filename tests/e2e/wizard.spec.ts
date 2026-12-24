// Wizard in a browser: every step with the keyboard alone, the focus on each step's title, typing kept through updates, a
// change of layout and going back; a phone, RTL, light and dark.
import { expect, test, type Page } from "@playwright/test";
import { cutOff, issues, open, phone, tabKey } from "./forms-page.ts";

const WIZARD = { name: "Wizard", data: "WIZARD_DATA" };
const url = (page: Page) => page.locator("[data-field=url] input");

test("with the keyboard alone: three steps, the review, and the receipt", async ({ page, browserName }) => {
  const tab = tabKey(browserName);
  await open(page, { ...WIZARD, props: "{ onSubmit: (r) => { calls.push(r); } }" });
  await url(page).focus();
  await page.keyboard.press("Enter"); // it is required
  await expect(url(page)).toBeFocused();
  await expect(page.locator("[data-field=url] .aui-wizard__fieldError")).toBeVisible();
  await page.keyboard.type("https://api.acme.example/hooks");
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-active=true] > .aui-wizard__stepTitle")).toHaveText("Events");
  await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest(".aui-wizard__step"))).toBe(true);
  for (let i = 0; i < 12 && !(await page.locator(".aui-wizard__next").evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press(tab);
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-active=true] > .aui-wizard__stepTitle")).toHaveText("Delivery");
  await page.locator("[data-field=sign] [role=switch]").focus();
  await page.keyboard.press("Space");
  await page.locator(".aui-wizard__next").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".aui-wizard__review")).toBeVisible();
  await page.locator(".aui-wizard__submit").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".aui-wizard__done")).toBeVisible();
  await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest(".aui-wizard"))).toBe(true);
  expect(await page.evaluate("calls")).toEqual([{ approved: true, values: { name: "Deal sync", url: "https://api.acme.example/hooks", events: ["deal.created", "deal.stage_changed"], format: "json", retries: "3", sign: false } }]);
});

test("an update, a phone's layout, and going on and back: what was typed stays, with the caret", async ({ page }) => {
  await open(page, WIZARD);
  await url(page).fill("https://api.acme.example");
  await url(page).evaluate((el: HTMLInputElement) => el.setSelectionRange(8, 8));
  for (const change of ["{ data: { ...WIZARD_DATA, title: 'Webhook' } }", "{ size: 'compact' }", "{ size: 'full' }"]) {
    await page.evaluate(`handle.update(${change})`);
    await expect(url(page)).toBeFocused();
    expect(await url(page).evaluate((el: HTMLInputElement) => [el.value, el.selectionStart])).toEqual(["https://api.acme.example", 8]);
  }
  await page.locator(".aui-wizard__next").click();
  await page.locator(".aui-wizard__back").click();
  await expect(url(page)).toHaveValue("https://api.acme.example");
});

test("no step changes the place of the buttons", async ({ page }) => {
  await open(page, { ...WIZARD, props: "{ theme: { motion: 'none' } }" });
  await url(page).fill("https://api.acme.example");
  const y = () => page.locator(".aui-wizard__actions").evaluate((el) => Math.round(el.getBoundingClientRect().y));
  const first = await y();
  await page.locator(".aui-wizard__next").click();
  await expect(page.locator("[data-active=true] > .aui-wizard__stepTitle")).toHaveText("Events");
  expect(await y()).toBe(first);
  await page.locator(".aui-wizard__next").click();
  await expect(page.locator("[data-active=true] > .aui-wizard__stepTitle")).toHaveText("Delivery");
  expect(await y()).toBe(first);
});

for (const width of [320, 375]) {
  test(`a phone, ${width}px: every step without sideways scrolling, 44px targets, 16px text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await open(page, { ...WIZARD, finger: true });
    for (let i = 0; i < 4; i++) {
      expect(await phone(page), `step ${i + 1}`).toEqual({ sideways: 0, small: [], zooms: [] });
      expect(await cutOff(page), `step ${i + 1}`).toEqual([]);
      if (i === 0) await url(page).fill("https://api.acme.example");
      if (i < 3) await page.locator(".aui-wizard__next").click();
    }
    await expect(page.locator(".aui-wizard__submit")).toBeVisible();
  });
}

test("in a chat: every step and the review is 450 px high at most; a review of 8 steps is shown whole, with nothing that scrolls in the card", async ({ page }) => {
  const high = () => page.locator(".aui-wizard").evaluate((el) => el.getBoundingClientRect().height);
  await open(page, { ...WIZARD, width: 412 });
  await url(page).fill("https://api.acme.example");
  for (let i = 0; i < 4; i++) {
    expect(await high(), `step ${i + 1}`).toBeLessThanOrEqual(450);
    expect(await cutOff(page), `step ${i + 1}`).toEqual([]);
    if (i < 3) await page.locator(".aui-wizard__next").click();
  }
  const steps = "Array.from({ length: 8 }, (_, i) => ({ id: 's' + i, title: 'Part ' + i, fields: [1, 2, 3].map((j) => ({ id: 'f' + i + j, label: 'Field ' + j, value: 'v' })) }))";
  await open(page, { name: "Wizard", width: 412, data: `{ title: 'Long', steps: ${steps} }` });
  for (let i = 0; i < 8; i++) await page.locator(".aui-wizard__next").click();
  await expect(page.locator(".aui-wizard__count")).toHaveText("Step 9 of 9");
  // What the user approves is read whole: the review is as long as its answers and nothing scrolls in the card. The chat scrolls.
  expect(await page.locator(".aui-wizard *").evaluateAll((all) => all.filter((el) => /auto|scroll/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 1).length)).toBe(0);
  expect(await page.locator(".aui-wizard__review").evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
  await page.locator(".aui-wizard__submit").scrollIntoViewIfNeeded();
  await expect(page.locator(".aui-wizard__submit")).toBeInViewport();
});

test("stepHeight: by default the buttons stay in one place; \"own\" makes a short step short", async ({ page }) => {
  const field = (id: string) => `{ id: '${id}', label: 'Field ${id}', value: 'v' }`;
  const data = `{ title: 'Setup', steps: [{ id: 'one', title: 'Short', fields: [${field("a")}] }, { id: 'two', title: 'Long', fields: [${["b", "c", "d"].map(field).join(", ")}] }] }`;
  const y = () => page.locator(".aui-wizard__next").evaluate((el) => Math.round(el.getBoundingClientRect().y));
  const move = async (props: string) => {
    await open(page, { name: "Wizard", data, props });
    const first = await y();
    expect(await cutOff(page)).toEqual([]);
    await page.locator(".aui-wizard__next").click();
    await expect(page.locator("[data-active=true] > .aui-wizard__stepTitle")).toHaveText("Long");
    return (await y()) - first;
  };
  expect(await move("{ theme: { motion: 'none' } }")).toBe(0);
  expect(await move("{ theme: { motion: 'none' }, stepHeight: 'own' }")).toBeGreaterThan(80);
});

test("right to left: Next is on the left", async ({ page }) => {
  await open(page, { ...WIZARD, dir: "rtl" });
  await url(page).fill("https://api.acme.example");
  await page.locator(".aui-wizard__next").click();
  const x = (sel: string) => page.locator(sel).evaluate((el) => el.getBoundingClientRect().x);
  expect(await x(".aui-wizard__next")).toBeLessThan(await x(".aui-wizard__back"));
});

for (const mode of ["light", "dark"] as const) {
  for (const dir of ["ltr", "rtl"] as const) {
    for (const width of [412, 720]) test(`axe: every step and the review, ${mode} ${dir}, ${width}px`, async ({ page }) => {
      await open(page, { ...WIZARD, mode, dir, width });
      await page.locator(".aui-wizard__next").click();
      await expect(page.locator(".aui-wizard__fieldError")).toBeVisible();
      expect(await issues(page)).toEqual([]);
      await url(page).fill("https://api.acme.example");
      for (let i = 0; i < 3; i++) {
        await page.locator(".aui-wizard__next").click();
        expect(await issues(page), `step ${i + 2}`).toEqual([]);
      }
    });
  }
}

test("the receipt shows every value whole, on as many lines as they need", async ({ page }) => {
  const answer = "{ approved: true, values: { name: 'Deal sync for the whole sales team in Europe', url: 'https://api.acme.example/hooks/deals/europe', events: ['deal.created'] } }";
  await open(page, { ...WIZARD, width: 412, data: "{ ...WIZARD_DATA, receipt: { title: 'Webhook created', fields: ['name', 'url', 'events'] } }", props: `{ answer: ${answer} }` });
  await expect(page.locator(".aui-wizard__receipt")).toContainText("Deal created");
  expect(await page.locator(".aui-wizard__receipt").evaluate((el) => [el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight])).toEqual([0, 0]);
});
