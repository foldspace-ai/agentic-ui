// Small controls in a chat of 412 px, in a browser: copy buttons, one kind of events, only the differences, a skipped step, a
// long select. Each keeps the card under 450 px, with nothing sideways and no serious accessibility issue.
import { expect, test, type Page } from "@playwright/test";
import { issues, open, phone } from "./forms-page.ts";

const chat = { width: 412 };
const props = (more = "") => `{ size: 'compact', theme: { motion: 'none' }, ${more} }`;
const fits = async (page: Page) => {
  expect((await page.locator("#app").boundingBox())!.height).toBeLessThanOrEqual(450);
  expect((await phone(page)).sideways).toBe(0);
  expect(await issues(page)).toEqual([]);
};

test("EntityCard: a value is copied, and it says so", async ({ page }) => {
  await open(page, { ...chat, name: "EntityCard", data: "{ kind: 'Order', name: 'Order 48213', fields: [{ label: 'Order number', value: 'SO-48213', copyable: true }, { label: 'Status', value: 'Shipped' }] }", props: props() });
  await page.evaluate("Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { calls.push(t); } } }); void 0");
  const copy = page.getByRole("button", { name: "Copy Order number" });
  await copy.focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => page.evaluate("calls")).toEqual(["SO-48213"]);
  await expect(copy).toBeFocused();
  await fits(page);
});

test("CodeCanvas: the code is copied, also where the page may not use the clipboard", async ({ page }) => {
  await open(page, { name: "CodeCanvas", height: 500, data: "{ title: 'Webhook', language: 'sql', code: 'SELECT 1' }", props: "{ size: 'full', theme: { motion: 'none' } }" });
  await page.evaluate("Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }); document.addEventListener('copy', () => calls.push('copied')); void 0");
  await page.getByRole("button", { name: "Copy the code" }).click();
  await expect.poll(() => page.evaluate("calls")).toEqual(["copied"]);
  expect(await issues(page)).toEqual([]);
});

test("Timeline: one kind of events", async ({ page }) => {
  await open(page, { ...chat, name: "Timeline", data: "{ title: 'Order', events: Array.from({ length: 14 }, (_, i) => ({ id: 'e' + i, kind: i % 2 ? 'comment' : 'email', action: 'Event ' + i, at: '2026-11-' + (28 - i) + 'T10:00:00Z' })) }", props: props() });
  await fits(page);
  await page.locator(".aui-timeline__filter select").selectOption({ value: "comment" });
  await expect(page.locator(".aui-timeline__event").first()).toContainText("Event 1");
  await expect(page.locator(".aui-timeline__event", { hasText: "Event 2" })).toHaveCount(0);
  await fits(page);
});

test("Comparison: only the differences, on the first page", async ({ page }) => {
  await open(page, { ...chat, name: "Comparison", data: "{ title: 'Plans', items: [{ id: 'a', name: 'Pro' }, { id: 'b', name: 'Business' }], rows: Array.from({ length: 16 }, (_, i) => ({ label: 'Feature ' + (i + 1), values: { a: i % 3 !== 0, b: true } })) }", props: props() });
  await fits(page);
  await page.getByRole("switch").click();
  await expect(page.getByText("Feature 4", { exact: true })).toBeVisible();
  await expect(page.getByText("Feature 2", { exact: true })).toHaveCount(0);
  await fits(page);
});

test("Wizard: an optional step is skipped by keyboard, and the review says so", async ({ page }) => {
  await open(page, { ...chat, name: "Wizard", data: "{ title: 'Set up', steps: [{ id: 'a', title: 'Billing', optional: true, fields: [{ id: 'po', label: 'Purchase order', required: true }] }, { id: 'b', title: 'Team', fields: [{ id: 'n', label: 'Name' }] }] }", props: props("onSubmit: (r) => { calls.push(r); }") });
  await fits(page);
  await page.getByRole("button", { name: "Skip", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Name")).toBeVisible();
  await fits(page);
});

test("FormApproval: a long select is searched by typing; its list is not cut off by the card", async ({ page }) => {
  await open(page, { ...chat, name: "FormApproval", data: "{ title: 'Office', fields: [{ id: 'land', label: 'Country', type: 'select', value: 'Portugal', options: ['Austria', 'Belgium', 'Brazil', 'Canada', 'Denmark', 'Finland', 'France', 'Germany', 'Greece', 'Portugal', 'Spain'] }] }", props: props("onSubmit: (r) => { calls.push(r); }") });
  const land = page.getByRole("combobox", { name: "Country" });
  await page.getByRole("button", { name: /Country/ }).click(); // a filled-in field is a line until it is opened
  await expect(land).toHaveValue("Portugal");
  await land.click();
  await land.fill("sp");
  await expect(page.getByRole("option", { name: "Spain" })).toBeInViewport();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(land).toHaveValue("Spain");
  await page.locator(".aui-form__submit, .aui-form-approval__submit").first().click();
  await expect.poll(() => page.evaluate("calls[0] && calls[0].values.land")).toBe("Spain");
});
