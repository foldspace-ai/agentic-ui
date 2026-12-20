// Where the keyboard is after something on a file's row, or the drop area, is gone: never on the page's body. The same for
// FileUpload, a form's file field and FileDrop alone.
import { expect, test, type Page } from "@playwright/test";
import { fileWindow } from "./file-window.ts";
import { open, tabKey } from "./forms-page.ts";
import { openPart } from "./parts-page.ts";

/** Each upload waits for the test: window.end(name) or window.end(name, "why it failed"). */
const PROPS = (size: string) => `{ size: "${size}", onSubmit() {}, onUpload: (file) => new Promise((ok, fail) => {
  (window.ends ??= {})[file.name] = (why) => (why ? fail(new Error(why)) : ok({ id: "id-" + file.name }));
}) }`;
const end = (page: Page, name: string, why?: string) => page.evaluate(([name, why]) => (window as unknown as { ends: Record<string, (why?: string) => void> }).ends[name!]!(why), [name, why]);
const field = (max: number) => `[{ id: "papers", label: "Papers", type: "file", required: true, maxFiles: ${max} }]`;

/** FileDrop as an app uses it alone: it draws a new one in the place of the old one. */
const ALONE = (max: number) => `let files = [], el;
  const draw = () => P.FileDrop({ label: "Papers", files, full: files.length >= ${max},
    onFiles: (added) => { for (const f of added) { files.push({ id: f.name, name: f.name, size: f.size, status: "uploading" }); } again(); },
    onRemove: (id) => { files = files.filter((f) => f.id !== id); again(); },
    onRetry: (id) => { files = files.map((f) => (f.id === id ? { ...f, status: "uploading" } : f)); again(); } });
  const again = () => { const next = draw(); el.replaceWith(next); el = next; };
  window.ends = new Proxy({}, { get: (_, name) => (why) => { files = files.map((f) => (f.name === name ? { ...f, status: why ? "failed" : "done", note: why } : f)); again(); } });
  return (el = draw());`;

const PLACES: { name: string; start(page: Page, max: number): Promise<unknown> }[] = [
  { name: "FileUpload", start: (page, max) => open(page, { name: "FileUpload", data: `{ title: "Papers", maxFiles: ${max} }`, props: PROPS("compact"), width: 412 }) },
  { name: "FormApproval", start: (page, max) => open(page, { name: "FormApproval", data: `{ title: "Vendor", fields: ${field(max)} }`, props: PROPS("compact"), width: 412 }) },
  { name: "Wizard", start: (page, max) => open(page, { name: "Wizard", data: `{ title: "Vendor", steps: [{ id: "one", title: "Vendor", fields: ${field(max)} }] }`, props: PROPS("compact"), width: 412 }) },
  { name: "FormCanvas", start: (page, max) => open(page, { name: "FormCanvas", data: `{ title: "Vendor", sections: [{ id: "one", title: "Vendor", fields: ${field(max)} }] }`, props: PROPS("full"), width: 700 }) },
  { name: "FileDrop alone", start: (page, max) => openPart(page, ALONE(max)) },
];

const pdf = (name: string) => ({ name, mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") });
/** Adds files from the keyboard: Enter on the drop area, then the browser's own window. */
async function add(page: Page, ...names: string[]) {
  await page.locator(".aui-drop__area").focus();
  const chooser = await fileWindow(page, () => page.keyboard.press("Enter"));
  await chooser.setFiles(names.map(pdf));
  await expect(page.locator(".aui-drop__file")).not.toHaveCount(0);
}
/** What has the focus: "row a.pdf", "area", a button by its name, or "body". */
const at = (page: Page) => page.evaluate(() => {
  const el = document.activeElement as HTMLElement;
  if (el.matches(".aui-drop__file")) return `row ${el.querySelector(".aui-drop__name")!.textContent}`;
  return el.matches(".aui-drop__area") ? "area" : el === document.body ? "body" : el.getAttribute("aria-label") ?? el.textContent;
});
const visible = (page: Page) => page.evaluate(() => document.activeElement!.matches(":focus-visible") && getComputedStyle(document.activeElement!).outlineStyle !== "none");

for (const { name, start } of PLACES) {
  for (const max of [1, 3]) {
    test(`${name}: files that reach the maximum (${max}) take the drop area away; the focus goes to the first new one, and stays there`, async ({ page, browserName }) => {
      const names = ["a.pdf", "b.pdf", "c.pdf"].slice(0, max);
      await start(page, max);
      await add(page, ...names);
      await expect(page.locator(".aui-drop__area")).toHaveCount(0);
      expect(await at(page)).toBe("row a.pdf");
      expect(await visible(page)).toBe(true);
      await page.keyboard.press(tabKey(browserName));
      expect(await at(page)).toBe("Cancel a.pdf");
    });
  }

  test(`${name}: the third file fills it up; the focus goes to that one, not to the first`, async ({ page }) => {
    await start(page, 3);
    await add(page, "a.pdf", "b.pdf");
    expect(await at(page)).toBe("area");
    await add(page, "c.pdf");
    expect(await at(page)).toBe("row c.pdf");
  });

  test(`${name}: Enter on "Try again" leaves the focus on that file, also when it is ready`, async ({ page }) => {
    await start(page, 3);
    await add(page, "x.pdf", "y.pdf");
    await end(page, "x.pdf", "The connection was lost.");
    await page.getByRole("button", { name: "Try x.pdf again" }).focus();
    await page.keyboard.press("Enter");
    expect(await at(page)).toBe("row x.pdf");
    expect(await visible(page)).toBe(true);
    if (name === "FileDrop alone") return; // a new one, drawn later by the app, is the app's
    await end(page, "x.pdf");
    await expect(page.locator(".aui-drop__file").first()).toHaveAttribute("data-status", "done");
    expect(await at(page)).toBe("row x.pdf");
  });

  test(`${name}: the last file removed, the focus goes to the drop area`, async ({ page }) => {
    await start(page, 1);
    await add(page, "a.pdf");
    await end(page, "a.pdf");
    await page.getByRole("button", { name: "Remove a.pdf" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".aui-drop__file")).toHaveCount(0);
    expect(await at(page)).toBe("area");
  });
}

test("FileUpload: \"Stop all\" goes away by itself when one file is left; the focus goes to that file", async ({ page }) => {
  await PLACES[0]!.start(page, 2);
  await add(page, "a.pdf", "b.pdf");
  await page.getByRole("button", { name: "Stop all" }).focus();
  await end(page, "a.pdf");
  await expect(page.getByRole("button", { name: "Stop all" })).toHaveCount(0);
  expect(await at(page)).toBe("row b.pdf");
});

test("FileUpload: in the chat, a new file that is behind \"Show all\" gives the focus to the last one in view", async ({ page }) => {
  await PLACES[0]!.start(page, 6);
  await add(page, "a.pdf", "b.pdf", "c.pdf", "d.pdf", "e.pdf");
  await add(page, "f.pdf");
  await expect(page.locator(".aui-drop__area")).toHaveCount(0);
  expect(await at(page)).toBe("row d.pdf");
});

test("a mouse: adding and trying again never takes the focus from where the user is", async ({ page }) => {
  await PLACES[0]!.start(page, 1);
  await page.evaluate(() => document.body.prepend(Object.assign(document.createElement("input"), { id: "chat" })));
  await page.locator("#chat").focus();
  await page.locator("input[type=file]").setInputFiles([pdf("a.pdf")]);
  await expect(page.locator(".aui-drop__area")).toHaveCount(0);
  await expect(page.locator("#chat")).toBeFocused();
});
