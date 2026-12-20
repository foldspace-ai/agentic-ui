// Two versions on one page (this build's classic script, then another version's classic script and ES module).
// No crash. Each copy's components render and work. The second version gets one clear warning per copy that tried to
// register the tags; window.AgenticUI stays the first copy's. Nothing is shared by mistake: every id in the page is
// unique (labels and aria references point inside their own component) and each flow has its own flowId.
import { expect, test } from "@playwright/test";

test("two versions of the library on one page: both work, one warning per extra copy, no shared state", async ({ page }) => {
  await page.goto("/tests/fixtures/two-versions/");
  await page.waitForFunction(() => (window as any).ready);

  const state = await page.evaluate(() => ({
    errors: (window as any).errors as string[],
    warnings: (window as any).warnings as string[],
    sameApi: (window as any).AgenticUI === (window as any).firstApi,
  }));
  expect(state.errors).toEqual([]);
  expect(state.sameApi, "window.AgenticUI is still the first copy's").toBe(true);
  expect(state.warnings, "one warning from each later copy").toHaveLength(2);
  for (const w of state.warnings) expect(w).toMatch(/already defined.*loaded twice/);

  for (const p of ["v1", "v2"]) {
    await expect(page.locator(`#${p}-confirm .aui-confirm__row`)).toHaveCount(3);
    await expect(page.locator(`#${p}-onb .aui-onboarding__step`)).toHaveCount(5);
  }
  await expect(page.locator("#tag-kpi .aui-kpi__tile")).toHaveCount(4);
  await expect(page.locator("#tag-confirm .aui-confirm__row")).toHaveCount(3);

  // Every id is unique, and every label / aria reference resolves inside its own component.
  const ids = await page.evaluate(() => {
    const all = [...document.querySelectorAll("[id]")].map((el) => el.id);
    const dupes = all.filter((id, i) => all.indexOf(id) !== i);
    const broken: string[] = [];
    for (const el of document.querySelectorAll("[for], [aria-labelledby], [aria-describedby], [aria-controls]")) {
      const root = el.closest(".aui");
      for (const attr of ["for", "aria-labelledby", "aria-describedby", "aria-controls"]) {
        for (const ref of (el.getAttribute(attr) ?? "").split(/\s+/).filter(Boolean)) {
          const target = document.getElementById(ref);
          if (!target || target.closest(".aui") !== root) broken.push(`${attr}=${ref}`);
        }
      }
    }
    return { count: all.length, dupes, broken };
  });
  expect(ids.count).toBeGreaterThan(10);
  expect(ids.dupes, "ids used twice").toEqual([]);
  expect(ids.broken, "references that leave their component").toEqual([]);

  // Both copies work: confirm in each, type-to-confirm in each, a step in each.
  for (const p of ["v1", "v2"]) {
    await page.locator(`#${p}-confirm .aui-confirm__confirm`).click();
    await expect(page.locator(`#${p}-confirm .aui-confirm__doneTitle`)).toBeVisible();
    await page.locator(`#${p}-danger .aui-confirm__input`).fill("delete");
    await page.locator(`#${p}-danger .aui-confirm__confirm`).click();
    await expect(page.locator(`#${p}-danger .aui-confirm__doneTitle`)).toBeVisible();
    await page.locator(`#${p}-onb .aui-onboarding__markDone`).click();
    await expect(page.locator(`#${p}-onb .aui-onboarding__step[data-state="done"]`)).toHaveCount(3);
  }
  await page.locator("#tag-confirm .aui-confirm__confirm").click();
  await expect(page.locator("#tag-confirm .aui-confirm__doneTitle")).toBeVisible();

  // Each component's flow is its own.
  const tracks = await page.evaluate(() => (window as any).tracks as { component: string; flowId: string; event: string }[]);
  const shown = tracks.filter((t) => t.event === "shown");
  expect(shown.length).toBeGreaterThanOrEqual(8);
  expect(new Set(shown.map((t) => t.flowId)).size, "a flowId per component").toBe(shown.length);
  expect(tracks.filter((t) => t.event === "confirmed")).toHaveLength(5);
  expect(await page.evaluate(() => (window as any).errors)).toEqual([]);
});
