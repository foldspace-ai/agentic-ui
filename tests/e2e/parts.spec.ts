// The larger parts (src/primitives), each alone on a page: what every one of them has to do, in every browser. What only
// one of them does is in its own spec.
import { expect, test } from "@playwright/test";
import { cutOff, issues, phone, tabKey } from "./forms-page.ts";
import { calls, openPart, PARTS } from "./parts-page.ts";
import { fileWindow } from "./file-window.ts";

for (const [name, states] of Object.entries(PARTS)) for (const [state, code] of Object.entries(states)) {
  test.describe(`${name}, ${state}`, () => {
    for (const mode of ["light", "dark"] as const) for (const dir of ["ltr", "rtl"] as const) {
      test(`axe, ${mode}, ${dir}`, async ({ page }) => {
        await openPart(page, code, { mode, dir });
        expect(await issues(page)).toEqual([]);
      });
    }

    test("Tab reaches every control and gets out again, with a visible focus", async ({ page, browserName }) => {
      await openPart(page, code);
      const wanted = await page.locator("#app").evaluate((app) => [...app.querySelectorAll<HTMLElement>("*")]
        .filter((el) => el.tabIndex >= 0 && !el.matches(":disabled") && el.checkVisibility({ visibilityProperty: true })).length);
      await page.locator("#before").focus();
      const unseen: string[] = [];
      const reached = new Set<number>(); // elements: in a date field, Tab stops at its day, month and year
      for (let i = 0; i < 80; i++) {
        await page.keyboard.press(tabKey(browserName));
        const now = await page.evaluate(() => {
          const el = document.activeElement as HTMLElement;
          const ring = (n: Element | null) => { const s = n && getComputedStyle(n); return !!s && ((s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0 && !/, 0\)$/.test(s.outlineColor)) || s.boxShadow !== "none"); };
          return { id: el.id, at: [...document.querySelectorAll("*")].indexOf(el), inside: !!el.closest("#app"), seen: ring(el) || ring(el.closest("[data-ring]")), el: `${el.tagName} ${el.className}` };
        });
        if (!now.inside) { expect(now.id).toBe("after"); break; }
        reached.add(now.at);
        if (!now.seen) unseen.push(now.el);
      }
      expect({ reached: reached.size, unseen }).toEqual({ reached: wanted, unseen: [] });
    });

    for (const width of [320, 412, 552]) {
      test(`${width}px: nothing is cut off, no sideways scroll`, async ({ page }) => {
        await page.setViewportSize({ width: width + 16, height: 800 });
        await openPart(page, code, { width });
        expect({ sideways: (await phone(page)).sideways, cut: await cutOff(page) }).toEqual({ sideways: 0, cut: [] });
      });
    }

    test("Windows high contrast: buttons and fields have an edge", async ({ page, browserName }) => {
      test.skip(browserName === "webkit", "WebKit has no forced colors");
      await page.emulateMedia({ forcedColors: "active" });
      await openPart(page, code);
      const bare = await page.locator("#app").evaluate((app) => [...app.querySelectorAll<HTMLElement>("button, input:not([type=file]), select")]
        .filter((el) => el.checkVisibility() && ![el, el.closest("[data-ring]")].some((x) => x && parseFloat(getComputedStyle(x).borderTopWidth) > 0 && getComputedStyle(x).borderTopStyle !== "none"))
        .map((el) => el.className));
      expect(bare).toEqual([]);
    });
  });
}

test.describe("a finger", () => {
  for (const [name, states] of Object.entries(PARTS)) for (const [state, code] of Object.entries(states)) {
    test(`${name}, ${state}: targets of 44px, text of 16px in fields, nothing cut off`, async ({ browser, browserName, baseURL }) => {
      test.skip(browserName === "firefox", "Firefox has no phone to emulate");
      const context = await browser.newContext({ baseURL, viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
      const page = await context.newPage();
      await openPart(page, code, { width: 375 });
      expect({ ...(await phone(page)), cut: await cutOff(page) }).toEqual({ sideways: 0, small: [], zooms: [], cut: [] });
      await context.close();
    });
  }
});

test("FileDrop: browse twice, drop and paste hand over real files; dragged or pasted text is left alone", async ({ page, browserName }) => {
  await openPart(page, `return P.FileDrop({ label: "Files", onFiles: (files, how) => calls.push([files.map((f) => f.name + ":" + f.size), how.from]) });`);
  const photo = { name: "photo.png", mimeType: "image/png", buffer: Buffer.from("12345") };
  for (let i = 0; i < 2; i++) {
    const chooser = await fileWindow(page, () => page.getByRole("button", { name: "Drop files here or browse" }).press("Enter"));
    await chooser.setFiles([photo]);
  }
  const send = (type: string, what: "file" | "text") => page.evaluate(([type, what]) => {
    const data = new DataTransfer();
    if (what === "file") data.items.add(new File(["123"], "plan.pdf", { type: "application/pdf" }));
    else data.setData("text/plain", "hello");
    const at = document.querySelector(".aui-drop__area")!;
    const e = type === "paste" ? new ClipboardEvent(type, { bubbles: true, cancelable: true, clipboardData: data }) : new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: data });
    // Firefox gives a page-made paste no data.
    if (e instanceof ClipboardEvent && !e.clipboardData?.types.length) Object.defineProperty(e, "clipboardData", { value: data });
    at.dispatchEvent(e);
    return { taken: e.defaultPrevented, over: document.querySelector(".aui-drop")!.hasAttribute("data-over") };
  }, [type, what] as const);
  expect(await send("dragover", "file")).toEqual({ taken: true, over: true });
  expect(await send("drop", "file")).toEqual({ taken: true, over: false });
  expect(await send("paste", "file")).toEqual({ taken: true, over: false });
  for (const type of ["dragover", "drop", "paste"]) expect(await send(type, "text"), `${browserName} ${type}`).toEqual({ taken: false, over: false });
  expect(await calls(page)).toEqual([[["photo.png:5"], "browse"], [["photo.png:5"], "browse"], [["plan.pdf:3"], "drop"], [["plan.pdf:3"], "paste"]]);
});

test("SearchField: the button to clear is there only with text in the field, and Escape clears it too", async ({ page }) => {
  await openPart(page, `return P.SearchField({ label: "Search 9 items", onInput: (v) => calls.push(v) });`);
  const field = page.getByRole("searchbox", { name: "Search 9 items" }), clear = page.getByRole("button", { name: "Clear the search" });
  await expect(clear).toBeHidden();
  await field.pressSequentially("ab");
  await clear.click();
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("");
  await expect(clear).toBeHidden();
  await field.pressSequentially("c");
  await page.keyboard.press("Escape");
  await expect(field).toHaveValue("");
  expect(await calls(page)).toEqual(["a", "ab", "", "c", ""]);
});

test("ShowMore: opened by keyboard it scrolls in itself, what is under it stays in view, and closes again", async ({ page }) => {
  await openPart(page, PARTS.ShowMore!.closed!);
  const button = page.getByRole("button", { name: "Show all 24" });
  const before = (await page.locator("#after").boundingBox())!.y;
  await button.focus();
  await page.keyboard.press("Enter");
  const list = page.getByRole("group", { name: "Materials" });
  await expect(page.locator("#app li")).toHaveCount(24);
  expect(await list.evaluate((el) => ({ height: el.clientHeight, scrolls: el.scrollHeight > el.clientHeight }))).toEqual({ height: 320, scrolls: true });
  await expect(page.getByRole("button", { name: "Show less" })).toBeFocused();
  expect((await page.locator("#after").boundingBox())!.y - before).toBeLessThanOrEqual(320);
  await page.keyboard.press("Space");
  await expect(page.locator("#app li")).toHaveCount(5);
});
