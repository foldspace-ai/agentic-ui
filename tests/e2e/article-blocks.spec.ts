// The article's "/" menu, its images and its tables, and CustomCanvas's table, in a browser: by keyboard, in light and dark,
// narrow, right to left and for a finger.
import { expect, test, type Page } from "@playwright/test";
import { cutOff, issues, open, phone } from "./forms-page.ts";

const PIXEL = "/tests/fixtures/pixel.png";
const props = (more = "") => `{ size: "full", theme: { motion: "none" }, onDataChange: (c) => { calls.push(c.data); }, ${more} }`;
const start = async (page: Page, blocks: string, more = "", how: object = {}) => {
  await page.route(`**${PIXEL}`, (r) => r.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="200"><rect width="640" height="200" fill="#1842ef"/></svg>' }));
  await open(page, { name: "ArticleCanvas", height: 700, data: "null", props: props(`data: undefined, defaultData: { title: "Notes", blocks: ${blocks} }, ${more}`), ...how });
};
const told = async (page: Page) => page.evaluate("calls.at(-1)") as Promise<{ blocks: Record<string, unknown>[] } | undefined>;
const cell = (page: Page, at: string) => page.locator(`[data-cell="${at}"]`);

test('"/" on an empty line: the arrows, typing and Enter make a table, and the user writes in it', async ({ page }) => {
  await start(page, '[{ id: "a", type: "p", text: "One" }, { id: "b", type: "p", text: "" }]');
  await page.locator('[data-edit="b"]').click();
  await page.keyboard.type("/");
  const list = page.getByRole("listbox", { name: "Add a block" });
  await expect(list.getByRole("option")).toHaveCount(9);
  await expect(list).toBeInViewport({ ratio: 1 });
  expect(await issues(page)).toEqual([]);
  await page.keyboard.press("ArrowUp");
  await expect(page.locator('[role=option][aria-selected="true"]')).toHaveText("Table");
  await page.keyboard.press("Escape");
  await expect(list).toHaveCount(0);
  await page.keyboard.press("Backspace");
  await page.keyboard.type("/tab");
  await expect(list.getByRole("option")).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(cell(page, "0:0")).toBeFocused();
  await page.keyboard.type("Plan");
  await page.keyboard.press("Tab");
  await page.keyboard.type("Price");
  await page.keyboard.press("Enter");
  await expect(cell(page, "1:1")).toBeFocused();
  await page.keyboard.type("Free");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(cell(page, "3:1")).toBeFocused(); // a new row under the last one
  await page.keyboard.press("ArrowDown");
  await page.keyboard.type("After it");
  await expect.poll(async () => (await told(page))?.blocks.map((b) => [b.type, b.rows ?? b.text])).toEqual([
    ["p", "One"], ["table", [["Plan", "Price", ""], ["", "Free", ""], ["", "", ""], ["", "", ""]]], ["p", "After it"],
  ]);
});

test("a table: bold in a cell, a row and a column more and less by keyboard, and what the agent changes beside the caret", async ({ page }) => {
  await start(page, '[{ id: "t", type: "table", rows: [["Plan", "Price"], ["Pro", "20"], ["Team", "40"]] }, { id: "z", type: "p", text: "End" }]');
  await cell(page, "1:0").dblclick({ position: { x: 20, y: 16 } });
  await expect(page.locator(".aui-article__menu")).toBeVisible();
  await page.keyboard.press("ControlOrMeta+b");
  await expect(cell(page, "1:0").locator("b, strong")).toHaveText("Pro");
  await page.getByRole("button", { name: "Add column" }).click();
  await expect(cell(page, "1:1")).toBeFocused(); // in the row they were in
  await page.keyboard.type("5");
  await expect(page.locator("tr").nth(1).locator("[data-cell]")).toHaveText(["Pro", "5", "20"]);
  await page.getByRole("button", { name: "Remove row" }).click();
  await expect(page.locator("tr")).toHaveCount(2);
  await expect.poll(async () => (await told(page))?.blocks[0]!.rows).toEqual([["Plan", "", "Price"], ["Team", "", "40"]]);
  await page.locator('[data-edit="z"]').click();
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowUp");
  await expect(cell(page, "1:2")).toBeFocused();
});

test("an image: by its address, its description, and an address without an image", async ({ page }) => {
  await start(page, '[{ id: "i", type: "image" }, { id: "z", type: "p", text: "End" }]');
  const address = page.getByLabel("Image address");
  await address.fill("nothing");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toHaveText(/Use a full address/);
  await address.fill(PIXEL);
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Description")).toBeFocused();
  await expect.poll(() => page.locator("img").evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(640);
  await page.keyboard.type("A blue box");
  await expect(page.getByRole("img", { name: "A blue box" })).toBeVisible();
  await expect.poll(async () => (await told(page))?.blocks[0]).toEqual({ id: "i", type: "image", url: PIXEL, alt: "A blue box" });
  expect(await issues(page)).toEqual([]);
  await page.locator("#after").focus(); // while they write in it, the image is theirs
  await page.evaluate('handle.update({ data: { title: "Notes", blocks: [{ id: "i", type: "image", url: "/tests/fixtures/no-such.png" }] } }); void 0');
  await expect(page.getByText("The image can't be shown.")).toBeVisible();
});

test("onUpload: the image goes up with its progress and takes its place, and the user is still in it", async ({ page }) => {
  await start(page, '[{ id: "i", type: "image" }]', `onUpload: (file, { progress }) => { progress(0.5); return new Promise((ok) => { window.done = () => ok({ url: "${PIXEL}" }); }); }`);
  await page.locator("input[type=file]").setInputFiles({ name: "a.png", mimeType: "image/png", buffer: Buffer.from("x") });
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "50");
  expect(await issues(page)).toEqual([]);
  await page.evaluate("done()");
  await expect(page.locator(".aui-article__image")).toBeVisible();
  await expect(page.locator(".aui-drop")).toHaveCount(0);
});

for (const [name, how] of Object.entries({ dark: { mode: "dark" }, "right to left": { dir: "rtl" }, "560 px": { width: 560 }, "a finger": { width: 800, finger: true } })) {
  test(`${name}: nothing cut off or sideways, no serious accessibility issue`, async ({ page }) => {
    await start(page, `[{ id: "i", type: "image", url: "${PIXEL}", alt: "Blue" }, { id: "n", type: "image" }, { id: "t", type: "table", rows: [["Plan", "Price", "Seats", "Support"], ["Pro", "20", "5", "By email, within one working day"]] }, { id: "p", type: "p", text: "" }]`, "onUpload: () => new Promise(() => {})", how);
    await cell(page, "1:0").click();
    await expect(page.getByRole("button", { name: "Add row" })).toHaveCSS("opacity", "1");
    expect(await issues(page)).toEqual([]);
    expect(await cutOff(page)).toEqual([]);
    const { sideways, small, zooms } = await phone(page);
    expect(sideways).toBe(0);
    if ("finger" in how) expect(zooms).toEqual([]);
    expect(small.filter((x) => "finger" in how && /cell|aui-btn/.test(x) && parseInt(x.split("x").pop()!, 10) < 40)).toEqual([]);
  });
}

test("CustomCanvas: a table is changed in place, and keeps the caret when the agent changes another cell", async ({ page }) => {
  const data = '{ title: "Launch", blocks: [{ id: "h", type: "heading", text: "Costs" }, { id: "t", type: "table", editable: true, rows: [["What", "Cost"], ["Ads", "100"], ["Print", "50"]] }] }';
  await open(page, { name: "CustomCanvas", height: 600, data, props: props() });
  await expect(page.getByRole("table", { name: "Costs" })).toBeVisible();
  const ads = page.getByLabel("Cost, row 2");
  await ads.fill("120");
  await page.evaluate(`{ const d = ${data}; d.blocks[1].rows[2][1] = "60"; handle.update({ data: d }); }; void 0`);
  await expect(page.getByLabel("Cost, row 3")).toHaveValue("60");
  await expect(ads).toBeFocused();
  await expect(ads).toHaveValue("120");
  await expect.poll(async () => (await told(page))?.blocks[1]!.rows).toEqual([["What", "Cost"], ["Ads", "120"], ["Print", "60"]]);
  expect(await issues(page)).toEqual([]);
  expect((await phone(page)).sideways).toBe(0);
});
