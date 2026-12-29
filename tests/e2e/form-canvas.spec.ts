// FormCanvas in a browser: typing kept (text, caret, scroll) while the agent fills in other fields; the section buttons
// and Review bring a field into sight; submit goes to the first wrong field; no room for it; narrow canvases, RTL, light and dark.
import { expect, test, type Page } from "@playwright/test";
import { cutOff, issues, open, phone } from "./forms-page.ts";

const FORM = { name: "FormCanvas", data: "FORM_CANVAS_DATA", height: 700 };
const REST = "taxId: 'GB123', remitEmail: 'pay@harborline.example', category: 'Logistics', dataAccess: 'None'";
const field = (page: Page, id: string) => page.locator(`[data-field=${id}] :is(input, select, textarea)`);
/** In sight: between the top of the canvas and its footer. */
const inSight = (page: Page, sel: string) => page.locator(sel).evaluate((el) => {
  const r = el.getBoundingClientRect(), top = document.getElementById("app")!.getBoundingClientRect().top, foot = document.querySelector(".aui-form-canvas__footer")!.getBoundingClientRect().top;
  return r.top >= top - 1 && r.bottom <= foot + 1;
});

test("the agent fills in other fields while the user types: the text, the caret, the focus and the scroll stay", async ({ page }) => {
  await open(page, { ...FORM, props: "{ onDataChange: (d) => { calls.push(d); handle.update({ data: d.data }); } }" });
  const tax = field(page, "taxId");
  await tax.fill("GB 12 34");
  await tax.evaluate((el: HTMLInputElement) => el.setSelectionRange(3, 3));
  const scroll = await page.evaluate(() => document.getElementById("app")!.scrollTop);
  await page.evaluate("handle.update({ data: { ...handle.props.data, values: { ...handle.props.data.values, category: 'Logistics', taxId: 'AGENT' } } })");
  await expect(tax).toBeFocused();
  expect(await tax.evaluate((el: HTMLInputElement) => [el.value, el.selectionStart])).toEqual(["GB 12 34", 3]);
  expect(await page.evaluate(() => document.getElementById("app")!.scrollTop)).toBe(scroll);
  await expect(field(page, "category")).toHaveValue("Logistics");
  await expect.poll(() => page.evaluate("calls.length && calls[calls.length - 1].data.values.taxId")).toBe("GB 12 34");
  await page.keyboard.type("9");
  await expect(tax).toHaveValue("GB 912 34");
});

test("a section button and Review bring their place into sight with the focus; scrolling marks the section", async ({ page }) => {
  await open(page, { ...FORM, props: "{ theme: { motion: 'none' } }" });
  await page.locator(".aui-form-canvas__navItem").nth(2).click();
  await expect(page.locator("[data-section] h3").nth(2)).toBeFocused();
  await expect(page.locator(".aui-form-canvas__navItem").nth(2)).toHaveAttribute("aria-current", "true");
  expect(await inSight(page, "[data-section] h3 >> nth=2")).toBe(true);
  await page.evaluate(() => { document.getElementById("app")!.scrollTop = 0; });
  await expect(page.locator(".aui-form-canvas__navItem").nth(0)).toHaveAttribute("aria-current", "true");
  await page.locator(".aui-form-canvas__review").click();
  await expect(field(page, "legalName")).toBeFocused();
  expect(await inSight(page, "[data-field=legalName] input")).toBe(true);
});

test("submit goes to the first wrong field, above the footer; then the last screen, with the focus on its title", async ({ page }) => {
  await open(page, { ...FORM, props: "{ theme: { motion: 'none' }, onSubmit: async (r) => { calls.push(r); return { url: '/vendors/1' }; } }" });
  await page.locator(".aui-form-canvas__submit").click();
  await expect(field(page, "taxId")).toBeFocused();
  expect(await inSight(page, "[data-field=taxId] input")).toBe(true);
  for (const [id, v] of [["taxId", "GB123"], ["remitEmail", "pay@harborline.example"]] as const) await field(page, id).fill(v);
  await field(page, "category").selectOption("Logistics");
  await field(page, "dataAccess").selectOption("None");
  await page.locator(".aui-form-canvas__submit").click();
  await expect(page.locator(".aui-form-canvas__finished h2")).toBeFocused();
  await expect(page.locator(".aui-form-canvas__link")).toHaveAttribute("href", "/vendors/1");
  expect(await page.evaluate("calls[0].values.taxId")).toBe("GB123");
});

test("a field the app refused comes into sight with the focus on its message; partly done and not confirmed show in the footer, with the form behind them", async ({ page }) => {
  const values = `data: { ...FORM_CANVAS_DATA, values: { ...FORM_CANVAS_DATA.values, ${REST} } }`;
  const outs = "[{ status: 'failed', fields: { taxId: 'Already used.' } }, { status: 'partial', done: 5, total: 7, failed: [{ id: 'a', label: 'Bank details', reason: 'Offline.' }, { id: 'b', label: 'Review' }] }, { status: 'unknown' }]";
  await open(page, { ...FORM, props: `{ theme: { motion: 'none' }, ${values}, onSubmit: (r) => { calls.push(r); return ${outs}[calls.length - 1]; }, onCheck: () => ({ status: 'done' }) }` });
  const footer = page.locator(".aui-form-canvas__footer");
  await page.locator("#app").evaluate((el) => { el.scrollTop = el.scrollHeight; });
  await page.locator(".aui-form-canvas__submit").press("Enter");
  await expect(page.locator("[data-field=taxId] [data-field-error]")).toBeFocused();
  expect(await inSight(page, "[data-field=taxId] [data-field-error]")).toBe(true);
  await page.locator(".aui-form-canvas__submit").press("Enter");
  await expect(footer).toContainText("5 of 7 done");
  await expect(footer.locator(".aui-receipt")).toBeFocused();
  await expect(footer.getByRole("button", { name: "Try these 2 again" })).toBeInViewport();
  expect(await issues(page)).toEqual([]);
  await footer.getByRole("button", { name: "Try these 2 again" }).press("Enter");
  await expect(footer).toContainText("We don't know if it went through");
  expect(await page.evaluate("calls[2].only")).toEqual(["a", "b"]);
  expect(await issues(page)).toEqual([]);
  await expect(field(page, "taxId")).toHaveValue("GB123");
  await footer.getByRole("button", { name: "Check for me" }).press("Enter");
  await expect(page.locator(".aui-form-canvas__finished h2")).toBeFocused();
});

test("removed while typing: the last keystrokes are handed over", async ({ page }) => {
  await open(page, { ...FORM, props: "{ onDataChange: (d) => { calls.push(d.data.values.taxId); } }" });
  await field(page, "taxId").pressSequentially("GB1");
  await page.evaluate("handle.destroy()");
  expect(await page.evaluate("calls.at(-1)")).toBe("GB1");
});

test("no room for a moment: it asks for a computer, and the form still has what was typed", async ({ page }) => {
  await open(page, FORM);
  await field(page, "taxId").fill("GB123");
  await page.setViewportSize({ width: 375, height: 800 });
  await expect(page.locator(".aui-canvas-card__line")).toHaveText("Open on a computer");
  await expect(page.locator(".aui-form-canvas").locator("button, input")).toHaveCount(0);
  await page.setViewportSize({ width: 1000, height: 800 });
  await expect(field(page, "taxId")).toHaveValue("GB123");
});

for (const width of [320, 375]) {
  test(`${width}px: "Open on a computer", without sideways scrolling`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await open(page, { ...FORM, height: undefined, finger: true });
    await expect(page.getByText("Open on a computer")).toBeVisible();
    expect(await phone(page)).toEqual({ sideways: 0, small: [], zooms: [] });
    expect(await cutOff(page)).toEqual([]);
  });
}

test("the whole form on a phone (size full), with a finger: 44px targets, 16px text, nothing sideways", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await open(page, { ...FORM, finger: true, props: "{ size: 'full' }" });
  expect(await phone(page)).toEqual({ sideways: 0, small: [], zooms: [] });
  expect(await cutOff(page)).toEqual([]);
});

for (const width of [340, 640, 1100]) {
  test(`a canvas ${width}px wide: nothing sideways, the footer in sight, the sections in ${width < 700 ? "a strip" : "a column"}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await open(page, { ...FORM, props: "{ size: 'full' }" });
    expect((await phone(page)).sideways).toBe(0);
    expect(await cutOff(page)).toEqual([]);
    const app = page.locator("#app");
    expect(await app.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
    const at = () => page.evaluate(() => [".aui-form-canvas__footer", ".aui-form-canvas__nav"].map((s) => document.querySelector(s)!.getBoundingClientRect()).map((r) => [Math.round(r.top), Math.round(r.bottom)]));
    const bottom = await app.evaluate((el) => Math.round(el.getBoundingClientRect().bottom));
    expect((await at())[0]![1]).toBe(bottom);
    await app.evaluate((el) => { el.scrollTop = 900; });
    const [foot, nav] = await at();
    expect(foot![1]).toBe(bottom);
    expect(nav![0]).toBeGreaterThanOrEqual(await app.evaluate((el) => Math.floor(el.getBoundingClientRect().top)));
    const tops = await page.locator(".aui-form-canvas__navItem").evaluateAll((els) => new Set(els.map((el) => Math.round(el.getBoundingClientRect().top))).size);
    expect(tops).toBe(width < 700 ? 1 : 4);
  });
}

test("right to left: the section buttons are on the right and the bar fills from the right", async ({ page }) => {
  await open(page, { ...FORM, dir: "rtl" });
  const m = await page.evaluate(() => {
    const r = (s: string) => document.querySelector(s)!.getBoundingClientRect();
    return { nav: r(".aui-form-canvas__nav").x, main: r(".aui-form-canvas__main").x, bar: r(".aui-form-canvas__progress").right, line: r(".aui-form-canvas__progress line").right };
  });
  expect(m.nav).toBeGreaterThan(m.main);
  expect(Math.abs(m.bar - m.line)).toBeLessThan(5);
});

for (const mode of ["light", "dark"] as const) {
  for (const dir of ["ltr", "rtl"] as const) {
    test(`axe: the form, its errors, the last screen and no room, ${mode} ${dir}`, async ({ page }) => {
      await open(page, { ...FORM, mode, dir, props: "{ size: 'full', onSubmit: () => {} }" });
      expect(await issues(page)).toEqual([]);
      await page.locator(".aui-form-canvas__submit").click();
      await expect(page.locator(".aui-form-canvas__attention")).toBeVisible();
      expect(await issues(page)).toEqual([]);
      await page.evaluate("handle.update({ size: 'compact' })");
      expect(await issues(page)).toEqual([]);
      await page.evaluate(`handle.update({ size: 'full', data: { ...FORM_CANVAS_DATA, values: { ...FORM_CANVAS_DATA.values, ${REST} } } })`);
      await page.locator(".aui-form-canvas__submit").click();
      await expect(page.locator(".aui-form-canvas__finished")).toBeVisible();
      expect(await issues(page)).toEqual([]);
    });
  }
}

test("the search and \"only what is missing\" stay in view while the form scrolls, lead to a field by keyboard, and fit a narrow canvas", async ({ page }) => {
  await open(page, { ...FORM, props: "{ theme: { motion: 'none' } }" });
  const find = page.locator(".aui-form-canvas__find input"), shown = () => page.locator("[data-field]:visible").evaluateAll((all) => all.map((x) => x.getAttribute("data-field")));
  await page.evaluate(() => { document.getElementById("app")!.scrollTop = 9999; });
  await expect(find).toBeInViewport();
  await find.fill("tax");
  expect(await shown()).toEqual(["taxId"]);
  expect(await issues(page)).toEqual([]);
  await find.press("Enter");
  await expect(field(page, "taxId")).toBeFocused();
  expect(await inSight(page, "[data-field=taxId] input")).toBe(true);
  await find.fill("");
  await page.locator(".aui-form-canvas__onlyMissing").click();
  const left = await shown();
  expect(left).toContain("taxId");
  expect(left).not.toContain("legalName");
  expect(await issues(page)).toEqual([]);
  await page.evaluate(() => { document.getElementById("app")!.style.width = "540px"; });
  expect((await phone(page)).sideways).toBe(0);
  expect(await cutOff(page)).toEqual([]);
});
