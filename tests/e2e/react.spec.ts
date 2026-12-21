// React 18 and React 19 apps (StrictMode on) using the built @foldspace_npm/agentic-ui/react.
import { expect, test } from "@playwright/test";

for (const v of ["18", "19"]) {
  test(`React ${v}: same render, callback once, no console warnings, nothing left after unmount`, async ({ page }) => {
    const consoleIssues: string[] = [];
    page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") consoleIssues.push(m.text()); });
    await page.goto(`/tests/fixtures/react${v}/`);
    await expect(page.locator(".aui-kpi__tile")).toHaveCount(4);
    expect(await page.evaluate(() => (window as any).reactVersion)).toMatch(new RegExp(`^${v}\\.`));
    await expect(page.locator(".aui-kpi")).toHaveCount(1);
    await expect.poll(() => page.evaluate(() => (window as any).readies())).toBe(1);
    await page.locator("a.aui-kpi__link").click();
    expect(await page.evaluate(() => (window as any).clicks)).toEqual([{ href: "/reports/pipeline" }]);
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
    await page.goto(`/tests/fixtures/react${v}/`);
    await expect(page.locator(".aui-kpi__tile")).toHaveCount(4);
    html.push(await page.locator("#app").innerHTML());
  }
  const norm = (s: string) => s.replace(/aui-spark-[a-z0-9]+/g, "aui-spark-N");
  expect(norm(html[0]!)).toBe(norm(html[1]!));
});
