// What only one of the smaller parts does, in a real browser. What all of them do is in parts.spec.ts.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { calls, openPart, PARTS } from "./parts-page.ts";

for (const dir of ["ltr", "rtl"] as const) {
  test(`Tabs, ${dir}: the arrows go the way they point, bring a hidden tab into its row, and Tab goes on`, async ({ page, browserName }) => {
    await openPart(page, PARTS.Tabs!.many!.replace("P.Tabs({", "P.Tabs({ onSelect: (id) => calls.push(id),"), { dir, width: 320 });
    const ahead = dir === "rtl" ? "ArrowLeft" : "ArrowRight", back = dir === "rtl" ? "ArrowRight" : "ArrowLeft";
    const inRow = () => page.evaluate(() => {
      const a = document.querySelector("[aria-selected=true]")!.getBoundingClientRect(), b = document.querySelector("[role=tablist]")!.getBoundingClientRect();
      return a.left >= b.left - 1 && a.right <= b.right + 1;
    });
    await page.getByRole("tab", { name: "Overview" }).focus();
    await page.keyboard.press(ahead);
    await expect(page.getByRole("tab", { name: "Materials" })).toBeFocused();
    await page.keyboard.press("End");
    await expect(page.getByRole("tabpanel", { name: "History" })).toHaveText("History");
    expect(await inRow()).toBe(true);
    await page.keyboard.press(ahead);
    await expect(page.getByRole("tab", { name: "Overview" })).toBeFocused();
    expect(await inRow()).toBe(true);
    await page.keyboard.press(back);
    await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
    await expect(page.locator("#after")).toBeFocused();
    expect([await calls(page), await page.evaluate(() => scrollY)]).toEqual([["Materials", "History", "Overview", "History"], 0]);
  });
}

test("DateRange: typing a day reports it once, whole; half a day goes back to the one before", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", "WebKit here takes no typing in a date field");
  await openPart(page, `return P.DateRange({ label: "Period", from: "2026-12-01", to: "2026-12-17", onChange: (range, how) => calls.push([range.from, range.to, how.ok]) });`);
  const from = page.getByLabel("From"), to = page.getByLabel("To");
  const start = async (field: typeof from) => {
    await field.click({ position: { x: 14, y: 14 } }); // the month, or the day: the browser's order, so the test types days that read the same in both
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
  };
  await start(from);
  await page.keyboard.type("11112026");
  await to.focus();
  await expect(from).toHaveValue("2026-11-11");
  expect((await calls(page)).at(-1)).toEqual(["2026-11-11", "2026-12-17", true]);
  expect((await calls(page)).filter((c) => /^0/.test((c as string[])[0]!))).toEqual([]);

  const before = (await calls(page)).length;
  await start(to);
  await page.keyboard.press("Backspace");
  await from.focus();
  await expect(to).toHaveValue("2026-12-17");
  expect((await calls(page)).length).toBe(before);

  await start(to);
  await page.keyboard.type("10102026");
  await from.focus();
  await expect(page.getByText("The end is before the start.")).toBeVisible();
  await expect(to).toHaveAttribute("aria-invalid", "true");
  expect((await calls(page)).at(-1)).toEqual(["2026-11-11", "2026-10-10", false]);
});

test("DateRange: the days are side by side in a chat, one above the other where they don't fit", async ({ page }) => {
  const tops = () => page.locator(".aui-range input").evaluateAll((els) => new Set(els.map((el) => Math.round(el.getBoundingClientRect().top))).size);
  await openPart(page, PARTS.DateRange!.set!, { width: 320 });
  expect(await tops()).toBe(1);
  await openPart(page, PARTS.DateRange!.set!, { width: 250 });
  expect(await tops()).toBe(2);
});

test("DownloadButton: the browser saves the file under its name, and the page stays", async ({ page }) => {
  await openPart(page, `return P.DownloadButton({ label: "Download CSV", filename: "März.csv", onDownload: () => calls.push("done"),
    content: async () => P.toCsv([{ name: "Zoë", note: "=1+1" }], [{ key: "name", label: "Name" }, { key: "note", label: "Note" }]) });`);
  const url = page.url(), button = page.getByRole("button", { name: "Download CSV" });
  for (let i = 0; i < 2; i++) {
    const saving = page.waitForEvent("download");
    await button.focus();
    await page.keyboard.press("Enter");
    const file = await saving;
    expect([file.suggestedFilename().normalize("NFC"), readFileSync(await file.path(), "utf8")]).toEqual(["März.csv", "\ufeffName,Note\r\nZoë,'=1+1\r\n"]);
  }
  await expect(page.getByRole("status")).toHaveText("März.csv downloaded");
  await expect(button).toBeFocused();
  expect([await calls(page), page.url()]).toEqual([["done", "done"], url]);
});

test("Pager: right to left the arrows point the other way, and the last page keeps the focus", async ({ page }) => {
  const code = `return P.Pager({ label: "Invoices", page: 14, total: 143, onPage: (n) => calls.push(n) });`;
  await openPart(page, code, { dir: "rtl" });
  expect(await page.getByRole("button", { name: "Next page" }).locator("svg").evaluate((el) => getComputedStyle(el).scale)).toBe("-1 1");
  await page.getByRole("button", { name: "Next page" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status")).toHaveText("141–143 of 143");
  await page.keyboard.press("Enter"); // aria-disabled, not disabled: it still has the focus
  await expect(page.getByRole("button", { name: "Next page" })).toBeFocused();
  expect(await calls(page)).toEqual([15]);
});
