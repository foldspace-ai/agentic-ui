// OnboardingCanvas (and Confirm): a plain HTML page with the script tag and the tags, then the same through an import map.
import { expect, test } from "@playwright/test";

for (const [name, url] of <[string, string][]>[["script tag (agentic-ui.js)", "/tests/fixtures/static/components.html"], ["import map (agentic-ui.mjs)", "/tests/fixtures/cdn-esm/components.html"]]) {
  test(`${name}: <aui-onboarding-canvas> renders; aui-step-click carries the same detail the callback gets`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(url);
    const tag = page.locator("#tag");
    await expect(tag.locator(".aui-onboarding__title")).toHaveText("Set up your workspace");
    await expect(tag.locator(".aui-onboarding__step")).toHaveCount(5);
    await expect(page.locator("#js .aui-onboarding__step")).toHaveCount(5);
    await tag.locator(".aui-onboarding__cta").click();
    await page.locator("#js .aui-onboarding__cta").click();
    const { events, callbacks, data } = await page.evaluate(() => ({ events: (window as any).events, callbacks: (window as any).callbacks, data: (window as any).ONB_DATA }));
    expect(events).toEqual([{ step: data.steps[2] }]);
    expect(callbacks).toEqual(events);
    expect(page.url()).toContain(url); // both prevented: nothing opened
    expect(errors).toEqual([]);
  });

  test(`${name}: <aui-confirm> renders; aui-submit carries what onSubmit gets, once`, async ({ page }) => {
    await page.goto(url);
    await expect(page.locator("#ctag .aui-confirm__row")).toHaveCount(3);
    await page.locator("#ctag .aui-confirm__confirm").dblclick();
    await page.locator("#cjs .aui-confirm__confirm").dblclick();
    await expect(page.locator("#ctag .aui-confirm__doneTitle")).toHaveText("5 seats added");
    await expect(page.locator("#cjs .aui-confirm__doneTitle")).toHaveText("5 seats added");
    const { submitEvents, submits } = await page.evaluate(() => ({ submitEvents: (window as any).submitEvents, submits: (window as any).submits }));
    expect(submitEvents).toEqual([{ confirmed: true }]);
    expect(submits).toEqual(submitEvents);
  });
}

test("import map: validate() knows both components", async ({ page }) => {
  await page.goto("/tests/fixtures/cdn-esm/components.html");
  await page.waitForFunction(() => (window as any).ready);
  expect(await page.evaluate(() => (window as any).issues)).toEqual([]);
});
