// OnboardingCanvas (and Confirm): React 18 and React 19 apps (StrictMode on) using the built @foldspace_npm/agentic-ui/react.
import { expect, test } from "@playwright/test";

for (const v of ["18", "19"]) {
  test(`React ${v}: same render, onStepClick once, onSubmit once, no console warnings, nothing left after unmount`, async ({ page }) => {
    const consoleIssues: string[] = [];
    page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") consoleIssues.push(m.text()); });
    await page.goto(`/tests/fixtures/react${v}/components.html`);
    expect(await page.evaluate(() => (window as any).reactVersion)).toMatch(new RegExp(`^${v}\\.`));
    await expect(page.locator(".aui-onboarding")).toHaveCount(1);
    await expect(page.locator(".aui-onboarding__step")).toHaveCount(5);
    await expect(page.locator(".aui-confirm")).toHaveCount(1);
    await page.locator(".aui-onboarding__cta").click();
    expect(await page.evaluate(() => (window as any).steps.map((s: any) => s.step.id))).toEqual(["project"]);
    await page.locator(".aui-onboarding__markDone").click();
    await expect(page.locator('[data-step="project"]')).toHaveAttribute("data-state", "done");
    expect(await page.evaluate(() => (window as any).changes)).toEqual(["step-done"]);
    await page.locator(".aui-confirm__confirm").dblclick();
    await expect(page.locator(".aui-confirm__doneTitle")).toHaveText("5 seats added");
    expect(await page.evaluate(() => (window as any).submits)).toEqual([{ confirmed: true }]);
    await page.evaluate(() => (window as any).hide());
    await expect(page.locator("#app *")).toHaveCount(0);
    await page.evaluate(() => (window as any).unmount());
    expect(await page.evaluate(() => (window as any).logs)).toEqual([]);
    expect(consoleIssues).toEqual([]);
  });
}

test("React 18 and 19 render the same markup", async ({ page }) => {
  const html: string[] = [];
  for (const v of ["18", "19"]) {
    await page.goto(`/tests/fixtures/react${v}/components.html`);
    await expect(page.locator(".aui-onboarding__step")).toHaveCount(5);
    html.push(await page.locator("#app").innerHTML());
  }
  expect(html[0]).toBe(html[1]);
});
