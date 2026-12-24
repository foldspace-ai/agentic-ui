// Inside an open shadow root (how some hosts embed components): renders and takes the theme.
import { expect, test } from "@playwright/test";

test("renders inside a shadow root, themed by the scope around it", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/tests/fixtures/shadow-root/");
  await page.waitForFunction(() => (window as any).ready);
  // Playwright locators pierce open shadow roots.
  await expect(page.locator("#mounted .aui-kpi__tile")).toHaveCount(4);
  await expect(page.locator("#tag .aui-kpi__tile")).toHaveCount(4);
  const look = await page.locator("#mounted .aui-kpi__card").evaluate((card) => ({
    bg: getComputedStyle(card).backgroundColor,
    link: getComputedStyle(card.querySelector(".aui-kpi__link")!).color,
    radius: getComputedStyle(card).borderTopLeftRadius,
  }));
  expect(look.bg).not.toBe("rgb(255, 255, 255)"); // dark paper
  expect(look.bg).not.toBe("rgba(0, 0, 0, 0)"); // styled at all
  expect(look.link).not.toBe("rgb(24, 66, 239)"); // the scope's (derived) purple, not the default blue
  expect(look.radius).toBe("8px");
  expect(errors).toEqual([]);
});

// Confirm and OnboardingCanvas in the same shadow root: rendered and themed, controls found by role and name (they
// pierce the shadow root like a test of the host page would), and the Confirm click submits once, with its event
// crossing the shadow root.
test.describe("Confirm and OnboardingCanvas inside the shadow root", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/tests/fixtures/shadow-root/components.html");
    await page.waitForFunction(() => (window as any).ready);
  });

  test("render and take the scope's theme (dark paper, the scope's primary on the main button)", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    for (const id of ["#confirm-mounted", "#confirm-tag"]) await expect(page.locator(`${id} .aui-confirm__row`)).toHaveCount(3);
    for (const id of ["#guide-mounted", "#guide-tag"]) await expect(page.locator(`${id} .aui-onboarding__step`)).toHaveCount(5);
    const look = await page.locator("#confirm-mounted").evaluate((el) => ({
      card: getComputedStyle(el.querySelector(".aui-confirm__card")!).backgroundColor,
      button: getComputedStyle(el.querySelector(".aui-confirm__confirm")!).backgroundColor,
      page: getComputedStyle((el.getRootNode() as ShadowRoot).querySelector("#guide-mounted .aui-onboarding__page")!).backgroundColor,
      done: getComputedStyle((el.getRootNode() as ShadowRoot).querySelector('#guide-mounted .aui-progress__seg[data-state="done"]')!).backgroundColor,
    }));
    const [r, g, b] = look.button.match(/\d+/g)!.map(Number) as [number, number, number];
    expect(look.card).not.toBe("rgb(255, 255, 255)");
    expect(look.page).toBe(look.card); // the guide's page is the same dark paper
    // The scope's primary (#7c3aed, lightened for dark mode) on both components, not the default blue.
    expect(r > g && b > g && b > r, look.button).toBe(true);
    expect(look.done).toBe(look.button);
    expect(errors).toEqual([]);
  });

  test("controls found by role and name; the Confirm click submits once and its event crosses the shadow root", async ({ page }) => {
    const confirm = page.locator("#confirm-mounted");
    await expect(confirm.getByRole("heading", { name: "Add 5 seats" })).toBeVisible();
    await expect(confirm.getByRole("list", { name: "What changes", exact: true })).toBeVisible();
    await expect(confirm.getByRole("button", { name: "Cancel" })).toBeVisible();
    await confirm.getByRole("button", { name: "Add 5 seats" }).dblclick();
    await expect(confirm.getByRole("status")).toContainText("5 seats added");
    expect(await page.evaluate(() => (window as any).submits)).toEqual([{ confirmed: true }]);
    expect(await page.evaluate(() => (window as any).outside)).toEqual([{ type: "aui-submit", detail: { confirmed: true } }]);

    const guide = page.locator("#guide-mounted");
    await expect(guide.getByRole("heading", { level: 2, name: "Set up your workspace" })).toBeVisible();
    await expect(guide.getByRole("progressbar", { name: "Setup progress" })).toHaveAttribute("aria-valuenow", "2");
    await guide.getByRole("button", { name: "Open integrations" }).click(); // the current step's button
    expect(await page.evaluate(() => (window as any).steps)).toEqual(["calendar"]);
    await guide.getByRole("button", { name: /^Invite your team/ }).click(); // opens a done step to read it
    await expect(guide.getByRole("button", { name: /^Invite your team/ })).toHaveAttribute("aria-expanded", "true");
  });
});
