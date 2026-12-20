import type { FileChooser, Page } from "@playwright/test";

const listens = new WeakSet<Page>();
/**
 * What `open` does (Enter on a button) opens the browser's file window: returns it. Playwright starts to catch that window
 * when a listener is added, without waiting for it, so a fast key press could come first and open one nobody hears of.
 * So one listener stays on the page, and a round trip makes sure the browser has it.
 */
export async function fileWindow(page: Page, open: () => Promise<unknown>): Promise<FileChooser> {
  if (!listens.has(page)) {
    listens.add(page);
    page.on("filechooser", () => {});
    await page.evaluate(() => 0);
  }
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), open()]);
  return chooser;
}
