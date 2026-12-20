// Confirm and OnboardingCanvas: keyboard only (Tab, Enter, Space, Esc where it applies), focus always
// visible, axe: no serious or critical issue, light and dark, LTR and RTL.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Safari moves focus to links with Option+Tab (plain Tab skips them unless the user turns on "Press Tab to highlight each item").
const tabKey = (browserName: string) => (browserName === "webkit" ? "Alt+Tab" : "Tab");

const seriousIssues = async (page: Page, only = "body") => {
  const r = await new AxeBuilder({ page }).include(only).analyze();
  return r.violations.filter((v) => v.impact === "serious" || v.impact === "critical").flatMap((v) => v.nodes.map((n) => `${v.id} (${v.impact}): ${n.target.join(" ")}`));
};

const focused = (page: Page) => page.evaluate(() => {
  const el = document.activeElement as HTMLElement | null;
  if (!el || el === document.body) return null;
  const s = getComputedStyle(el);
  const ring = (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== "none";
  return { cls: el.getAttribute("class") ?? "", text: (el.textContent ?? "").trim().slice(0, 30), ring, focusVisible: el.matches(":focus-visible") };
});

for (const only of ["confirm", "onboarding"]) {
  for (const mode of ["light", "dark"]) {
    for (const dir of ["ltr", "rtl"]) {
      test(`axe: ${only} (every state), ${mode} ${dir}`, async ({ page }) => {
        await page.goto(`/tests/fixtures/gallery/?only=${only}&mode=${mode}&dir=${dir}`);
        await page.waitForFunction(() => (window as any).ready);
        expect(await seriousIssues(page)).toEqual([]);
      });
    }
  }

  test(`keyboard: every ${only} control is reached by Tab and shows its focus ring`, async ({ page, browserName }) => {
    await page.goto(`/tests/fixtures/gallery/?only=${only}`);
    await page.waitForFunction(() => (window as any).ready);
    const expected = await page.evaluate(() => [...document.querySelectorAll(".aui a[href], .aui button:not([disabled]), .aui input:not([disabled]), .aui summary")].filter((el) => (el as HTMLElement).offsetParent !== null).length);
    const seen: NonNullable<Awaited<ReturnType<typeof focused>>>[] = [];
    for (let i = 0; i < expected + 2; i++) {
      await page.keyboard.press(tabKey(browserName));
      const f = await focused(page);
      if (f) seen.push(f);
    }
    expect(seen.length).toBeGreaterThanOrEqual(expected);
    expect(seen.filter((f) => !f.ring || !f.focusVisible)).toEqual([]);
  });
}

test("keyboard: Confirm. Type the word, Enter submits once; Cancel with Enter; the error's Try again", async ({ page }) => {
  await page.goto("/tests/fixtures/gallery/?only=confirm");
  await page.waitForFunction(() => (window as any).ready);
  await page.evaluate(() => {
    (window as any).submits = 0;
    document.getElementById("confirm-destructive")!.addEventListener("aui-submit", () => (window as any).submits++);
  });
  const input = page.locator("#confirm-destructive .aui-confirm__input");
  await input.focus();
  await page.keyboard.type("delete");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(page.locator("#confirm-destructive .aui-confirm__confirm")).toBeDisabled(); // busy: onSubmit never settles here
  expect(await page.evaluate(() => (window as any).submits)).toBe(1);
  const cancel = page.locator("#confirm-ready .aui-confirm__cancel");
  await cancel.focus();
  expect((await focused(page))?.focusVisible).toBe(true);
  await page.keyboard.press("Enter");
  await expect(page.locator("#confirm-ready .aui-confirm__cancelled")).toHaveText("Cancelled. Your plan stays at 20 seats.");
  const retry = page.locator("#confirm-error .aui-error__retry");
  await retry.focus();
  await page.keyboard.press("Enter");
  await expect(retry).toBeFocused();
});

test("keyboard: OnboardingCanvas. Enter opens a step, Space on \"I've done this\" moves focus to the next step's button", async ({ page }) => {
  await page.goto("/tests/fixtures/gallery/?only=onboarding");
  await page.waitForFunction(() => (window as any).ready);
  const guide = page.locator("#onboarding-ready");
  await guide.locator('[data-step="profile"] .aui-onboarding__toggle').focus();
  await page.keyboard.press("Enter");
  await expect(guide.locator('[data-step="profile"]')).toHaveAttribute("data-open", "");
  await expect(guide.locator('[data-step="profile"] .aui-onboarding__toggle')).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Enter"); // back to the current step
  await expect(guide.locator('[data-step="calendar"]')).toHaveAttribute("data-open", "");
  await guide.locator('[data-step="calendar"] .aui-onboarding__cta').focus();
  await page.keyboard.press("Enter");
  // "I've done this" with Space: the step is done, the next step is current and its button has the focus.
  const tick = page.locator("#onboarding-project");
  await tick.locator(".aui-onboarding__markDone").focus();
  await page.keyboard.press("Space");
  await expect(tick.locator('[data-step="project"]')).toHaveAttribute("data-state", "done");
  await expect(tick.locator('[data-step="notify"] .aui-onboarding__cta')).toBeFocused();
  expect((await focused(page))?.focusVisible).toBe(true);
  expect(page.url()).toContain("/tests/fixtures/gallery/"); // onStepClick returned false: nothing opened
});

// A Confirm that is answered: its buttons go, so the line that takes their place gets the focus they had.
const LINE = ".aui-confirm__done, .aui-confirm__cancelled";
async function confirmCard(page: Page, props: string) {
  await page.goto("/tests/fixtures/modes/");
  await page.waitForFunction(() => (window as any).ready);
  await page.evaluate((code) => {
    document.body.insertAdjacentHTML("afterbegin", '<div style="height:1500px"></div><div id="c"></div><input id="other" aria-label="Other"><div style="height:1500px"></div>');
    const data = { title: "Add 5 seats", changes: [{ field: "Seats", from: 20, to: 25 }], done: { title: "5 seats added" } };
    (window as any).card = (window as any).AgenticUI.Confirm.mount(document.getElementById("c"), { data, theme: { motion: "none" }, ...new Function(`return (${code})`)() });
  }, props);
  return page.locator("#c .aui-confirm__confirm");
}

for (const [how, props] of [["at once", "{}"], ["after a Promise", "{ onSubmit: () => new Promise((r) => setTimeout(r, 300)) }"]] as const) {
  test(`Enter on Confirm (${how}): the line that says so has the focus, with its ring, and the page doesn't scroll`, async ({ page }) => {
    const button = await confirmCard(page, props);
    await button.focus();
    await page.keyboard.press("Shift+Tab"); await page.keyboard.press("Tab"); // the keyboard, so the ring shows
    if (!(await button.evaluate((el) => el === document.activeElement))) await button.focus(); // Safari's Tab skips buttons
    const y = await page.evaluate(() => scrollY);
    await page.keyboard.press("Enter");
    await expect(page.locator("#c").locator(LINE)).toBeFocused();
    expect((await focused(page))).toMatchObject({ ring: true, focusVisible: true });
    expect((await focused(page))?.text).toContain("5 seats added");
    expect(await page.evaluate(() => scrollY)).toBe(y);
    expect(await seriousIssues(page, "#c")).toEqual([]);
  });
}

test("an answer from the app: the focus moves with the card's, and stays where it is elsewhere", async ({ page }) => {
  const button = await confirmCard(page, "{}");
  await button.focus();
  await page.evaluate(() => (window as any).card.update({ answer: { confirmed: true } }));
  await expect(page.locator("#c").locator(LINE)).toBeFocused();
  const again = await confirmCard(page, "{ onSubmit: () => new Promise((r) => setTimeout(r, 300)) }");
  await again.focus();
  await page.keyboard.press("Enter");
  await page.locator("#other").focus(); // the user went on while it ran
  await expect(page.locator("#c").locator(LINE)).toBeVisible();
  await expect(page.locator("#other")).toBeFocused();
});

test("in a frame the user has left for the page around it, an answer doesn't take the focus back", async ({ page }) => {
  await page.goto("/tests/fixtures/modes/");
  // Until it has loaded: Playwright can lose a frame it was given while the frame was still on its empty first page.
  await page.evaluate(() => new Promise((loaded) => {
    document.body.innerHTML = '<textarea id="chat"></textarea><iframe id="f" src="/tests/fixtures/modes/" style="width:700px;height:500px"></iframe>';
    document.getElementById("f")!.addEventListener("load", loaded, { once: true });
  }).then(() => {}));
  const frame = page.frames()[1]!;
  await frame.waitForFunction(() => (window as any).ready);
  await frame.evaluate(() => {
    document.body.insertAdjacentHTML("afterbegin", '<div id="c"></div>');
    (window as any).card = (window as any).AgenticUI.Confirm.mount(document.getElementById("c"), { data: { title: "T", changes: [] }, theme: { motion: "none" } });
  });
  await frame.locator("#c .aui-confirm__confirm").focus();
  await page.locator("#chat").focus();
  await frame.evaluate(() => (window as any).card.update({ answer: { confirmed: true } }));
  await expect(frame.locator("#c").locator(LINE)).toBeVisible();
  await expect(page.locator("#chat")).toBeFocused();
  await page.keyboard.type("hi");
  await expect(page.locator("#chat")).toHaveValue("hi");
});

for (const [callback, button] of [["onSubmit", "confirm"], ["onCancel", "cancel"]] as const) {
  test(`${callback} is rejected: the error has the focus, with the ${button} button a Tab away`, async ({ page, browserName }) => {
    await confirmCard(page, `{ ${callback}: () => new Promise((_, no) => setTimeout(() => no(new Error("No seats left")), 300)) }`);
    const pressed = page.locator(`#c .aui-confirm__${button}`);
    for (let i = 0; i < 2; i++) { // pressed again, it fails again
      await pressed.focus();
      await expect(pressed).toBeInViewport(); // WebKit on Linux scrolls to it a moment later: that scroll isn't the card's
      const y = await page.evaluate(() => scrollY);
      await page.keyboard.press("Enter");
      await expect(pressed).toBeDisabled();
      await expect(page.locator("#c").getByRole("alert")).toHaveText("No seats left");
      await expect(page.locator("#c .aui-confirm__error")).toBeFocused();
      expect(await page.evaluate(() => scrollY)).toBe(y);
    }
    for (let i = 0; i < (button === "confirm" ? 2 : 1); i++) await page.keyboard.press(tabKey(browserName));
    await expect(pressed).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(pressed).toBeDisabled();
    await page.locator("#other").focus(); // the user went on while it ran
    await expect(page.locator("#c").getByRole("alert")).toHaveText("No seats left");
    await expect(page.locator("#other")).toBeFocused();
  });
}
