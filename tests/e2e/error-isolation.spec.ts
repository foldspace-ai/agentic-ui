// The app's callbacks throw, or the data makes deep code throw (getters and Proxy traps). The page never breaks:
// at most one error reaches window per thrown callback, and it is the app's own error (nothing of ours follows it),
// the page's other scripts keep running, the component keeps working, and bad data shows the error state.
import { expect, test, type Page } from "@playwright/test";

const BOOM = "app boom";

interface Scenario {
  name: string;
  /** Runs in the page: mounts into #s (a fresh slot). Throwing callbacks throw new Error("app boom"). */
  mount: () => void;
  /** What the user does. */
  act?: (page: Page) => Promise<void>;
  /** Checks the component after the act. */
  check: (page: Page) => Promise<void>;
}

const scenarios: Scenario[] = [
  {
    name: "Confirm: onSubmit throws",
    mount: () => { (window as any).AgenticUI.Confirm.mount(document.getElementById("s"), { data: (window as any).CONFIRM_DATA, onSubmit() { throw new Error("app boom"); } }); },
    act: (page) => page.locator("#s .aui-confirm__confirm").click(),
    check: async (page) => {
      await expect(page.locator("#s .aui-confirm__error")).toContainText(BOOM);
      await expect(page.locator("#s .aui-confirm__confirm")).toBeEnabled(); // the user can try again
    },
  },
  {
    name: "Confirm: onSubmit rejects",
    mount: () => { (window as any).AgenticUI.Confirm.mount(document.getElementById("s"), { data: (window as any).CONFIRM_DATA, onSubmit: () => Promise.reject(new Error("app boom")) }); },
    act: (page) => page.locator("#s .aui-confirm__confirm").click(),
    check: async (page) => {
      await expect(page.locator("#s .aui-confirm__error")).toContainText(BOOM);
      await expect(page.locator("#s .aui-confirm__confirm")).toBeEnabled();
    },
  },
  {
    name: "Confirm: onCancel throws",
    mount: () => { (window as any).AgenticUI.Confirm.mount(document.getElementById("s"), { data: (window as any).CONFIRM_DATA, onCancel() { throw new Error("app boom"); } }); },
    act: (page) => page.locator("#s .aui-confirm__cancel").click(),
    check: async (page) => {
      await expect(page.locator("#s .aui-confirm__error")).toContainText(BOOM);
      await expect(page.locator("#s .aui-confirm__cancel")).toBeEnabled();
    },
  },
  {
    name: "<aui-confirm>: an aui-submit listener throws",
    mount: () => {
      const el = document.createElement("aui-confirm") as any;
      el.data = (window as any).CONFIRM_DATA;
      el.addEventListener("aui-submit", () => { throw new Error("app boom"); });
      document.getElementById("s")!.append(el);
    },
    act: (page) => page.locator("#s .aui-confirm__confirm").click(),
    check: async (page) => { await expect(page.locator("#s .aui-confirm__doneTitle")).toBeVisible(); },
  },
  {
    name: "KpiTiles: onReady throws",
    mount: () => { (window as any).AgenticUI.KpiTiles.mount(document.getElementById("s"), { data: (window as any).KPI_DATA, onReady() { throw new Error("app boom"); } }); },
    check: async (page) => { await expect(page.locator("#s .aui-kpi__tile")).toHaveCount(4); },
  },
  {
    name: "KpiTiles: onLinkClick throws",
    mount: () => {
      (window as any).AgenticUI.KpiTiles.mount(document.getElementById("s"), {
        data: { ...(window as any).KPI_DATA, link: { label: "Open report", href: "#report" } }, onLinkClick() { throw new Error("app boom"); },
      });
    },
    act: (page) => page.locator("#s .aui-kpi__link").click(),
    check: async (page) => { await expect(page.locator("#s .aui-kpi__tile")).toHaveCount(4); },
  },
  {
    name: "OnboardingCanvas: onStepClick throws",
    mount: () => { (window as any).AgenticUI.OnboardingCanvas.mount(document.getElementById("s"), { defaultData: (window as any).ONB_DATA, size: "full", onStepClick() { throw new Error("app boom"); } }); },
    act: (page) => page.locator("#s .aui-onboarding__cta").first().click(),
    check: async (page) => { await expect(page.locator("#s .aui-onboarding__step")).toHaveCount(5); },
  },
  {
    name: "OnboardingCanvas: onDataChange throws (uncontrolled: the tick stays)",
    mount: () => { (window as any).AgenticUI.OnboardingCanvas.mount(document.getElementById("s"), { defaultData: { ...(window as any).ONB_DATA, current: "project" }, size: "full", onDataChange() { throw new Error("app boom"); } }); },
    act: (page) => page.locator("#s .aui-onboarding__markDone").click(),
    check: async (page) => {
      const before = await page.evaluate(() => (window as any).ONB_DATA.steps.filter((s: any) => s.done).length);
      await expect(page.locator('#s .aui-onboarding__step[data-state="done"]')).toHaveCount(before + 1);
    },
  },
  {
    name: "KpiTiles: data is a Proxy whose every read throws",
    mount: () => { (window as any).AgenticUI.KpiTiles.mount(document.getElementById("s"), { data: new Proxy({}, { get() { throw new Error("trap"); }, ownKeys() { throw new Error("trap"); } }) }); },
    check: async (page) => { await expect(page.locator("#s .aui")).toHaveAttribute("data-state", "error"); },
  },
  {
    name: "KpiTiles: a metric's value getter throws",
    mount: () => {
      const metric = { label: "Revenue", get value(): number { throw new Error("getter"); } };
      (window as any).AgenticUI.KpiTiles.mount(document.getElementById("s"), { data: { title: "Bad getter", metrics: [metric] } });
    },
    check: async (page) => { await expect(page.locator("#s .aui")).toHaveAttribute("data-state", "error"); },
  },
  {
    name: "OnboardingCanvas: steps is a Proxy array whose length throws",
    mount: () => {
      const steps = new Proxy([], { get(t, k) { if (k === "length") throw new Error("trap"); return Reflect.get(t, k); } });
      (window as any).AgenticUI.OnboardingCanvas.mount(document.getElementById("s"), { data: { title: "Trap", steps }, size: "full" });
    },
    check: async (page) => { await expect(page.locator("#s .aui")).toHaveAttribute("data-state", "error"); },
  },
  {
    name: "<aui-kpi-tiles>: data set to a throwing Proxy",
    mount: () => {
      const el = document.createElement("aui-kpi-tiles") as any;
      document.getElementById("s")!.append(el);
      el.data = new Proxy({}, { get() { throw new Error("trap"); }, ownKeys() { throw new Error("trap"); } });
    },
    check: async (page) => { await expect(page.locator("#s .aui")).toHaveAttribute("data-state", "error"); },
  },
  {
    name: "Confirm: a label function throws",
    mount: () => { (window as any).AgenticUI.Confirm.mount(document.getElementById("s"), { data: (window as any).CONFIRM_DATA, labels: { cancel: () => { throw new Error("label"); } } }); },
    check: async (page) => { await expect(page.locator("#s .aui")).toHaveAttribute("data-state", "error"); },
  },
  {
    name: "KpiTiles: a theme value getter throws",
    mount: () => {
      const theme = { get primary(): string { throw new Error("theme"); } };
      (window as any).AgenticUI.KpiTiles.mount(document.getElementById("s"), { data: (window as any).KPI_DATA, theme });
    },
    check: async (page) => { await expect(page.locator("#s .aui")).toHaveCount(1); },
  },
];

const hostAlive = async (page: Page) => {
  const ticks = await page.evaluate(() => (window as any).ticks);
  await page.waitForFunction((t) => (window as any).ticks > t + 2, ticks);
  const clicks = await page.evaluate(() => (window as any).hostClicks ?? 0);
  await page.locator("#host").click();
  expect(await page.evaluate(() => (window as any).hostClicks)).toBe(clicks + 1);
  expect(await page.evaluate(() => (window as any).after)).toBe(true);
};

for (const dev of [false, true]) {
  for (const s of scenarios) {
    test(`${s.name}${dev ? " (development checks on)" : ""}`, async ({ page }) => {
      await page.goto(`/tests/fixtures/errors/${dev ? "?dev" : ""}`);
      await page.evaluate(() => { const slot = document.createElement("div"); slot.id = "s"; document.getElementById("slots")!.append(slot); });
      // The mount itself never throws back at the app.
      const thrown = await page.evaluate(`(() => { try { (${s.mount.toString()})(); return null; } catch (e) { return String(e && e.message || e); } })()`);
      expect(thrown, "mount threw").toBeNull();
      await s.act?.(page);
      await s.check(page);
      await page.evaluate(() => new Promise((r) => setTimeout(r, 50))); // let microtasks and rejections land
      const errors = await page.evaluate(() => (window as any).errors as string[]);
      // At most the app's own error, once. Nothing of ours (a TypeError from our code, a second report).
      expect(errors.filter((e) => e !== BOOM), "errors that are not the app's own").toEqual([]);
      expect(errors.length).toBeLessThanOrEqual(1);
      await hostAlive(page);
    });
  }
}
