// KpiTiles, Confirm and OnboardingCanvas in a themed scope (--aui-* variables) against the design's measurements: the
// original design of each, measured in Chromium with the same theme (tests/fixtures/design/theme.ts) and the same data,
// light and dark (tests/fixtures/design/<id>.reference.json).
// - Report only: both side by side, written to test-results (JSON, and a screenshot of ours), never a failure.
// - Asserted: title font size (and the value size of KpiTiles, JobProgress, Chart and ReportCanvas), paper, border and radius, and the primary button's colour,
//   within a small tolerance. A deliberate design change edits the reference file in the same pull request.
import { expect, test, type Locator } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";

/** px: a font size or radius may differ by this much (rounding of em sizes); colors must be equal. */
const TOLERANCE = { titleSize: 0.5, valueSize: 0.5, radius: 1 };

interface Selectors { surface: string; title: string; value?: string; primary?: string }
const COMPONENTS: { id: string; name: string; ours: Selectors }[] = [
  {
    id: "kpi-tiles", name: "KpiTiles",
    ours: { surface: ".aui-kpi__card", title: ".aui-kpi__title", value: ".aui-kpi__value" },
  },
  {
    id: "confirm", name: "Confirm",
    ours: { surface: ".aui-confirm__card", title: ".aui-card__title", primary: ".aui-confirm__confirm" },
  },
  {
    // A canvas: its page (no border or radius) and the current step's button.
    id: "onboarding-canvas", name: "OnboardingCanvas",
    ours: { surface: ".aui-onboarding__page", title: ".aui-onboarding__title", primary: ".aui-onboarding__cta" },
  },
  {
    id: "entity-card", name: "EntityCard",
    ours: { surface: ".aui-entity__card", title: ".aui-entity__name", value: ".aui-entity__value" },
  },
  {
    id: "records-list", name: "RecordsList",
    ours: { surface: ".aui-records__card", title: ".aui-records__title", value: ".aui-records__value" },
  },
  {
    id: "data-table", name: "DataTable",
    ours: { surface: ".aui-table__card", title: ".aui-table__title", value: "td.aui-num" },
  },
  {
    id: "timeline", name: "Timeline",
    ours: { surface: ".aui-timeline__card", title: ".aui-timeline__title", value: ".aui-timeline__time" },
  },
  {
    id: "job-progress", name: "JobProgress",
    ours: { surface: ".aui-job__card", title: ".aui-job__title", value: ".aui-job__count" },
  },
  {
    id: "chart", name: "Chart",
    ours: { surface: ".aui-chart__card", title: ".aui-chart__title", value: ".aui-chart__value" },
  },
  {
    id: "form-approval", name: "FormApproval",
    ours: { surface: ".aui-form__card", title: ".aui-card__title", primary: ".aui-form__submit" },
  },
  {
    id: "wizard", name: "Wizard",
    ours: { surface: ".aui-wizard__card", title: ".aui-card__title", primary: ".aui-wizard__next" },
  },
  {
    id: "form-canvas", name: "FormCanvas",
    ours: { surface: ".aui-form-canvas__page", title: ".aui-form-canvas__title", primary: ".aui-form-canvas__submit" },
  },
  {
    id: "custom-canvas", name: "CustomCanvas",
    ours: { surface: ".aui-custom__page", title: ".aui-custom__title", primary: ".aui-custom__buttons .aui-btn--primary" },
  },
  {
    // A canvas: its page has no border or radius.
    id: "report-canvas", name: "ReportCanvas",
    ours: { surface: ".aui-report__page", title: ".aui-report__title", value: ".aui-report__value" },
  },
  {
    id: "code-canvas", name: "CodeCanvas",
    ours: { surface: ".aui-code__page", title: ".aui-code__title", primary: ".aui-code__run" },
  },
  {
    id: "comparison", name: "Comparison",
    ours: { surface: ".aui-compare__card", title: ".aui-compare__title", value: ".aui-compare__price", primary: ".aui-btn--primary" },
  },
  {
    id: "picker", name: "Picker",
    ours: { surface: ".aui-picker__card", title: ".aui-picker__title", value: ".aui-picker__name", primary: ".aui-btn--primary" },
  },
  {
    id: "table-canvas", name: "TableCanvas",
    ours: { surface: ".aui-table-canvas__page", title: ".aui-table-canvas__title", primary: ".aui-table-canvas__submit" },
  },
  {
    id: "article-canvas", name: "ArticleCanvas",
    ours: { surface: ".aui-article__page", title: ".aui-article__title", primary: ".aui-article__publish" },
  },
];

type Measured = Record<string, string | number>;

async function measure(surface: Locator, sel: Selectors): Promise<Measured> {
  await surface.waitFor();
  return surface.evaluate((el, sel) => {
    const c = getComputedStyle(el);
    const px = (v: string) => Math.round(parseFloat(v) * 100) / 100;
    const box = el.getBoundingClientRect();
    const out: Record<string, string | number> = {
      titleSize: px(getComputedStyle(el.querySelector(sel.title)!).fontSize),
      paper: c.backgroundColor, border: c.borderTopColor, borderWidth: px(c.borderTopWidth), radius: px(c.borderTopLeftRadius),
      width: Math.round(box.width), height: Math.round(box.height),
    };
    if (sel.value) out.valueSize = px(getComputedStyle(el.querySelector(sel.value)!).fontSize);
    if (sel.primary) {
      const b = getComputedStyle(el.querySelector(sel.primary)!);
      out.primary = b.backgroundColor;
      out.primaryText = b.color;
    }
    return out;
  }, sel);
}

const referenceFile = (id: string) => `tests/fixtures/design/${id}.reference.json`;
const reference = (id: string): Record<string, Measured> => JSON.parse(readFileSync(referenceFile(id), "utf8")).modes;

for (const c of COMPONENTS) {
  for (const mode of ["light", "dark"] as const) {
    test(`${c.name}, ${mode}: with the same theme it matches the design (report + asserted tolerance)`, async ({ page }, info) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(`/tests/fixtures/design/compare.html?c=${c.id}&mode=${mode}`);
      await page.waitForFunction(() => (window as any).ready);
      const ours = await measure(page.locator(`#ours ${c.ours.surface}`).first(), c.ours);
      const design = reference(c.id)[mode]!;

      // The report: both side by side, with the theme values.
      const values = await page.evaluate(() => (window as any).values);
      const out = info.outputPath(`${c.id}-${mode}.json`);
      writeFileSync(out, `${JSON.stringify({ component: c.name, mode, theme: values, ours, design }, null, 2)}\n`);
      await info.attach(`${c.id}-${mode}.json`, { path: out, contentType: "application/json" });
      await page.screenshot({ path: info.outputPath(`${c.id}-${mode}.png`), fullPage: true, animations: "disabled" });
      await info.attach(`${c.id}-${mode}.png`, { path: info.outputPath(`${c.id}-${mode}.png`), contentType: "image/png" });

      // Asserted.
      expect.soft(Math.abs(Number(ours.titleSize) - Number(design.titleSize)), `title font size ${ours.titleSize} vs ${design.titleSize}`).toBeLessThanOrEqual(TOLERANCE.titleSize);
      if (c.ours.value) expect.soft(Math.abs(Number(ours.valueSize) - Number(design.valueSize)), `value font size ${ours.valueSize} vs ${design.valueSize}`).toBeLessThanOrEqual(TOLERANCE.valueSize);
      expect.soft(ours.paper, "paper").toBe(design.paper);
      expect.soft(ours.border, "border color").toBe(design.border);
      expect.soft(ours.borderWidth, "border width").toBe(design.borderWidth);
      expect.soft(Math.abs(Number(ours.radius) - Number(design.radius)), `radius ${ours.radius} vs ${design.radius}`).toBeLessThanOrEqual(TOLERANCE.radius);
      if (c.ours.primary) expect.soft(ours.primary, "primary button colour").toBe(design.primary);
    });
  }
}

test("the design's measurements are complete (every component, light and dark)", () => {
  for (const c of COMPONENTS) {
    const file = JSON.parse(readFileSync(referenceFile(c.id), "utf8"));
    const keys = ["border", "borderWidth", "height", "paper", "radius", "titleSize", "width", ...(c.ours.value ? ["valueSize"] : []), ...(c.ours.primary ? ["primary", "primaryText"] : [])].sort();
    for (const mode of ["light", "dark"]) expect(Object.keys(file.modes[mode] ?? {}).sort(), `${c.id} ${mode}`).toEqual(keys);
  }
});
