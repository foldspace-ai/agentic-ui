// ArticleCanvas in a browser: writing, formatting, links and lists with the browser's own editing, pasting and dropping, the
// agent's edits under the caret, publishing by keyboard, the outline, narrow columns, a phone, RTL, high contrast, light and dark.
import { expect, test, type Page } from "@playwright/test";
import { axe, calls, cutOff, open, PHONE, ring, tabThrough, tooSmall } from "./editors.ts";

const edit = (id: string) => `[data-edit="${id}"]`;
const TITLE = '[data-field="title"]';
const tool = (page: Page, name: string) => page.locator(`.aui-article__tool[aria-label="${name}"]`);
/** The article the app was told of last. */
const told = async (page: Page) => (await calls(page)).filter(([k]) => k === "onDataChange").pop()?.[1].data;
const texts = (page: Page) => page.locator("[data-edit]").evaluateAll((els) => els.map((el) => (el as HTMLElement).innerText.replace(/\n+$/, "")));
/** What is selected, as text. */
const selected = (page: Page) => page.evaluate(() => String(getSelection()));
/** Selects these words of a block, as a user's drag would. */
const pick = (page: Page, id: string, words: string) => page.evaluate(([s, words]) => {
  const el = document.querySelector<HTMLElement>(s!)!, w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  el.focus();
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const at = n.nodeValue!.indexOf(words!);
    if (at >= 0) return getSelection()!.setBaseAndExtent(n, at, n, at + words!.length);
  }
  throw new Error(`no "${words}"`);
}, [edit(id), words]);
/** The agent's next version of the article. */
const agent = (page: Page, change: (d: any) => void) => page.evaluate((source) => {
  const w = window as any, data = structuredClone(w.handle.props.data ?? w.data);
  (new Function("d", `(${source})(d)`))(data);
  w.handle.update({ data });
}, String(change));
const paste = (page: Page, s: string, text: string, html = "<h1 onclick=x>No</h1>") => page.locator(s).evaluate((el, [text, html]) => {
  const d = new DataTransfer();
  d.setData("text/plain", text!);
  d.setData("text/html", html!);
  const e = new ClipboardEvent("paste", { clipboardData: d, bubbles: true, cancelable: true });
  // Firefox leaves the data out of an event a page makes (a user's own paste has it).
  if (!e.clipboardData?.getData("text/plain")) Object.defineProperty(e, "clipboardData", { value: d });
  el.dispatchEvent(e);
}, [text, html]);
const SHORT = { title: "Notes", blocks: [{ id: "a", type: "p", text: "One two three" }, { id: "b", type: "p", text: "" }] };

test("in a shadow root: writing, Enter, bold, a link and the agent's edit, with the caret where it was", async ({ page }) => {
  await open(page, "ArticleCanvas", { defaultData: SHORT });
  await page.evaluate(async (data) => {
    const w = window as any, { ArticleCanvas } = await import("/dist/cdn/agentic-ui-inline.mjs" as string);
    w.handle.destroy();
    w.calls = [];
    const host = document.getElementById("box")!.appendChild(document.createElement("div"));
    const inside = host.attachShadow({ mode: "open" }).appendChild(document.createElement("div"));
    w.handle = ArticleCanvas.mount(inside, { defaultData: data, locale: "en-US", theme: { motion: "none" }, onDataChange: (d: unknown) => { w.calls.push(["onDataChange", d]); } });
  }, SHORT);
  await page.locator(edit("a")).click();
  await page.keyboard.press("Enter");
  await page.keyboard.type("Four five");
  for (let i = 0; i < 4; i++) await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("ControlOrMeta+b");
  await page.keyboard.press("ControlOrMeta+k");
  await expect(page.locator(".aui-article__linkinput")).toBeFocused();
  await page.keyboard.type("/five");
  await page.keyboard.press("Enter");
  await page.keyboard.type("!");
  // Each browser nests the bold and the link its own way, and Firefox writes the "!" after the link as a bold word of its own.
  await expect.poll(async () => (await told(page))?.blocks.map((b: any) => b.text)).toEqual(["One two three", expect.stringMatching(/^Four (\*\*\[five!?\]\(\/five\)!?\*\*!?|\[\*\*five!?\*\*!?\]\(\/five\)!?|\[\*\*five\*\*\]\(\/five\)\*\*!\*\*)$/), ""]);
  await page.locator(edit("a")).click();
  // Not Home, which scrolls in Safari: the click is after the last word.
  for (let i = 0; i < 9; i++) await page.keyboard.press("ArrowLeft");
  await page.evaluate(() => { const w = window as any; w.data = w.calls[w.calls.length - 1][1].data; });
  await agent(page, (d) => { d.blocks[0].text = "Number One two three"; });
  await page.keyboard.type("and ");
  await expect(page.locator(edit("a"))).toHaveText("Number One and two three");
});

test("writing: headings, lists and quotes from their marks, Enter and Backspace, and the app gets the same article", async ({ page }) => {
  await open(page, "ArticleCanvas", { defaultData: SHORT }, { on: ["onDataChange"] });
  await page.locator(edit("b")).click();
  await page.keyboard.type("## Steps");
  await page.keyboard.press("Enter");
  await page.keyboard.type("1. Open it");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Save itt");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.keyboard.type("> Done");
  await page.keyboard.press("Enter");
  await page.keyboard.type("5 * 3 is [15]");
  await expect.poll(async () => (await told(page))?.blocks.map((b: any) => [b.type, b.items ?? b.text])).toEqual([
    ["p", "One two three"], ["h2", "Steps"], ["ol", ["Open it", "Save it"]], ["quote", "Done"], ["p", "5 \\* 3 is \\[15\\]"],
  ]);
  expect(await texts(page)).toEqual(["One two three", "Steps", "Open it\nSave it", "Done", "5 * 3 is [15]"]);
});

test("Shift+Enter is a line in the same block; the browser's undo takes back what was typed", async ({ page }) => {
  await open(page, "ArticleCanvas", { defaultData: SHORT }, { on: ["onDataChange"] });
  await page.locator(edit("b")).click();
  await page.keyboard.type("up");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("down");
  await expect.poll(async () => (await told(page))?.blocks[1].text).toBe("up\ndown");
  await page.locator(edit("a")).click();
  await page.keyboard.press("End");
  await page.keyboard.type(" four");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(page.locator(edit("a"))).not.toContainText("four");
  await expect.poll(async () => (await told(page))?.blocks[0].text).not.toContain("four");
});

test("bold and italic by keyboard and by the toolbar, which keeps the words selected and shows what they are", async ({ page }) => {
  await open(page, "ArticleCanvas", { defaultData: SHORT }, { on: ["onDataChange"] });
  await pick(page, "a", "two");
  await page.keyboard.press("ControlOrMeta+b");
  await expect(tool(page, "Bold")).toHaveAttribute("aria-pressed", "true");
  await tool(page, "Italic").click();
  await expect(page.locator(edit("a"))).toBeFocused();
  expect(await selected(page)).toBe("two");
  await expect.poll(async () => (await told(page))?.blocks[0].text.replace(/\*/g, "")).toBe("One two three");
  expect(["One ***two*** three"]).toContain((await told(page)).blocks[0].text);
  // By the keyboard from the toolbar: the words it is for are still the ones.
  await tool(page, "Italic").focus();
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await told(page)).blocks[0].text).toBe("One **two** three");
  await expect(page.locator(edit("a"))).toBeFocused();
  await page.keyboard.press("ControlOrMeta+b");
  await expect.poll(async () => (await told(page)).blocks[0].text).toBe("One two three");
  await expect(tool(page, "Bold")).toHaveAttribute("aria-pressed", "false");
});

test("the type of a block: the same element, the same caret; not there in the title", async ({ page }) => {
  await open(page, "ArticleCanvas", { defaultData: SHORT });
  await pick(page, "a", "two");
  for (const type of ["h2", "ul", "callout", "p"]) {
    await page.locator(".aui-article__type").selectOption(type);
    await expect(page.locator(`.aui-article__block[data-type="${type}"]`).first()).toContainText("One two three");
    await expect(page.locator(edit("a"))).toBeFocused();
    expect(await selected(page)).toBe("two");
  }
  await page.locator(TITLE).click();
  await expect(page.locator(".aui-article__type")).toBeHidden();
});

test("a click in the title: no control that is off shows, and nothing moves", async ({ page }) => {
  await open(page, "ArticleCanvas", { defaultData: SHORT });
  await page.locator(edit("a")).click();
  const bar = await page.locator(".aui-article__tools").boundingBox(), text = await page.locator(edit("a")).boundingBox();
  for (const s of [TITLE, '[data-field="subtitle"]']) {
    await page.locator(s).click();
    const off = await page.locator(".aui-article__tools :is(button, select):disabled").evaluateAll((all) => all.filter((el) => el.checkVisibility({ visibilityProperty: true })).length);
    expect(off, s).toBe(0);
    await expect(tool(page, "Bold")).toBeHidden();
    expect([await page.locator(".aui-article__tools").boundingBox(), await page.locator(edit("a")).boundingBox()], s).toEqual([bar, text]);
  }
});

const menu = (page: Page) => page.locator(".aui-article__menu");
/** The menu is in the canvas and not on the words. */
const placed = (page: Page) => page.evaluate(() => {
  const m = document.querySelector(".aui-article__menu")!.getBoundingClientRect(), p = document.querySelector(".aui-article__page")!.getBoundingClientRect(), w = getSelection()!.getRangeAt(0).getBoundingClientRect();
  return m.left >= p.left && m.right <= p.right && m.top >= p.top && m.bottom <= p.bottom && (m.bottom <= w.top + 1 || m.top >= w.bottom - 1);
});

test("the menu beside selected words: a drag shows it, Bold and Link work from it, Escape and a click close it", async ({ page }) => {
  await open(page, "ArticleCanvas", { defaultData: SHORT }, { on: ["onDataChange"] });
  const box = (await page.locator(edit("a")).boundingBox())!;
  await page.mouse.move(box.x + 1, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 60, box.y + box.height / 2, { steps: 4 });
  await expect(menu(page)).toHaveCount(0);
  await page.mouse.up();
  await expect(menu(page)).toBeVisible();
  await pick(page, "a", "two");
  await expect.poll(() => placed(page)).toBe(true);
  await menu(page).getByRole("button", { name: "Bold" }).click();
  await expect(menu(page).getByRole("button", { name: "Bold" })).toHaveAttribute("aria-pressed", "true");
  expect(await selected(page)).toBe("two");
  await expect.poll(async () => (await told(page))?.blocks[0].text).toBe("One **two** three");
  await page.keyboard.press("Escape");
  await expect(menu(page)).toHaveCount(0);
  expect(await selected(page)).toBe("two");
  await pick(page, "a", "three");
  await menu(page).getByRole("button", { name: "Link" }).click();
  await expect(page.locator(".aui-article__linkinput")).toBeFocused();
  await page.keyboard.type("/three");
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await told(page))?.blocks[0].text).toBe("One **two** [three](/three)");
  await page.locator(TITLE).dblclick();
  await expect(menu(page)).toHaveCount(0);
});

test("the menu with the keys only: select, Tab into it, press; it stays in a narrow canvas, right to left too", async ({ page, browserName }) => {
  for (const dir of ["ltr", "rtl"]) {
    await open(page, "ArticleCanvas", { defaultData: SHORT, dir }, { on: ["onDataChange"] });
    await page.evaluate(() => { document.getElementById("box")!.style.width = "540px"; });
    await page.locator(edit("a")).click();
    await pick(page, "a", "three");
    await page.keyboard.press("Shift+ArrowLeft");
    await expect(menu(page)).toBeVisible();
    await expect.poll(() => placed(page), dir).toBe(true);
    await pick(page, "a", "three");
    await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
    await expect(menu(page).getByRole("button", { name: "Bold" })).toBeFocused();
    expect(await ring(page)).toBe(true);
    await page.keyboard.press("Enter");
    await expect.poll(async () => (await told(page))?.blocks[0].text, dir).toBe("One two **three**");
    expect(await axe(page)).toEqual([]);
    expect(await menu(page).evaluate((el) => el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth)).toBe(true);
  }
});

test("Tab right after a selection is for those words, also before the browser has told of them", async ({ page }) => {
  await open(page, "ArticleCanvas", { defaultData: SHORT });
  await page.locator(edit("a")).click();
  await expect(menu(page)).toHaveCount(0);
  expect(await page.locator(edit("a")).evaluate((el) => {
    getSelection()!.setBaseAndExtent(el.firstChild!, 0, el.firstChild!, 3);
    el.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true }));
    return !!document.querySelector(".aui-article__menu");
  })).toBe(true);
});

test("links: added to the words, changed, taken off, written where there are none; only addresses an article may have", async ({ page }) => {
  await open(page, "ArticleCanvas", { defaultData: SHORT }, { on: ["onDataChange"] });
  const text = async () => (await told(page))?.blocks[0].text;
  await pick(page, "a", "two");
  await page.keyboard.press("ControlOrMeta+k");
  const address = page.locator(".aui-article__linkinput");
  await expect(address).toBeFocused();
  await page.keyboard.type("javascript:alert(1)");
  await page.keyboard.press("Enter");
  await expect(page.locator(".aui-article__linkerror")).toBeVisible();
  await expect(address).toBeFocused();
  await address.fill("docs.test/two");
  await page.keyboard.press("Enter");
  await expect(page.locator(".aui-article__linkbox")).toHaveCount(0);
  await expect(page.locator(edit("a"))).toBeFocused();
  await expect.poll(text).toBe("One [two](https://docs.test/two) three");
  await page.keyboard.press("ArrowLeft");
  await tool(page, "Link").click();
  await expect(address).toHaveValue("https://docs.test/two");
  await address.fill("/two");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect.poll(text).toBe("One [two](/two) three");
  await page.keyboard.press("ArrowLeft");
  await tool(page, "Link").click();
  await page.getByRole("button", { name: "Remove" }).click();
  await expect.poll(text).toBe("One two three");
  await page.locator(edit("b")).click();
  await tool(page, "Link").click();
  await address.fill("/x");
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await told(page)).blocks[1].text).toBe("[/x](/x)");
});

test("the link box closes when the user goes elsewhere, and Esc puts them back on their words", async ({ page }) => {
  await open(page, "ArticleCanvas", { defaultData: SHORT });
  await pick(page, "a", "two");
  await tool(page, "Link").click();
  await page.keyboard.press("Escape");
  await expect(page.locator(".aui-article__linkbox")).toHaveCount(0);
  expect(await selected(page)).toBe("two");
  await tool(page, "Link").click();
  await page.locator(TITLE).click();
  await expect(page.locator(".aui-article__linkbox")).toHaveCount(0);
  await expect(page.locator(TITLE)).toBeFocused();
});

test("pasting is text: paragraphs become blocks, lines a list's items, markup and marks are only characters", async ({ page }) => {
  await open(page, "ArticleCanvas", { defaultData: { title: "T", blocks: [{ id: "a", type: "p", text: "Start " }, { id: "l", type: "ul", items: ["x"] }] } }, { on: ["onDataChange"] });
  await page.locator(edit("a")).click();
  await page.keyboard.press("End");
  await paste(page, edit("a"), "one\nline\n\n<b>two</b> **x**\r\n\r\nthree");
  await page.locator(edit("l")).click();
  await page.keyboard.press("End");
  await paste(page, edit("l"), " y\nz\n");
  await page.keyboard.type("!");
  await expect.poll(async () => (await told(page))?.blocks.map((b: any) => b.items ?? b.text)).toEqual(["Start one line", "<b>two</b> \\*\\*x\\*\\*", "three", ["xy", "z!"]]);
  await expect(page.locator(".aui-article__body h1, .aui-article__body b")).toHaveCount(0);
});

test("dropped markup comes in as text", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "only Chromium lets a test make the drop's event");
  await open(page, "ArticleCanvas", { defaultData: SHORT }, { on: ["onDataChange"] });
  await page.locator(edit("a")).evaluate((el) => {
    const d = new DataTransfer(), r = document.createRange();
    d.setData("text/plain", "new ");
    d.setData("text/html", "<h1>new </h1>");
    r.setStart(el.firstChild!, 4);
    const e = new InputEvent("beforeinput", { inputType: "insertFromDrop", dataTransfer: d, bubbles: true, cancelable: true, targetRanges: [new StaticRange({ startContainer: el.firstChild!, startOffset: 4, endContainer: el.firstChild!, endOffset: 4 })] });
    (el as HTMLElement).focus();
    el.dispatchEvent(e);
  });
  await expect.poll(async () => (await told(page))?.blocks[0].text).toBe("One new two three");
});

test("the agent writes while the user does: their block keeps the focus, the text and the caret; the rest is the agent's, and marked", async ({ page }) => {
  await open(page, "ArticleCanvas", {}, { controlled: true });
  await page.locator(edit("intro")).click();
  await page.keyboard.press("End");
  await page.keyboard.type(" Really.");
  await page.keyboard.press("ArrowLeft");
  await agent(page, (d) => { d.blocks[0].text = "Agent"; d.blocks[2].items.push("Choose **CSV**."); d.blocks.unshift({ id: "new", type: "callout", text: "Beta" }); });
  await expect(page.locator(edit("steps")).locator("li")).toHaveCount(4);
  await expect(page.locator(edit("intro"))).toBeFocused();
  await page.keyboard.type("!");
  await expect(page.locator(edit("intro"))).toContainText("Really!.");
  await expect(page.locator(".aui-article__mark")).toHaveCount(2);
  await page.locator(".aui-article__note").click();
  await expect(page.locator(edit("new"))).toBeFocused();
});

test("a caret that isn't writing stays at its words when the agent rewrites the block", async ({ page }) => {
  await open(page, "ArticleCanvas", {}, { controlled: true });
  await pick(page, "tz", "workspace settings");
  await agent(page, (d) => { d.blocks[3].text = `Note: ${d.blocks[3].text}`; });
  await expect(page.locator(edit("tz"))).toContainText("Note: Schedules");
  expect(await selected(page)).toBe("workspace settings");
});

test("the arrows cross from block to block by line, and into the title", async ({ page }) => {
  await open(page, "ArticleCanvas");
  await page.locator(edit("h-setup")).click();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator(edit("steps"))).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(page.locator(edit("h-setup"))).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(page.locator(edit("intro"))).toBeFocused();
  for (let i = 0; i < 12 && !(await page.locator(TITLE).evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press("ArrowUp");
  await expect(page.locator(TITLE)).toBeFocused();
});

test("keyboard: Tab reaches every control with a visible focus and gets out again; publishing keeps the focus on its button", async ({ page, browserName }) => {
  await open(page, "ArticleCanvas", { defaultData: { ...SHORT, publishedAt: undefined } }, { answers: { onPublish: { error: "No network." } } });
  const { stops, unseen, out } = await tabThrough(page, browserName);
  expect([stops.filter((s) => /edit|title|subtitle|add|publish/.test(s)), unseen, out]).toEqual([
    ["button aui-article__publish", "textarea aui-article__title", "textarea aui-article__subtitle", "div aui-article__edit", "div aui-article__edit", "button aui-article__add"], [], true,
  ]);
  await page.locator(".aui-article__publish").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".aui-article__alert")).toContainText("Couldn't publish: No network.");
  await expect(page.locator(".aui-article__publish")).toBeFocused();
  await page.evaluate(() => { (window as any).answers.onPublish = { url: "/a" }; });
  await page.locator(".aui-article__alert button").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".aui-article__status")).toHaveText("Published");
  await expect(page.locator(".aui-article__publish")).toBeFocused();
  expect(await ring(page)).toBe(true);
});

test("a long article scrolls under its toolbar; typing in a long one is quick; the title grows with its text", async ({ page }) => {
  const blocks = Array.from({ length: 150 }, (_, i) => ({ id: `n${i}`, type: i % 10 ? "p" : "h2", text: `Block ${i} with **some** words in it` }));
  await open(page, "ArticleCanvas", { defaultData: { title: "Long", blocks } }, { height: 600 });
  await page.locator(edit("n80")).click();
  await expect(page.locator(".aui-article__bar")).toBeInViewport();
  const took = await page.locator(edit("n80")).evaluate((el) => {
    const start = performance.now();
    for (let i = 0; i < 20; i++) document.execCommand("insertText", false, "x");
    el.getBoundingClientRect();
    return (performance.now() - start) / 20;
  });
  expect(took).toBeLessThan(50);
  const height = () => page.locator(TITLE).evaluate((el) => el.getBoundingClientRect().height);
  const one = await height();
  await page.locator(TITLE).fill("A title that is far too long to fit in the one line it starts with, so it goes on in the next ones");
  expect(await height()).toBeGreaterThan(one * 1.8);
  expect(await page.locator(TITLE).evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
});

test("a wide canvas has the outline, which takes the user to a heading", async ({ page }) => {
  await page.setViewportSize({ width: 1300, height: 900 });
  await open(page, "ArticleCanvas", {}, { height: 500 });
  await page.evaluate(() => { document.getElementById("box")!.style.width = "1200px"; });
  await page.getByRole("button", { name: "If a report doesn't arrive" }).click();
  await expect(page.locator(edit("h-help"))).toBeFocused();
  await expect(page.locator(edit("h-help"))).toBeInViewport();
  await page.evaluate(() => { document.getElementById("box")!.style.width = "900px"; });
  await expect(page.locator(".aui-article__outline")).toBeHidden();
});

test("narrow columns: nothing is cut or sticks out, as the page and as its card, with the link box open too", async ({ page }) => {
  for (const props of [{ size: "full", publishedAt: 1 }, {}]) {
    await open(page, "ArticleCanvas", props, { answers: { onPublish: { error: "No network." } } });
    if ("surface" in props) {
      await agent(page, (d) => { d.title = "Schedule every report"; d.blocks[0].text = "New"; });
      await page.locator(".aui-article__publish").click();
      await page.locator(edit("intro")).click();
      await tool(page, "Link").click();
    }
    for (const width of [720, 520, 375, 320]) expect(await cutOff(page, width), `${JSON.stringify(props)} ${width}px`).toEqual([]);
  }
});

test.describe("a phone", () => {
  test.use(PHONE);
  test("\"Open on a computer\"; the page, where it is asked for, has 44px targets and 16px text; right to left too", async ({ page }) => {
    await open(page, "ArticleCanvas");
    await expect(page.getByText("Open on a computer")).toBeVisible();
    await expect(page.locator(".aui-article__page")).toHaveCount(0);
    expect(await tooSmall(page)).toEqual([]);
    for (const props of [{ size: "full" }, { size: "full", dir: "rtl", locale: "he-IL" }]) {
      await open(page, "ArticleCanvas", props, { answers: { onPublish: {} } });
      await page.locator(edit("intro")).click();
      await tool(page, "Link").click();
      expect(await tooSmall(page)).toEqual([]);
    }
  });
});

test("right to left: the badge and the agent's mark on the right, Publish on the left, a list's numbers on the right", async ({ page }) => {
  await open(page, "ArticleCanvas", { dir: "rtl", locale: "he-IL" }, { answers: { onPublish: {} } });
  await page.setViewportSize({ width: 900, height: 900 });
  const box = (s: string) => page.locator(s).first().evaluate((el) => { const r = el.getBoundingClientRect(); return [r.left, r.right] as const; });
  const doc = await box(".aui-article__doc");
  expect(Math.abs((await box(".aui-article__eyebrow"))[1] - doc[1])).toBeLessThan(2);
  expect(Math.abs((await box(".aui-article__status"))[0] - doc[0])).toBeLessThan(2);
  expect((await box(".aui-article__publish"))[0]).toBeLessThan((await box(".aui-article__toolbar"))[0]);
  expect((await box(`${edit("steps")} li`))[1]).toBeLessThan(doc[1] - 10);
});

test("high contrast: the fields, the buttons and the focus keep an edge", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await open(page, "ArticleCanvas", {}, { answers: { onPublish: {} } });
  await page.locator(edit("intro")).click();
  await tool(page, "Link").click();
  const bare = await page.locator("#box button:visible, #box select, #box input").evaluateAll((els) => els.filter((el) => getComputedStyle(el).borderTopStyle === "none").map((el) => el.className));
  expect(bare).toEqual([]);
  await page.locator(TITLE).focus();
  expect(await page.locator(TITLE).evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe("none");
});

for (const mode of ["light", "dark"]) {
  test(`a link in the text has an underline, ${mode}, also on a page that takes it off its own links`, async ({ page }) => {
    await open(page, "ArticleCanvas", { defaultData: { title: "T", blocks: [{ id: "a", type: "p", text: "Go to [the settings](/settings) to change it" }] }, theme: { mode, motion: "none" } });
    await page.addStyleTag({ content: "a { text-decoration: none; }" });
    const link = page.locator(".aui-article a");
    await expect(link).toHaveCSS("text-decoration-line", "underline");
    expect(await axe(page)).toEqual([]);
  });

  test(`axe, ${mode}: every state, the link box, a failure and the agent's changes, the page and the card`, async ({ page }) => {
    test.slow();
    for (const name of ["ArticleCanvas", "ArticleCanvas.Card"]) {
      for (const example of ["default", "loading", "empty", "error"]) {
        await open(page, name, { theme: { mode, motion: "none" } }, { example });
        expect(await axe(page), `${name} ${example}`).toEqual([]);
      }
    }
    await open(page, "ArticleCanvas", { theme: { mode, motion: "none" } }, { answers: { onPublish: { error: "No network." } } });
    await agent(page, (d) => { d.title = "Schedule every report"; d.blocks[3].text = "New"; d.blocks[2].items[0] = "New"; });
    await page.locator(".aui-article__publish").click();
    await page.locator(edit("intro")).click();
    await tool(page, "Link").click();
    await page.keyboard.press("Enter");
    await expect(page.locator(".aui-article__linkerror")).toBeVisible();
    expect(await axe(page)).toEqual([]);
  });
}
