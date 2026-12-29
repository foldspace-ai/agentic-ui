// FileUpload in a browser: files that can't be used, a cancel half way, the network that goes away and one file tried again,
// with real requests; the keyboard, a finger, every width, RTL, axe, and how high it gets in the chat.
import { expect, test, type Page, type Route } from "@playwright/test";
import { issues, open as openForm, phone } from "./forms-page.ts";
import { fileWindow } from "./file-window.ts";
import { axe, calls, cutOff, open, PHONE, ring, tabKey, tooSmall } from "./records.ts";

const MB = 1_000_000;
const row = (page: Page, name: string) => page.locator(".aui-drop__file").filter({ has: page.getByText(name, { exact: true }) });
const status = (page: Page) => page.locator(".aui-file-upload__status");
const submit = (page: Page) => page.locator(".aui-file-upload__submit");

interface Draft { name: string; size?: number; type?: string }
/** Drops files on the card, as the desktop does. Their size is only said: nobody makes 30 MB here. */
const drop = (page: Page, files: Draft[]) => page.evaluate((files) => {
  // A DataTransfer hands out new File objects: the sizes go with the event.
  const given = files.map(({ name, size, type = "" }) => {
    const f = new File(["x"], name, { type, lastModified: 1 });
    if (size !== undefined) Object.defineProperty(f, "size", { value: size });
    return f;
  });
  const carried = { types: ["Files"], files: given, items: given.map((f) => ({ kind: "file", getAsFile: () => f, webkitGetAsEntry: () => ({ isDirectory: false }) })), dropEffect: "none" };
  for (const type of ["dragover", "drop"]) {
    const e = new DragEvent(type, { bubbles: true, cancelable: true });
    Object.defineProperty(e, "dataTransfer", { value: carried });
    document.querySelector(".aui-drop")!.dispatchEvent(e);
  }
}, files);

/**
 * The card with an onUpload that sends real requests to /upload/<name>. The test answers them by hand: `answer(name)`. How
 * much is sent is the test's too (`part(name, 0.4)`): a browser says it only for a real server.
 */
async function start(page: Page, data: object = {}, props: object = {}) {
  const held = new Map<string, Route>(), asked: string[] = [], aborted: string[] = [];
  const nameOf = (url: string) => decodeURIComponent(url.split("/upload/")[1]!);
  await page.route("**/upload/*", (route) => { asked.push(nameOf(route.request().url())); held.set(nameOf(route.request().url()), route); });
  page.on("requestfailed", (r) => { if (r.url().includes("/upload/")) aborted.push(nameOf(r.url())); });
  await open(page, "FileUpload", { size: "compact", ...props }, { on: ["onSubmit", "onCancel"] });
  await page.evaluate((data) => {
    const w = window as any;
    w.parts = {};
    w.handle.update({
      data: { title: "Files for the report", accept: ".pdf,.png,.csv", maxSize: 20_000_000, maxFiles: 5, ...data },
      onUpload: async (file: File, { progress, signal }: { progress(n: number): void; signal: AbortSignal }) => {
        w.parts[file.name] = progress;
        const res = await fetch(`/upload/${encodeURIComponent(file.name)}`, { method: "POST", body: "x", signal });
        if (!res.ok) throw new Error("The server didn't take it.");
        return res.json();
      },
    });
  }, data);
  return {
    asked, aborted,
    part: (name: string, n: number) => page.evaluate(([name, n]) => (window as any).parts[name as string](n), [name, n] as const),
    answer: async (name: string) => { await expect.poll(() => held.has(name)).toBe(true); await held.get(name)!.fulfill({ json: { id: `ref-${name}` } }); held.delete(name); },
    cut: async (name: string) => { await expect.poll(() => held.has(name)).toBe(true); await held.get(name)!.abort("internetdisconnected"); held.delete(name); },
  };
}

test("a .mov, a 30 MB file, the same file twice, and 4 files where 3 fit: one clear reason for each, and the good ones go on", async ({ page }) => {
  const up = await start(page, { maxFiles: 3 });
  await drop(page, [{ name: "site.png", size: 2.1 * MB }, { name: "walk.mov", size: 5 * MB, type: "video/quicktime" }, { name: "scan.pdf", size: 30 * MB }]);
  await drop(page, [{ name: "site.png", size: 2.1 * MB }]);
  await expect(row(page, "walk.mov")).toContainText("This type can't be used. Add PDF, PNG, or CSV.");
  await expect(row(page, "scan.pdf")).toContainText("30 MB is too large. The most is 20 MB.");
  await expect(page.getByText("Already added.")).toHaveCount(1);
  await drop(page, [{ name: "b.pdf", size: 10 }, { name: "c.pdf", size: 10 }, { name: "d.pdf", size: 10 }]);
  // The files that were just added are the ones in view: the last page.
  await expect(page.getByRole("button", { name: /Show all/ })).toHaveCount(0);
  await expect(row(page, "d.pdf")).toContainText("Only 3 files can be added.");
  for (const name of ["site.png", "b.pdf", "c.pdf"]) await up.answer(name);
  await expect(status(page)).toHaveText("3 ready, 4 can't be used");
  expect(up.asked.sort()).toEqual(["b.pdf", "c.pdf", "site.png"]);
  // Room again: the one too many can go now. c.pdf is a page back.
  await page.locator(".aui-file-upload__files .aui-pager__turn").first().click();
  await page.getByRole("button", { name: "Remove c.pdf" }).click();
  await page.getByRole("button", { name: "Try d.pdf again" }).click();
  await up.answer("d.pdf");
  await submit(page).click();
  expect((await calls(page)).map(([k, d]) => [k, d.files.map((f: { id: string }) => f.id)])).toEqual([["onSubmit", ["ref-site.png", "ref-b.pdf", "ref-d.pdf"]]]);
  await expect(page.locator(".aui-receipt")).toContainText("3 files added");
});

test("cancelled half way: that request is aborted, the others go on; then the network goes away, and one file is tried again", async ({ page }) => {
  const up = await start(page);
  await drop(page, [{ name: "a.pdf", size: 8.4 * MB }, { name: "b.pdf", size: 4 * MB }, { name: "c.pdf", size: 4 * MB }]);
  await expect.poll(() => up.asked.length).toBe(3);
  await up.part("a.pdf", 0.5);
  await expect(row(page, "a.pdf")).toContainText("4.2 of 8.4 MB");
  await expect(row(page, "a.pdf").getByRole("progressbar")).toHaveAttribute("aria-valuenow", "50");
  await page.getByRole("button", { name: "Cancel a.pdf" }).click();
  await expect(row(page, "a.pdf")).toHaveCount(0);
  await expect.poll(() => up.aborted).toEqual(["a.pdf"]);
  await up.answer("b.pdf");
  await expect(status(page)).toHaveText("1 of 2 ready");
  await up.cut("c.pdf");
  await expect(row(page, "c.pdf")).toHaveAttribute("data-status", "failed");
  await expect(status(page)).toHaveText("1 ready, 1 can't be used");
  await expect(submit(page)).toBeEnabled();
  await page.getByRole("button", { name: "Try c.pdf again" }).click();
  await up.answer("c.pdf");
  await expect(status(page)).toHaveText("2 ready");
  expect(up.asked).toEqual(["a.pdf", "b.pdf", "c.pdf", "c.pdf"]);
});

test("Stop all aborts every request on its way, and what is ready stays", async ({ page }) => {
  const up = await start(page);
  await drop(page, [{ name: "a.pdf", size: 10 }, { name: "b.pdf", size: 10 }, { name: "c.pdf", size: 10 }]);
  await up.answer("a.pdf");
  await expect(status(page)).toHaveText("1 of 3 ready");
  await page.getByRole("button", { name: "Stop all" }).click();
  await expect.poll(() => [...up.aborted].sort()).toEqual(["b.pdf", "c.pdf"]);
  await expect(status(page)).toHaveText("1 ready");
  await expect(page.locator(".aui-drop__file")).toHaveCount(1);
});

test("browse by keyboard, remove, and send: the focus keeps its place and ends on the receipt", async ({ page, browserName }) => {
  const up = await start(page);
  await page.keyboard.press(tabKey(browserName));
  expect(await ring(page)).toBe(true);
  const chooser = await fileWindow(page, () => page.keyboard.press("Enter"));
  expect(chooser.isMultiple()).toBe(true);
  await chooser.setFiles([{ name: "a.pdf", mimeType: "application/pdf", buffer: Buffer.from("a") }, { name: "b.pdf", mimeType: "application/pdf", buffer: Buffer.from("b") }]);
  await up.answer("a.pdf");
  await up.answer("b.pdf");
  await expect(status(page)).toHaveText("2 ready");
  await page.getByRole("button", { name: "Remove a.pdf" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Remove b.pdf" })).toBeFocused();
  await submit(page).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".aui-receipt")).toBeFocused();
  expect((await calls(page)).map(([k]) => k)).toEqual(["onSubmit"]);
});

const FULL_LIST: Draft[] = [
  { name: "site-photo-1.png", size: 2.1 * MB }, { name: "a-very-long-name-of-an-inspection-report-from-the-north-entrance.pdf", size: 8.4 * MB }, { name: "walkthrough.mov", size: 5 * MB },
  { name: "too-big.pdf", size: 30 * MB }, { name: "sensor-export.csv", size: 1.9 * MB }, { name: "plan.pdf", size: 1 * MB }, { name: "plan-2.pdf", size: 1 * MB }, { name: "plan-3.pdf", size: 1 * MB },
];
/** Some ready, some on their way, some that can't be used. */
async function busy(page: Page, props: object = {}) {
  const up = await start(page, { note: "Photos of the whole area work best.", template: { label: "Download the template", href: "/t.csv" } }, props);
  await drop(page, FULL_LIST);
  await up.answer("site-photo-1.png");
  await up.part(FULL_LIST[1]!.name, 0.64);
  await expect(status(page)).toHaveText(/1 of 5/);
}

test("in the chat (412 px) it stays under 450 px with many files, three on a page, nothing scrolls in the card and the buttons stay in view", async ({ page }) => {
  await busy(page);
  expect(await cutOff(page, 412)).toEqual([]);
  const height = () => page.locator("#box .aui-card").evaluate((el) => el.getBoundingClientRect().height);
  expect(await height()).toBeLessThanOrEqual(450);
  await expect(page.getByRole("button", { name: /Show all/ })).toHaveCount(0);
  await expect(page.locator(".aui-file-upload__files .aui-pager [role=status]")).toHaveText("7–8 of 8");
  await page.locator(".aui-file-upload__files .aui-pager__turn").first().click();
  await expect(page.locator(".aui-drop__file")).toHaveCount(3);
  expect(await height()).toBeLessThanOrEqual(450);
  expect(await page.locator("#box .aui *").evaluateAll((all) => all.filter((el) => /auto|scroll/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 1).length)).toBe(0);
  await expect(submit(page)).toBeInViewport();
});

for (const dir of ["ltr", "rtl"] as const) {
  test(`every width, ${dir}: nothing is cut off or sticks out`, async ({ page }) => {
    await busy(page, { dir, size: "auto" });
    for (const width of [280, 320, 375, 412, 552, 720]) expect(await cutOff(page, width), `${width}px`).toEqual([]);
  });
}

test.describe("with a finger", () => {
  test.use(PHONE);
  test("everything to press is 44 px", async ({ page }) => {
    await busy(page);
    expect(await tooSmall(page)).toEqual([]);
  });
});

for (const mode of ["light", "dark"]) {
  test(`axe, ${mode}: empty, with files in every state, and the receipt`, async ({ page }) => {
    const theme = { motion: "none", mode };
    await start(page, {}, { theme });
    if (mode === "dark") await page.evaluate(() => { document.body.style.background = "#111"; });
    expect(await axe(page)).toEqual([]);
    await page.unrouteAll();
    await busy(page, { theme });
    expect(await axe(page)).toEqual([]);
    await page.evaluate(() => (window as any).handle.update({ answer: { files: [{ id: "1", name: "a.pdf" }] } }));
    await expect(page.locator(".aui-receipt")).toBeVisible();
    expect(await axe(page)).toEqual([]);
  });
}

test("in a chat, three images on their way: each shows itself, one line says how far they all are, under 450 px", async ({ page }) => {
  await openForm(page, { name: "FileUpload", data: "{ title: 'Photos of the site', accept: 'image/*' }", width: 412, props: "{ size: 'compact', theme: { motion: 'none' }, onUpload: (f, how) => new Promise(() => how.progress(0.5)) }" });
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await page.locator("input[type=file]").setInputFiles(["a", "b", "c"].map((n) => ({ name: `${n}.png`, mimeType: "image/png", buffer: png })));
  await expect(page.locator(".aui-drop__kind img")).toHaveCount(3);
  await expect.poll(() => page.locator(".aui-drop__kind img").evaluateAll((all) => all.every((i) => (i as HTMLImageElement).naturalWidth === 1))).toBe(true);
  await expect(page.getByRole("progressbar", { name: "All files" })).toHaveAttribute("aria-valuenow", "50");
  expect((await page.locator("#app").boundingBox())!.height).toBeLessThanOrEqual(450);
  expect(await issues(page)).toEqual([]);
  expect((await phone(page)).sideways).toBe(0);
});
