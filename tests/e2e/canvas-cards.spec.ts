// A canvas and its card in the chat, as an app puts them together: the card opens the canvas beside the chat and says so,
// the user writes, closes it and opens it again. Nothing they wrote is lost, and the card says how far it is.
import { expect, test, type Page } from "@playwright/test";
import { axe } from "./records.ts";

/** The app: a 412 px chat with the card, a panel beside it, and one place for the data. */
async function app(page: Page, name: string, data: object) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/tests/fixtures/static/blank.html");
  await page.evaluate(async ([name, data]) => {
    const w = window as any, lib = await import("/dist/cdn/agentic-ui-inline.mjs" as string);
    document.body.innerHTML = '<div style="display: flex; gap: 12px"><div id="box" style="width: 412px"></div><div id="panel" style="flex: 1; height: 700px"></div></div><button id="close">Close</button>';
    const base = { locale: "en-US", theme: { motion: "none" } }, panel = document.getElementById("panel")!;
    let now = data, canvas: any;
    const card = lib[name as string].Card.mount(document.getElementById("box"), {
      ...base, data: now, open: false,
      onOpen() {
        canvas = lib[name as string].mount(panel, { ...base, data: now, onDataChange: (e: any) => { now = e.data; canvas.update({ data: now }); card.update({ data: now }); } });
        card.update({ open: true });
      },
    });
    document.getElementById("close")!.onclick = () => { canvas.destroy(); card.update({ data: now, open: false }); };
    w.card = card;
  }, [name, data] as const);
}

const CASES = [
  {
    name: "ArticleCanvas", data: { title: "Reset a password", blocks: [{ id: "a", type: "p", text: "Open the settings." }] }, before: "1 min read · Draft", after: "1 min read · Draft",
    write: (page: Page) => page.locator("#panel [data-field=title]").fill("Reset it yourself"), title: "Reset it yourself",
    still: (page: Page) => expect(page.locator("#panel [data-field=title]")).toHaveValue("Reset it yourself"),
  },
  {
    name: "CodeCanvas", data: { title: "Late invoices", language: "sql", code: "SELECT 1" }, before: "SQL · 1 line", after: "SQL · 2 lines", title: "Late invoices",
    write: (page: Page) => page.locator("#panel textarea").fill("SELECT 1\nFROM invoices"),
    still: (page: Page) => expect(page.locator("#panel textarea")).toHaveValue("SELECT 1\nFROM invoices"),
  },
  {
    name: "CustomCanvas", data: { title: "Move house", blocks: [{ id: "s", type: "checklist", items: [{ id: "a", label: "Pack" }, { id: "b", label: "Drive" }] }] }, before: "0 of 2 steps done", after: "1 of 2 steps done", title: "Move house",
    write: (page: Page) => page.getByRole("checkbox", { name: "Pack" }).check(),
    still: (page: Page) => expect(page.getByRole("checkbox", { name: "Pack" })).toBeChecked(),
  },
];

for (const { name, data, before, after, title, write, still } of CASES) {
  test(`${name}: opened from its card, closed while something is just written, and opened again`, async ({ page }) => {
    await app(page, name, data);
    const card = page.locator("#box .aui-canvas-card"), line = card.locator(".aui-canvas-card__line"), button = card.getByRole("button");
    expect(await card.evaluate((el) => el.getBoundingClientRect().height)).toBeLessThanOrEqual(66);
    await expect(line).toHaveText(before);
    expect(await axe(page)).toEqual([]);
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(line).toHaveText("Open beside the chat");
    await expect(button).toHaveText("Opened");
    await expect(button).toBeFocused();
    await write(page);
    await page.locator("#close").click();
    await expect(page.locator("#panel .aui > *")).toHaveCount(0);
    await expect(card.locator("h3")).toHaveText(title);
    await expect(line).toHaveText(after);
    await button.click();
    await still(page);
  });
}

test("ArticleCanvas: in a narrow canvas the subtitle is smaller; a finger gets 44 px blocks close together and 16 px text", async ({ page }) => {
  await page.goto("/tests/fixtures/static/blank.html");
  const sizes = (width: number, finger: boolean) => page.evaluate(async ([width, finger]) => {
    const lib = await import("/dist/cdn/agentic-ui-inline.mjs" as string);
    document.body.innerHTML = `<div id="box" style="height: 600px; width: ${width}px"${finger ? ' data-aui-pointer="coarse"' : ""}></div>`;
    lib.ArticleCanvas.mount(document.getElementById("box"), { size: "full", defaultData: { title: "T", subtitle: "S", blocks: [{ id: "a", type: "p", text: "One" }, { id: "b", type: "p", text: "Two" }] }, theme: { motion: "none" } });
    const font = (s: string) => parseFloat(getComputedStyle(document.querySelector(s)!).fontSize);
    const [a, b] = [...document.querySelectorAll(".aui-article__body .aui-article__edit")].map((el) => el.getBoundingClientRect());
    return { subtitle: font("[data-field=subtitle]"), body: font(".aui-article__body"), height: a!.height, gap: b!.top - a!.bottom };
  }, [width, finger] as const);
  const wide = await sizes(900, false), narrow = await sizes(500, false), finger = await sizes(500, true);
  expect(narrow.subtitle).toBeLessThan(wide.subtitle);
  expect(narrow.body).toBe(wide.body);
  expect(finger.height).toBeGreaterThanOrEqual(44);
  expect(Math.min(finger.subtitle, finger.body)).toBeGreaterThanOrEqual(16);
  expect(finger.gap).toBeLessThan(narrow.gap);
});

for (const width of [360, 520, 720]) {
  test(`CodeCanvas at its lowest height, ${width} px wide: a failed run is in view, with Try again`, async ({ page }) => {
    await page.goto("/tests/fixtures/static/blank.html");
    await page.evaluate(async (width) => {
      const lib = await import("/dist/cdn/agentic-ui-inline.mjs" as string), { fixtures } = await import("/dist/testing.js" as string);
      const box = document.body.appendChild(document.createElement("div"));
      box.id = "box";
      box.style.cssText = `width: ${width}px; height: 460px`;
      lib.CodeCanvas.mount(box, { defaultData: fixtures.CodeCanvas.default.data, size: "full", locale: "en-US", theme: { motion: "none" }, onSave() {}, onRun() { throw new Error("The server took too long. ".repeat(30)); } });
    }, width);
    await page.locator(".aui-code__run").click();
    const retry = page.getByRole("button", { name: "Try again" }), bottom = (s: string) => page.locator(s).evaluate((el) => el.getBoundingClientRect().bottom);
    await expect(retry).toBeInViewport({ ratio: 1 });
    const panel = await bottom("#box");
    expect(await retry.evaluate((el) => el.getBoundingClientRect().bottom)).toBeLessThan(panel);
    expect(await bottom(".aui-code__results")).toBeLessThanOrEqual(panel);
    // The long message is read by scrolling, also with the keyboard.
    const body = page.locator(".aui-code__results-body");
    expect(await body.evaluate((el) => el.clientHeight)).toBeGreaterThan(60);
    await body.focus();
    await page.keyboard.press("End");
    await expect.poll(() => body.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    expect(await axe(page)).toEqual([]);
  });
}
