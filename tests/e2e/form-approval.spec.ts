// FormApproval in a browser: filled in and approved with the keyboard alone; what the user typed stays through a failed
// save, an update from the app and a change to a phone's layout; a phone, RTL, light and dark.
import { expect, test } from "@playwright/test";
import { cutOff, issues, open, phone, tabKey } from "./forms-page.ts";

const FORM = { name: "FormApproval", data: "FORM_APPROVAL_DATA" };
const SUBMIT = "onSubmit: (r) => { calls.push(r); }, onCancel: () => { calls.push('cancel'); }";

test("with the keyboard alone: a missing field takes the focus, then Enter creates it and the focus goes to the receipt", async ({ page, browserName }) => {
  const tab = tabKey(browserName);
  await open(page, { ...FORM, props: `{ ${SUBMIT} }` });
  await page.locator("#before").focus();
  await page.keyboard.press(tab);
  await expect(page.locator("[data-field=name] input")).toBeFocused();
  await page.keyboard.press("Enter"); // the close date is still empty
  await expect(page.locator("[data-field=close] input")).toBeFocused();
  await expect(page.locator("[data-field=close] .aui-form__fieldError")).toHaveText("Close date is required");
  await page.locator("[data-field=close] input").fill("2026-03-31");
  await page.locator("[data-field=name] input").focus();
  await page.keyboard.press("ArrowRight"); // from the whole text selected to its end (End only scrolls on a Mac)
  await page.keyboard.type(" (2)");
  await page.keyboard.press("Enter");
  await expect(page.locator(".aui-form__done")).toBeFocused();
  expect(await page.evaluate("calls")).toEqual([{ approved: true, values: expect.objectContaining({ name: "Acme Logistics: fleet expansion (2)", amount: 48000, close: "2026-03-31" }) }]);
});

test("a failed save keeps every answer, with the focus on the message", async ({ page }) => {
  await open(page, { ...FORM, props: "{ onSubmit: async (r) => { calls.push(r); await new Promise((x) => setTimeout(x, 50)); throw new Error('The CRM is down.'); } }" });
  await page.locator("[data-field=close] input").fill("2026-03-31");
  await page.locator("[data-field=next] textarea").fill("Call Dana");
  await page.locator(".aui-form__submit").click();
  await expect(page.locator(".aui-form__error")).toHaveText("The CRM is down.");
  await expect(page.locator(".aui-form__error")).toBeFocused();
  await expect(page.locator("[data-field=next] textarea")).toHaveValue("Call Dana");
  await expect(page.locator("[data-field=close] input")).toHaveValue("2026-03-31");
});

test("an update from the app and a change to a phone's layout while typing: the text, the caret and the focus stay", async ({ page }) => {
  await open(page, FORM);
  const name = page.locator("[data-field=name] input");
  await name.fill("Acme pilot");
  await name.evaluate((el: HTMLInputElement) => el.setSelectionRange(4, 4));
  for (const change of ["{ data: { ...FORM_APPROVAL_DATA, title: 'New', fields: FORM_APPROVAL_DATA.fields.map((f) => f.id === 'name' ? { ...f, value: 'Agent' } : f) } }", "{ size: 'compact' }", "{ size: 'full' }"]) {
    await page.evaluate(`handle.update(${change})`);
    await expect(name).toBeFocused();
    await expect(name).toHaveValue("Acme pilot");
    expect(await name.evaluate((el: HTMLInputElement) => el.selectionStart)).toBe(4);
  }
  await page.keyboard.type("!");
  await expect(name).toHaveValue("Acme! pilot");
});

test("a date field keeps its focus ring on every stop of Tab in it (day, month, year, the calendar)", async ({ page, browserName }) => {
  await open(page, { ...FORM, props: "{ theme: { motion: 'none' } }" });
  const close = page.locator("[data-field=close] input");
  const ring = () => close.evaluate((el) => getComputedStyle(el).boxShadow !== "none");
  expect(await ring()).toBe(false);
  await page.locator("[data-field=stage] select").focus();
  let stops = 0;
  for (; stops < 8; stops++) {
    await page.keyboard.press(tabKey(browserName));
    if (!(await close.evaluate((el) => el === document.activeElement))) break;
    expect(await ring(), `stop ${stops + 1}`).toBe(true);
  }
  expect(stops).toBeGreaterThanOrEqual(1);
  expect(await ring(), "after it").toBe(false);
});

test("a half-typed number isn't sent and isn't lost; a long text grows its box", async ({ page }) => {
  await open(page, { ...FORM, props: `{ ${SUBMIT} }` });
  const amount = page.locator("[data-field=amount] input");
  await amount.focus();
  await amount.press("ControlOrMeta+a");
  await page.keyboard.type("-");
  await page.evaluate("handle.update({ data: { ...FORM_APPROVAL_DATA, title: 'New' } })");
  await page.keyboard.type("5");
  await expect(amount).toHaveValue("-5");
  const next = page.locator("[data-field=next] textarea");
  const before = (await next.boundingBox())!.height;
  await next.fill("One line\n".repeat(8));
  const m = await next.evaluate((el) => ({ height: el.getBoundingClientRect().height, hidden: el.scrollHeight - el.clientHeight }));
  expect(m.height).toBeGreaterThan(before + 60);
  expect(m.hidden).toBeLessThanOrEqual(1);
});

for (const width of [320, 375]) {
  test(`a phone, ${width}px: one column, nothing sideways, 44px targets, 16px text, also with every field open`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await open(page, { ...FORM, finger: true });
    await expect(page.locator(".aui-form")).toHaveAttribute("data-size", "compact");
    expect(await phone(page)).toEqual({ sideways: 0, small: [], zooms: [] });
    expect(await cutOff(page)).toEqual([]);
    while (await page.locator("[data-row]").count()) await page.locator("[data-row]").first().click();
    expect(await phone(page)).toEqual({ sideways: 0, small: [], zooms: [] });
    const x = await page.locator("[data-field]").evaluateAll((els) => [...new Set(els.map((el) => Math.round(el.getBoundingClientRect().x)))]);
    expect(x.length).toBe(1);
  });
}

test("in a chat with the keyboard alone: a line opens with Enter and the focus in it; what is typed stays when it gets wider", async ({ page, browserName }) => {
  const tab = tabKey(browserName);
  await open(page, { ...FORM, width: 412, props: `{ ${SUBMIT} }` });
  await page.locator("#before").focus();
  await page.keyboard.press(tab);
  await expect(page.locator("[data-row=name]")).toBeFocused();
  await page.keyboard.press(tab);
  await page.keyboard.press("Enter");
  const amount = page.locator("[data-field=amount] input");
  await expect(amount).toBeFocused();
  await amount.press("ControlOrMeta+a");
  await page.keyboard.type("52000");
  for (const width of [552, 720, 412]) {
    await page.locator("#app").evaluate((el, w) => { el.style.width = `${w}px`; }, width);
    await expect(page.locator(".aui-form")).toHaveAttribute("data-size", width === 720 ? "full" : "compact");
    await expect(amount).toBeFocused();
    await expect(amount).toHaveValue("52000");
  }
  await page.locator("[data-field=close] input").fill("2026-03-31");
  await page.locator(".aui-form__submit").press("Enter");
  await expect(page.locator(".aui-form__done")).toBeFocused();
  expect((await page.locator(".aui-form").boundingBox())!.height, "the title and two lines of values").toBeLessThanOrEqual(80);
  expect(await page.evaluate("calls")).toEqual([{ approved: true, values: expect.objectContaining({ amount: 52000, stage: "proposal", close: "2026-03-31" }) }]);
});

test("right to left: the label is on the right, the currency sign before the amount", async ({ page }) => {
  await open(page, { ...FORM, dir: "rtl" });
  const at = (sel: string) => page.locator(sel).evaluate((el) => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right }; });
  const box = await at("[data-field=amount]"), label = await at("[data-field=amount] label"), sign = await at("[data-field=amount] .aui-affix__text");
  expect(Math.abs(box.right - label.right)).toBeLessThan(2);
  expect(box.right - sign.right).toBeLessThan(24);
});

for (const mode of ["light", "dark"] as const) {
  for (const dir of ["ltr", "rtl"] as const) {
    for (const width of [412, 720]) test(`axe: the form, its errors and its receipt, ${mode} ${dir}, ${width}px`, async ({ page }) => {
      await open(page, { ...FORM, mode, dir, width, props: "{ onSubmit: () => {} }" });
      await page.locator(".aui-form__submit").click();
      await expect(page.locator(".aui-form__fieldError")).toBeVisible();
      expect(await issues(page)).toEqual([]);
      await page.locator("[data-field=close] input").fill("2026-03-31");
      await page.locator(".aui-form__submit").click();
      await expect(page.locator(".aui-form__done")).toBeVisible();
      expect(await issues(page)).toEqual([]);
    });
  }
}

for (const mode of ["light", "dark"] as const) {
  test(`axe: "Suggested" beside an open field is easy to read, ${mode}`, async ({ page }) => {
    for (const width of [412, 720]) {
      await open(page, { ...FORM, mode, width, props: "{ theme: { mode: '" + mode + "', motion: 'none' } }" });
      if (width === 412) await page.locator("[data-row=amount]").click(); // in a chat it is a line until it is opened
      await expect(page.locator("[data-field=amount] .aui-form__mark")).toContainText("Suggested");
      expect(await issues(page), `${width}px`).toEqual([]);
    }
  });
}

test("the receipt shows every value whole, on as many lines as they need", async ({ page }) => {
  await open(page, { ...FORM, width: 412, props: "{ onSubmit: () => {} }" });
  await page.locator("[data-field=close] input").fill("2026-03-31");
  await page.locator(".aui-form__submit").click();
  await expect(page.locator(".aui-form__receipt")).toContainText("$48,000");
  expect(await page.locator(".aui-form__receipt").evaluate((el) => [el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight])).toEqual([0, 0]);
  await open(page, { ...FORM, width: 412, props: "{ answer: { approved: true, values: { name: 'Acme', amount: 48000 } } }" });
  await expect(page.locator(".aui-form__receipt")).toHaveText("Acme · $48,000");
  expect((await page.locator(".aui-form").boundingBox())!.height, "short values: one line").toBeLessThanOrEqual(62);
});
