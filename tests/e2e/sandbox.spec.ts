// Rule: no component depends on form submission (the unit half: tests/unit/no-form-submission.test.ts). Each component
// runs in an iframe with sandbox="allow-scripts" (where agents often show one), and its main action must work.
import { expect, test, type Page } from "@playwright/test";

async function open(page: Page, c: string) {
  await page.goto(`/tests/fixtures/sandbox/?c=${c}`);
  await page.waitForFunction(() => (window as any).rendered);
  return page.frameLocator("#frame");
}
const events = (page: Page) => page.evaluate(() => (window as any).events as string[]);

test.describe("every component's main action works in a sandbox=\"allow-scripts\" frame (no allow-forms)", () => {
  test("KpiTiles: the footer link", async ({ page }) => {
    const f = await open(page, "kpi");
    await f.locator(".aui-kpi__link").click();
    await expect.poll(() => events(page)).toEqual(["linkClick"]);
  });

  test("Confirm: the confirm button", async ({ page }) => {
    const f = await open(page, "confirm");
    await f.locator(".aui-confirm__confirm").click();
    await expect.poll(() => events(page)).toEqual(["submit"]);
    await expect(f.locator(".aui-confirm__card")).toHaveAttribute("data-phase", "done");
  });

  test("Confirm: the cancel button", async ({ page }) => {
    const f = await open(page, "confirm");
    await f.locator(".aui-confirm__cancel").click();
    await expect.poll(() => events(page)).toEqual(["cancel"]);
  });

  test("Confirm destructive: type the word, then Enter", async ({ page }) => {
    const f = await open(page, "confirm-destructive");
    await f.locator(".aui-confirm__input").fill("delete");
    await f.locator(".aui-confirm__input").press("Enter");
    await expect.poll(() => events(page)).toEqual(["submit"]);
  });

  test("Confirm: an onSubmit that fails shows the error and keeps the card open; the retry succeeds and shows done", async ({ page }) => {
    const f = await open(page, "confirm-retry"); // its onSubmit rejects once, then resolves after a short wait
    const go = f.locator(".aui-confirm__confirm");
    await go.click();
    await expect(f.locator(".aui-confirm__error")).toContainText("Card declined");
    await expect.poll(() => events(page)).toEqual(["submit"]); // the frame's message comes a moment later
    await go.dblclick(); // busy while the app works: the second click does nothing
    await expect(f.locator(".aui-confirm__card")).toHaveAttribute("data-phase", "done");
    expect(await events(page)).toEqual(["submit", "submit", "submitted"]);
  });

  test("Confirm: a Promise from onCancel: busy until it resolves, then cancelled, once", async ({ page }) => {
    const f = await open(page, "confirm-retry");
    await f.locator(".aui-confirm__cancel").dblclick();
    await expect(f.locator(".aui-confirm__card")).toHaveAttribute("data-phase", "cancelled");
    expect(await events(page)).toEqual(["cancel", "cancelled"]);
  });

  test("OnboardingCanvas: an update of the data shows in place; the step the user opened stays open", async ({ page }) => {
    const f = await open(page, "onboarding");
    const notify = f.locator('.aui-onboarding__step[data-step="notify"]');
    await notify.locator(".aui-onboarding__toggle").click();
    await expect(notify).toHaveAttribute("data-open", "");
    await page.evaluate(() => (document.getElementById("frame") as HTMLIFrameElement).contentWindow!.postMessage({ t: "rename", id: "project", title: "Create a project" }, "*"));
    await expect(f.locator('.aui-onboarding__step[data-step="project"] .aui-onboarding__stepTitle')).toHaveText("Create a project");
    await expect(notify).toHaveAttribute("data-open", "");
  });

  test("375px: OnboardingCanvas says that it needs a computer, OnboardingCanvas.Card is the same box as on a desktop", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    for (const [c, line] of [["onboarding", "Open on a computer"], ["onboarding-card", "2 of 5 done"]] as const) {
      const f = await open(page, c);
      await expect(f.locator(".aui-canvas-card__line"), c).toHaveText(line);
      await expect(f.locator(".aui-onboarding__step"), c).toHaveCount(0);
    }
  });

  test("OnboardingCanvas: \"I've done this\"", async ({ page }) => {
    const f = await open(page, "onboarding");
    await f.locator('.aui-onboarding__step[data-step="project"] .aui-onboarding__markDone').click();
    await expect.poll(() => events(page)).toEqual(["dataChange"]);
  });

  test("OnboardingCanvas.Card: Open", async ({ page }) => {
    const f = await open(page, "onboarding-card");
    await f.getByRole("button", { name: "Open Set up your workspace" }).click();
    await expect.poll(() => events(page)).toEqual(["open"]);
  });
});
