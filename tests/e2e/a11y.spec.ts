// Keyboard only (Tab, Enter, Space, arrows), focus always visible, axe: no serious or critical issue.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Safari moves focus to links with Option+Tab (plain Tab skips them unless the user turns on "Press Tab to highlight each item").
const tabKey = (browserName: string) => (browserName === "webkit" ? "Alt+Tab" : "Tab");

const seriousIssues = async (page: Page, include?: string) => {
  let axe = new AxeBuilder({ page });
  if (include) axe = axe.include(include);
  const r = await axe.analyze();
  return r.violations.filter((v) => v.impact === "serious" || v.impact === "critical").flatMap((v) => v.nodes.map((n) => `${v.id} (${v.impact}): ${n.target.join(" ")}`));
};

/** The focused element and whether its focus ring shows. */
const focused = (page: Page) => page.evaluate(() => {
  let el = document.activeElement as HTMLElement | null;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement as HTMLElement;
  if (!el || el === document.body) return null;
  const s = getComputedStyle(el);
  const ring = (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== "none";
  return { tag: el.tagName.toLowerCase(), cls: el.getAttribute("class") ?? "", text: (el.textContent ?? el.getAttribute("aria-label") ?? "").trim().slice(0, 30), ring, focusVisible: el.matches(":focus-visible") };
});

for (const mode of ["light", "dark"]) {
  for (const dir of ["ltr", "rtl"]) {
    test(`axe: KpiTiles (every state) and all primitives, ${mode} ${dir}`, async ({ page }) => {
      await page.goto(`/tests/fixtures/gallery/?mode=${mode}&dir=${dir}`);
      await page.waitForFunction(() => (window as any).ready);
      expect(await seriousIssues(page)).toEqual([]);
    });
  }
}

test("keyboard: every control in the gallery is reached by Tab and shows its focus ring", async ({ page, browserName }) => {
  await page.goto("/tests/fixtures/gallery/");
  await page.waitForFunction(() => (window as any).ready);
  const expected = await page.evaluate(() => [...document.querySelectorAll(".aui a[href], .aui button:not([disabled]), .aui select, .aui input, .aui textarea, .aui summary")].filter((el) => (el as HTMLElement).offsetParent !== null).length);
  const seen: NonNullable<Awaited<ReturnType<typeof focused>>>[] = [];
  for (let i = 0; i < expected + 2; i++) {
    await page.keyboard.press(tabKey(browserName));
    const f = await focused(page);
    if (f) seen.push(f);
  }
  expect(seen.length).toBeGreaterThanOrEqual(expected);
  expect(seen.filter((f) => !f.ring || !f.focusVisible)).toEqual([]);
});

test("keyboard: Space/Enter toggle the switch, the chip and the checkbox, typing picks in the select, Enter opens details", async ({ page }) => {
  await page.goto("/tests/fixtures/gallery/?only=primitives");
  await page.waitForFunction(() => (window as any).ready);
  const sw = page.getByRole("switch", { name: /weekly summary/ });
  await sw.focus();
  await page.keyboard.press("Space");
  await expect(sw).toHaveAttribute("aria-checked", "false");
  await page.keyboard.press("Enter");
  await expect(sw).toHaveAttribute("aria-checked", "true");
  const chip = page.getByRole("button", { name: "This month" });
  await chip.focus();
  await page.keyboard.press("Enter");
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  const select = page.getByLabel("Plan");
  await select.focus();
  // The select is the browser's own control: on macOS ArrowDown opens the list instead of moving, so type to pick.
  await page.keyboard.press("t");
  await expect(select).toHaveValue("team");
  const box = page.getByLabel("I agree to the terms");
  await box.focus();
  await page.keyboard.press("Space");
  await expect(box).not.toBeChecked();
  const summary = page.locator("#primitives details summary");
  await summary.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#primitives details")).toHaveAttribute("open", "");
});

test("keyboard: KpiTiles link and the error state's Try again work with Enter", async ({ page }) => {
  await page.goto("/tests/fixtures/static/");
  await page.evaluate(() => document.getElementById("tag")!.addEventListener("aui-link-click", () => ((window as any).viaKeyboard = true)));
  await page.locator("#tag a.aui-kpi__link").focus();
  await page.keyboard.press("Enter");
  expect(await page.evaluate(() => (window as any).viaKeyboard)).toBe(true);
  await page.goto("/tests/fixtures/gallery/?only=kpi");
  await page.waitForFunction(() => (window as any).ready);
  const retry = page.locator("#error .aui-error__retry");
  await retry.focus();
  expect((await focused(page))?.focusVisible).toBe(true);
  await page.keyboard.press("Enter");
  await expect(retry).toBeFocused(); // focus comes back after the retry settles
});
