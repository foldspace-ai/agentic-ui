// A field of type file in FormApproval, Wizard and FormCanvas, in a browser: the keyboard, a finger, an upload that fails and is
// tried again, axe, and how high the form gets in the chat. (The card of its own: file-upload.spec.ts.)
import { expect, test, type Page } from "@playwright/test";
import { fileWindow } from "./file-window.ts";
import { cutOff, issues, open, phone } from "./forms-page.ts";

const FIELDS = `[{ id: "name", label: "Legal name", type: "text", required: true, value: "Acme Supplies" }, { id: "contract", label: "Signed contract", type: "file", required: true, accept: ".pdf", maxSize: 20000000, maxFiles: 3 }]`;
const FORMS = [
  { name: "FormApproval", data: `{ title: "New vendor", fields: ${FIELDS} }`, send: [".aui-form__submit"], height: 280 },
  { name: "Wizard", data: `{ title: "New vendor", steps: [{ id: "one", title: "Vendor", fields: ${FIELDS} }] }`, send: [".aui-wizard__next", ".aui-wizard__submit"], height: 330 },
  { name: "FormCanvas", data: `{ title: "New vendor", sections: [{ id: "one", title: "Vendor", fields: ${FIELDS} }], values: { name: "Acme Supplies" } }`, send: [".aui-form-canvas__submit"], height: 0 },
];
/** Each upload waits for the test: window.end(name) or window.end(name, "why it failed"). */
const PROPS = `size: window.formSize, onSubmit: (r) => { window.calls.push(r.values); }, onUpload: (file, { progress }) => new Promise((ok, fail) => {
  progress(0.4);
  (window.ends ??= {})[file.name] = (why) => (why ? fail(new Error(why)) : ok({ id: "id-" + file.name }));
})`;
const pdf = (name: string) => ({ name, mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") });
const end = (page: Page, name: string, why?: string) => page.evaluate(([name, why]) => (window as unknown as { ends: Record<string, (why?: string) => void> }).ends[name!]!(why), [name, why]);
const row = (page: Page, name: string) => page.locator(".aui-drop__file").filter({ has: page.getByText(name, { exact: true }) });

for (const { name, data, send, height } of FORMS) {
  const canvas = name === "FormCanvas";
  const start = (page: Page, more: { width?: number; finger?: boolean; mode?: "light" | "dark" } = {}) =>
    open(page, { name, data, props: `{ ${PROPS.replace("window.formSize", canvas ? '"full"' : '"compact"')} }`, width: 412, ...more });

  test(`${name}: a file is added from the keyboard, fails, is tried again and goes with the answer`, async ({ page }) => {
    await start(page);
    if (height) expect(await page.locator("#app").evaluate((el) => (el as HTMLElement).offsetHeight)).toBeLessThanOrEqual(height);
    await page.locator(".aui-drop__area").focus();
    const chooser = await fileWindow(page, () => page.keyboard.press("Enter"));
    await chooser.setFiles([pdf("msa.pdf"), pdf("nda.pdf")]);
    await expect(row(page, "msa.pdf").getByRole("progressbar")).toHaveAttribute("aria-valuenow", "40");
    await end(page, "msa.pdf");
    await end(page, "nda.pdf", "The connection was lost.");
    await expect(row(page, "nda.pdf")).toContainText("The connection was lost.");

    await page.locator(send[0]!).click();
    await expect(page.locator('[data-field="contract"]')).toContainText("Not every file is uploaded. Wait for it, try it again or remove it.");
    await expect(page.locator(".aui-drop__area")).toBeFocused();
    expect(await issues(page)).toEqual([]);

    await page.getByRole("button", { name: "Try nda.pdf again" }).click();
    await end(page, "nda.pdf");
    await expect(row(page, "nda.pdf")).toHaveAttribute("data-status", "done");
    await page.getByRole("button", { name: "Remove msa.pdf" }).press("Enter");
    await expect(page.locator(".aui-drop__area")).toBeFocused();
    for (const button of send) await page.locator(button).click();
    expect(await page.evaluate("window.calls")).toEqual([{ name: "Acme Supplies", contract: [{ id: "id-nda.pdf", name: "nda.pdf", size: 8 }] }]);
  });

  for (const mode of ["light", "dark"] as const) {
    test(`${name}, ${mode}: with a finger at 375px every target is 44px and nothing is cut off`, async ({ page }) => {
      await start(page, { width: 359, finger: true, mode });
      await page.locator("input[type=file]").setInputFiles([pdf("Master services agreement, signed by both sides, final version 3.pdf"), pdf("nda.pdf")]);
      await end(page, "nda.pdf", "The server didn't take it.");
      await expect(row(page, "nda.pdf")).toHaveAttribute("data-status", "failed");
      const { small, zooms } = await phone(page);
      expect({ small, zooms, cut: await cutOff(page), wide: await page.locator("#app").evaluate((el) => el.scrollWidth - el.clientWidth) }).toEqual({ small: [], zooms: [], cut: [], wide: 0 });
      expect(await issues(page)).toEqual([]);
    });
  }
}
