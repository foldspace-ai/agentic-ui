// CodeCanvas in a browser: typing with the colors under the field, the keys of an editor (and the way out of it), the agent's
// edits while the user writes, a run, long code, narrow columns, a phone, RTL, light and dark.
import { expect, test, type Page } from "@playwright/test";
import { axe, calls, cutOff, open, PHONE, tabKey, tabThrough, tooSmall } from "./editors.ts";

const FIELD = ".aui-code__field";
const RUN = ".aui-code__run";
const RESULT = { columns: ["name", "churned_on", "mrr"], rows: [["Northwind", "2026-08-21", 4200], ["Summit", null, 1240.5]], note: "First 2 of 9 rows" };
/** The agent's next version of the code. */
const agent = (page: Page, from: string, to: string) => page.evaluate(([from, to]) => {
  const w = window as any;
  w.data = { ...w.data, code: w.data.code.replace(from, to) };
  w.handle.update({ data: w.data });
}, [from, to] as const);
const value = (page: Page) => page.locator(FIELD).inputValue();
/** Where the caret is: the text of its line up to it. */
const before = (page: Page) => page.locator(FIELD).evaluate((el: HTMLTextAreaElement) => el.value.slice(0, el.selectionStart).split("\n").pop());
/** Puts the caret after some text. */
const caretAfter = (page: Page, words: string) => page.locator(FIELD).evaluate((el: HTMLTextAreaElement, words) => {
  el.focus();
  const at = el.value.indexOf(words) + words.length;
  el.setSelectionRange(at, at);
}, words);
const drawn = (page: Page) => page.locator(".aui-code__colors > div").evaluateAll((all) => all.map((l) => l.textContent).join("\n"));

test("typing: the colored code under the field is the same text in the same place, line by line", async ({ page }) => {
  await open(page, "CodeCanvas");
  await caretAfter(page, "LIMIT 100");
  await page.keyboard.type(" -- a longer line than any other in the whole query, with wide MMMM and narrow iiii letters");
  expect(await drawn(page)).toBe(await value(page));
  const off = await page.evaluate((sel) => {
    const field = document.querySelector<HTMLTextAreaElement>(sel)!, colors = document.querySelector<HTMLElement>(".aui-code__colors")!;
    const a = field.getBoundingClientRect(), b = colors.getBoundingClientRect(), s = getComputedStyle(field), t = getComputedStyle(colors);
    return {
      box: [a.x - b.x, a.y - b.y, a.width - b.width].map(Math.abs).some((d) => d > 0.5),
      hidden: field.scrollWidth > field.clientWidth + 1 || field.scrollHeight > field.clientHeight + 1,
      font: (["fontFamily", "fontSize", "lineHeight", "letterSpacing", "tabSize", "paddingLeft", "paddingTop"] as const).filter((k) => s[k] !== t[k]),
      lines: [...document.querySelectorAll(".aui-code__gutter > div")].some((g, i) => Math.abs(g.getBoundingClientRect().y - colors.children[i]!.getBoundingClientRect().y) > 0.5),
    };
  }, FIELD);
  expect(off).toEqual({ box: false, hidden: false, font: [], lines: false });
});

test("the keys of an editor: Enter keeps the indent, Tab and Shift+Tab move lines, and the browser's undo takes each back", async ({ page, browserName }) => {
  await open(page, "CodeCanvas");
  await page.locator(FIELD).click();
  await caretAfter(page, "  a.plan,");
  await page.keyboard.press("Enter");
  await page.keyboard.type("round(");
  await page.keyboard.press("Enter");
  expect(await before(page)).toBe("    ");
  await page.keyboard.type("1)");
  await expect(page.locator(".aui-code__position")).toHaveText("Ln 6, Col 7");
  const typed = await value(page);
  expect(typed).toContain("  a.plan,\n  round(\n    1)\n  s.canceled_at");
  await page.keyboard.press("Tab");
  expect(await value(page)).toContain("    1)  \n");
  await page.keyboard.press("ControlOrMeta+z");
  if (browserName === "webkit" && (await value(page)) !== typed) {
    // Safari on a Mac takes back all that was written in one go, the indent with it, and gives all of it again. WebKit on
    // Linux goes step by step, like the other browsers.
    expect(await value(page)).not.toContain("    1)");
    await page.keyboard.press("ControlOrMeta+Shift+z");
    expect(await value(page)).toContain("    1)  \n");
    for (let i = 0; i < 2; i++) await page.keyboard.press("Backspace");
  }
  expect(await value(page)).toBe(typed);
  await page.keyboard.press("Shift+ArrowUp");
  await page.keyboard.press("Tab");
  expect(await value(page)).toContain("\n    round(\n      1)\n");
  await page.keyboard.press("Shift+Tab");
  expect(await value(page)).toBe(typed);
});

test("keyboard: Tab reaches every control with a visible focus and gets out again; once the user writes Tab indents, and Esc gives it back", async ({ page, browserName }) => {
  await open(page, "CodeCanvas", {}, { answers: { onRun: RESULT, onSave: null } });
  const { stops, unseen, out } = await tabThrough(page, browserName);
  expect(stops).toEqual(["button aui-copy__button", "button aui-code__save", "button aui-code__run", "textarea aui-code__field"]);
  expect([unseen, out]).toEqual([[], true]);
  await caretAfter(page, "LIMIT 100");
  await page.keyboard.type("0");
  await page.keyboard.press("Tab");
  await expect(page.locator(FIELD)).toBeFocused();
  // The field is as high as the code and scrolls: its focus ring is around the editor it scrolls in.
  await expect(page.locator(".aui-code__editor")).toHaveCSS("box-shadow", /0px 0px 0px 3px/);
  await page.keyboard.press("Escape");
  await page.keyboard.press(tabKey(browserName));
  await expect(page.locator(FIELD)).not.toBeFocused();
  await expect(page.locator(".aui-code__editor")).toHaveCSS("box-shadow", "none");
  expect((await calls(page)).filter(([k]) => k === "onRun")).toEqual([]);
});

test("the agent edits while the user is in the code: the caret and the scroll stay, its lines are marked; Show changes, Undo", async ({ page }) => {
  await open(page, "CodeCanvas", {}, { controlled: true });
  await caretAfter(page, "JOIN subscr");
  await agent(page, "SELECT\n", "SELECT\n  a.id,\n");
  await expect(page.locator(".aui-code__note")).toContainText("The agent changed line 3.");
  await expect(page.locator(FIELD)).toBeFocused();
  expect(await before(page)).toBe("JOIN subscr");
  await page.getByRole("button", { name: "Show changes" }).click();
  await expect(page.locator('.aui-code__diff [data-op="+"]')).toContainText("a.id,");
  await expect(page.locator(FIELD)).toBeHidden();
  await page.getByRole("button", { name: "Back to editing" }).click();
  await expect(page.locator(FIELD)).toBeFocused();
  await page.getByRole("button", { name: "Undo" }).click();
  expect(await value(page)).not.toContain("a.id,");
  await expect(page.locator(FIELD)).toBeFocused();
  await expect(page.locator(".aui-code__note")).toHaveCount(0);
});

test("a run by keyboard: the rows, the focus stays in the code; a failure points at its line, Try again leaves the focus on Run", async ({ page }) => {
  await open(page, "CodeCanvas", {}, { on: ["onDataChange"], answers: { onRun: RESULT } });
  await page.locator(FIELD).click();
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(page.locator(".aui-code__table tbody tr")).toHaveCount(2);
  await expect(page.locator(".aui-code__table td").nth(2)).toHaveText("4,200");
  await expect(page.locator(FIELD)).toBeFocused();
  expect((await calls(page)).map(([k, d]) => [k, d.reason ?? d.language])).toEqual([["onRun", "sql"], ["onDataChange", "run"]]);
  await page.evaluate(() => { (window as any).answers.onRun = { error: "column a.plan does not exist (line 4)" }; });
  await page.locator(RUN).click();
  await expect(page.getByRole("alert")).toContainText("column a.plan does not exist (line 4)");
  await page.locator("button.aui-code__problem").click();
  expect(await page.locator(FIELD).evaluate((el: HTMLTextAreaElement) => el.value.slice(el.selectionStart, el.selectionEnd))).toBe("  a.plan,");
  await page.evaluate(() => { (window as any).answers.onRun = { output: "ok" }; });
  await page.getByRole("button", { name: "Try again" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".aui-code__output")).toHaveText("ok");
  await expect(page.locator(RUN)).toBeFocused();
});

test("long code scrolls in the editor, under its line numbers, and follows the caret; the agent's edit moves it only for who isn't writing", async ({ page }) => {
  const code = Array.from({ length: 200 }, (_, i) => `note ${i + 1} ${"wide ".repeat(40)}`).join("\n");
  await open(page, "CodeCanvas", { data: { title: "Notes", language: "text", code } }, { height: 600 });
  await page.evaluate((code) => { (window as any).data = { title: "Notes", language: "text", code }; }, code);
  const box = page.locator(".aui-code__scroll");
  const at = () => box.evaluate((el) => [Math.round(el.scrollLeft), Math.round(el.scrollTop)] as const);
  expect(await box.evaluate((el) => el.scrollHeight > el.clientHeight && el.scrollWidth > el.clientWidth)).toBe(true);
  await box.evaluate((el) => { el.scrollLeft = 300; });
  expect(await page.evaluate(() => Math.round(document.querySelector(".aui-code__gutter")!.getBoundingClientRect().x - document.querySelector(".aui-code__scroll")!.getBoundingClientRect().x))).toBe(0);
  await agent(page, "note 150 ", "line 150 ");
  await expect.poll(async () => (await at())[1]).toBeGreaterThan(1000);
  await caretAfter(page, "line 150");
  const was = await at();
  await agent(page, "note 3 ", "line 3 ");
  await expect(page.locator(".aui-code__note")).toContainText("line 3.");
  expect((await at())[1]).toBe(was[1]);
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test("narrow columns: nothing is cut or sticks out, as the page (a result, a problem, the agent's note) and as its card", async ({ page }) => {
  for (const props of [{ size: "full" }, {}]) {
    await open(page, "CodeCanvas", props, { answers: { onRun: RESULT, onSave: null } });
    for (const width of [720, 520, 375, 320]) expect(await cutOff(page, width), `${JSON.stringify(props)} ${width}px`).toEqual([]);
  }
  await open(page, "CodeCanvas", { size: "full" }, { answers: { onRun: RESULT, onSave: null } });
  await page.locator(RUN).click();
  await agent(page, "  a.plan,\n", "  a.plan,,\n  FROM\n");
  await expect(page.locator("button.aui-code__problem")).toBeVisible();
  for (const width of [720, 520, 375, 320]) expect(await cutOff(page, width), `${width}px`).toEqual([]);
});

test("the status line with wider letters (Linux's, a reader's own spacing): the hint gives way, what is wrong is never cut", async ({ page }) => {
  await open(page, "CodeCanvas", { size: "full" });
  await page.addStyleTag({ content: ".aui-code__status { letter-spacing: .1em; }" });
  for (let width = 561; width < 800; width += 14) expect(await cutOff(page, width), `${width}px`).toEqual([]);
});

test.describe("a phone", () => {
  test.use(PHONE);
  test("\"Open on a computer\"; the page, where it is asked for, has 44px targets and 16px code; right to left too", async ({ page }) => {
    await open(page, "CodeCanvas");
    await expect(page.getByText("Open on a computer")).toBeVisible();
    await expect(page.locator(".aui-code__page")).toHaveCount(0);
    expect(await tooSmall(page)).toEqual([]);
    for (const props of [{ size: "full" }, { size: "full", dir: "rtl", locale: "he-IL" }]) {
      await open(page, "CodeCanvas", props, { answers: { onRun: { error: "no" }, onSave: null } });
      await page.locator(RUN).tap();
      await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
      await agent(page, "  a.plan,\n", "  a.plan,\n  FROM FROM\n");
      await expect(page.locator("button.aui-code__problem")).toBeVisible();
      expect(await tooSmall(page)).toEqual([]);
    }
  });
});

test("right to left: the words mirror, the code and its line numbers don't", async ({ page }) => {
  await open(page, "CodeCanvas", { dir: "rtl", locale: "he-IL" });
  await page.setViewportSize({ width: 900, height: 900 });
  const x = (s: string) => page.locator(s).first().evaluate((el) => el.getBoundingClientRect().x);
  expect(await x(".aui-code__actions")).toBeLessThan(await x(".aui-code__title"));
  expect(await x(".aui-code__problem")).toBeLessThan(await x(".aui-code__position"));
  expect(await x(".aui-code__gutter")).toBeLessThan(await x(FIELD));
  expect(await page.locator(FIELD).evaluate((el) => getComputedStyle(el).direction)).toBe("ltr");
});

test("high contrast: the code is drawn once, by the field, in the reader's colors", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "only Chromium emulates it");
  await page.emulateMedia({ forcedColors: "active" });
  await open(page, "CodeCanvas");
  const seen = await page.locator(FIELD).evaluate((el) => { const s = getComputedStyle(el) as any; return [s.webkitTextFillColor, s.color]; });
  expect(seen).not.toContain("rgba(0, 0, 0, 0)");
  await expect(page.locator(".aui-code__colors")).toBeHidden();
});

for (const mode of ["light", "dark"]) {
  // On a Mac the hint is "⌘" and the Enter sign: no letters, so axe doesn't measure it there.
  test(`axe, ${mode}: the keys on Run as Windows and Linux show them, in the default and in brand colors, under the mouse too`, async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, "platform", { get: () => "Linux x86_64" }));
    for (const primary of [undefined, "#0f766e", "#c2410c", "#7c3aed"]) {
      await open(page, "CodeCanvas", { theme: { mode, motion: "none", ...(primary && { primary }) } }, { answers: { onRun: RESULT } });
      await expect(page.locator(".aui-code__kbd")).toHaveText("Ctrl");
      expect(await axe(page, RUN), `${primary ?? "default"}`).toEqual([]);
      await page.locator(RUN).hover();
      expect(await axe(page, RUN), `${primary ?? "default"}, under the mouse`).toEqual([]);
    }
  });

  test(`axe, ${mode}: every state, a result, a failure, a problem and the agent's changes, the page and the card`, async ({ page }) => {
    for (const name of ["CodeCanvas", "CodeCanvas.Card"]) {
      for (const example of ["default", "loading", "empty", "error"]) {
        await open(page, name, { theme: { mode, motion: "none" } }, { example });
        expect(await axe(page), `${name} ${example}`).toEqual([]);
      }
    }
    await open(page, "CodeCanvas", { theme: { mode, motion: "none" } }, { answers: { onRun: RESULT, onSave: null } });
    await page.locator(RUN).click();
    await expect(page.locator(".aui-code__table")).toBeVisible();
    expect(await axe(page), "a result").toEqual([]);
    await page.evaluate(() => { (window as any).answers.onRun = { error: "no such table (line 7)" }; });
    await page.locator(RUN).click();
    await agent(page, "LIMIT 100", "LIMIT 50");
    expect(await axe(page), "a failure and the agent's note").toEqual([]);
    await page.getByRole("button", { name: "Show changes" }).click();
    expect(await axe(page), "the changes").toEqual([]);
  });
}
