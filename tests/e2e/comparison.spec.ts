// Comparison in a browser: choosing by keyboard, where the focus goes, two to four columns at every width, all the rows in a
// chat, a phone, RTL, axe.
import { expect, test, type Page } from "@playwright/test";
import { innerScroll, axe, calls, cutOff, open, PHONE, ring, tabKey, tooSmall } from "./records.ts";

const radio = (page: Page, name: string) => page.getByRole("radio", { name: new RegExp(`^${name}`) });
const button = (page: Page, name: string) => page.getByRole("button", { name: `Choose ${name}` });
/** Marks the option, and gives the button that chooses it. */
const choose = async (page: Page, name: string) => {
  await radio(page, name).check();
  return button(page, name);
};
/** Four options, read-only or not. */
const four = (page: Page, selectable: boolean) => page.evaluate((selectable) => {
  const h = (window as any).handle, d = h.props.data;
  const items = [...d.items, { id: "enterprise", name: "Enterprise", price: "Custom", priceSub: "talk to sales" }];
  h.update({ data: { ...d, items, selectable } });
}, selectable);

test("keyboard: Tab goes options, switch, way out, button; the arrows mark an option; Enter chooses once and the focus goes to the line that says so", async ({ page, browserName }) => {
  await open(page, "Comparison", { size: "full" }, { on: ["onSubmit"] });
  for (const target of [radio(page, "Team"), page.getByRole("switch"), page.locator(".aui-compare__cancel"), button(page, "Team")]) {
    await page.keyboard.press(tabKey(browserName));
    await expect(target).toBeFocused();
    if (target !== radio(page, "Team") && !(await target.evaluate((el) => el.matches("input")))) expect(await ring(page)).toBe(true);
  }
  // The radio itself is see-through: the ring is around the option's name.
  await radio(page, "Team").focus();
  expect(await radio(page, "Team").evaluate((el) => getComputedStyle(el.closest("label")!).outlineStyle)).toBe("solid");
  // Safari has no ring after an arrow key: the mark is where the focus is.
  await page.keyboard.press("ArrowRight");
  await expect(radio(page, "Business")).toBeFocused();
  await expect(radio(page, "Business")).toBeChecked();
  await expect(button(page, "Business")).toBeEnabled();
  await page.keyboard.press("ArrowLeft");
  await expect(radio(page, "Team")).toBeChecked();
  await page.getByRole("switch").focus();
  await page.keyboard.press("Space");
  await expect(page.getByRole("switch")).toBeFocused();
  await expect(page.getByRole("switch")).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText("Two-step sign-in")).toBeHidden();
  await button(page, "Team").focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(page.locator(".aui-compare__done")).toBeFocused();
  await expect(page.locator(".aui-compare__done")).toContainText("You're moving to Team");
  expect(await calls(page)).toEqual([["onSubmit", { chosen: "team", label: "Team" }]]);
});

test("a choice that fails: the message has the focus, and a key still held down chooses nothing", async ({ page }) => {
  await open(page, "Comparison");
  await page.evaluate(() => {
    const w = window as any;
    w.tries = 0;
    w.handle.update({ onSubmit: () => { w.tries++; return Promise.reject(new Error("The plan is locked")); } });
  });
  await (await choose(page, "Business")).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("The plan is locked")).toBeVisible();
  await expect(page.locator(".aui-compare__error")).toBeFocused();
  await page.keyboard.press("Enter");
  expect(await page.evaluate(() => (window as any).tries)).toBe(1);
  await expect(button(page, "Business")).toBeEnabled();
});

test("in a chat: five rows on a page with arrows, nothing scrolls inside the card, and the names and the buttons stay where they are", async ({ page }) => {
  await open(page, "Comparison", { size: "compact" });
  await cutOff(page, 412);
  const rows = page.locator(".aui-compare__label");
  await expect(rows).toHaveCount(5);
  await expect(page.getByRole("button", { name: /Show all/ })).toHaveCount(0);
  const at = async () => [(await page.locator(".aui-compare__row--head").boundingBox())!.y, (await button(page, "Team").boundingBox())!.y, (await page.locator("#box .aui-card").boundingBox())!.height];
  const before = await at();
  await page.locator(".aui-pager__next").focus(); // a click doesn't focus a button in Safari
  await page.keyboard.press("Enter");
  await expect(page.locator(".aui-pager [role=status]")).toHaveText("6–8 of 8");
  await expect(rows).toHaveCount(3);
  // A short last page: the card keeps its height, so the buttons don't come up under the finger.
  (await at()).forEach((px, i) => expect(Math.abs(px - before[i]!), "within a pixel").toBeLessThan(1));
  expect(before[2]).toBeLessThanOrEqual(450);
  expect(await innerScroll(page)).toEqual([]);
  await expect(button(page, "Team")).toBeInViewport();
});

test("two, three and four columns: nothing sticks out of the card or is cut, from 320 to 720px", async ({ page }) => {
  for (const data of ["quotes", "plans"]) {
    await open(page, "Comparison", { size: "full" });
    if (data === "quotes") await page.evaluate(() => { const h = (window as any).handle, d = h.props.data; h.update({ data: { ...d, items: d.items.slice(1), selectable: false } }); });
    for (const width of [320, 375, 480, 553, 554, 720]) expect(await cutOff(page, width), `${data}, ${width}px`).toEqual([]);
  }
  await four(page, true);
  for (const width of [412, 554, 720]) expect(await cutOff(page, width), `four, ${width}px`).toEqual([]);
});

test("four columns in a narrow card scroll inside it: the labels stay, the page doesn't move, and the keyboard can scroll it", async ({ page, browserName }) => {
  await page.setViewportSize({ width: 340, height: 800 });
  await open(page, "Comparison");
  await four(page, false);
  const scroll = page.locator(".aui-compare__rows > .aui-pages__list");
  expect(await scroll.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  const label = page.locator(".aui-compare__label").first();
  const before = (await label.boundingBox())!.x;
  await page.keyboard.press(tabKey(browserName));
  if (browserName === "firefox") await page.keyboard.press("Tab"); // it stops on every scroller first
  await expect(page.getByRole("table")).toBeFocused();
  expect(await ring(page)).toBe(true);
  // Up to the fourth option. WebKit does nothing on the first press in a scroller, so: until it is there.
  await expect(async () => {
    await page.keyboard.press("ArrowRight");
    expect(await scroll.evaluate((el) => el.scrollWidth - el.clientWidth - el.scrollLeft)).toBeLessThan(2);
  }).toPass({ intervals: [300], timeout: 10_000 });
  expect(Math.abs((await label.boundingBox())!.x - before)).toBeLessThan(8);
});

test("a narrow card: no long name leaves its own column, whichever column is recommended", async ({ page }) => {
  for (const dir of ["ltr", "rtl"]) {
    for (const [n, rec] of [[2, 0], [2, 1], [3, 0], [3, 1], [3, 2], [4, 0], [4, 1], [4, 3]] as const) {
      await open(page, "Comparison", { dir, size: "full" });
      await page.evaluate(([n, rec]) => {
        const items = Array.from({ length: n }, (_, i) => ({ id: `i${i}`, name: i ? `Option ${i + 1}` : "Internationalization", price: "$12" }));
        const values = (f: (i: number) => unknown) => Object.fromEntries(items.map((it, i) => [it.id, f(i)]));
        const long = "Warranty that also covers accidental damage and theft abroad", word = "Donaudampfschifffahrtsgesellschaft";
        (window as any).handle.update({ data: { title: "Laptops", items, recommended: { id: `i${rec}`, reason: "It fits." }, rows: [
          { group: long, label: long, hint: long, values: values((i) => i) },
          { label: word, hint: word, values: values(() => true) },
          { label: "Support", values: values(() => "Email and chat, every day of the week") },
          { label: "Maker", values: values((i) => (i ? "Own" : word)) },
        ] } });
      }, [n, rec] as const);
      for (const width of [320, 375]) {
        const out = await cutOff(page, width);
        if (n < 4) expect(out, `${dir}, ${n} columns, ${rec} recommended, ${width}px`).toEqual([]); // four scroll inside the card
        const crossing = await page.evaluate(() => {
          const range = document.createRange();
          return [...document.querySelectorAll(".aui-compare__label, .aui-compare__item, .aui-compare__cell, .aui-compare__group")].flatMap((el) => {
            const column = el.getBoundingClientRect();
            return [...el.querySelectorAll("*"), el].filter((x) => !x.closest(".aui-sr, svg")).flatMap((x) => [...x.childNodes].filter((t) => t.nodeType === 3)).flatMap((t) => {
              range.selectNodeContents(t);
              return [...range.getClientRects()].filter((r) => r.left < column.left - 1 || r.right > column.right + 1).map(() => `${el.className}: ${t.textContent}`);
            });
          });
        });
        expect(crossing, `${dir}, ${n} columns, ${rec} recommended, ${width}px`).toEqual([]);
      }
    }
  }
});

test.describe("a phone", () => {
  test.use(PHONE);
  test("44px targets, the way out under the table, no sideways page scroll; right to left too", async ({ page }) => {
    for (const props of [{}, { dir: "rtl", locale: "he-IL" }]) {
      await open(page, "Comparison", props);
      expect(await tooSmall(page)).toEqual([]);
      await page.locator(".aui-pager__next").tap();
      expect(await tooSmall(page), "the next page").toEqual([]);
      const table = (await page.locator(".aui-compare__rows").boundingBox())!, cancel = (await page.locator(".aui-compare__cancel").boundingBox())!;
      expect(cancel.y).toBeGreaterThanOrEqual(table.y + table.height);
    }
  });
});

test("right to left: the highlight is on the recommended column, in every row", async ({ page }) => {
  for (const dir of ["ltr", "rtl"]) {
    for (const width of [400, 700]) {
      await open(page, "Comparison", { dir, size: "full" });
      await cutOff(page, width);
      const marked = await page.evaluate(() => {
        const at = (el: Element) => { const r = el.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right)].join(); };
        const name = [...document.querySelectorAll(".aui-compare__item")].find((el) => el.textContent!.startsWith("Team"))!;
        return { name: at(name), cells: [...new Set([...document.querySelectorAll("[data-on]")].map(at))], rows: document.querySelectorAll(".aui-compare__cell[data-on]").length };
      });
      expect(marked, `${dir} ${width}`).toEqual({ name: marked.name, cells: [marked.name], rows: 8 });
    }
  }
});

for (const mode of ["light", "dark"]) {
  test(`axe, ${mode}: to choose, narrow with four columns, the next page, chosen, cancelled, failed, loading, empty and error`, async ({ page }) => {
    const props = { theme: { mode, motion: "none" } };
    for (const example of ["default", "loading", "empty", "error"]) {
      await open(page, "Comparison", props, { example });
      expect(await axe(page), example).toEqual([]);
    }
    for (const answer of [{ chosen: "team" }, { cancelled: true }]) {
      await open(page, "Comparison", { ...props, answer });
      expect(await axe(page), JSON.stringify(answer)).toEqual([]);
    }
    await open(page, "Comparison", { ...props, size: "compact" });
    await page.locator(".aui-pager__next").click();
    expect(await axe(page), "the next page").toEqual([]);
    await page.evaluate(() => (window as any).handle.update({ onSubmit: () => Promise.reject(new Error("The plan is locked")) }));
    await button(page, "Team").click();
    await expect(page.getByText("The plan is locked")).toBeVisible();
    expect(await axe(page), "failed").toEqual([]);
    await four(page, false);
    await cutOff(page, 360);
    expect(await axe(page), "four, narrow").toEqual([]);
  });
}
