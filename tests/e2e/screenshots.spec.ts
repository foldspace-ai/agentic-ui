// The screenshot sheet: KpiTiles, Confirm and OnboardingCanvas (every state) and the primitives × light/dark × desktop/mobile × ltr/rtl.
// Report-only in 0.x: it writes screenshots/ (and screenshots/index.html, the sheet a person reviews once per phase) and never fails.
import { test } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";

const OUT = "screenshots";
const shots: { file: string; label: string }[] = [];

test.describe.configure({ mode: "serial" });

for (const subject of ["kpi", "confirm", "onboarding", "primitives"]) {
  for (const mode of ["light", "dark"]) {
    for (const [surface, width] of [["desktop", 1024], ["mobile", 375]] as const) {
      for (const dir of ["ltr", "rtl"]) {
        const name = `${subject}-${mode}-${surface}-${dir}`;
        test(`sheet: ${name}`, async ({ page }) => {
          try {
            await page.setViewportSize({ width, height: 900 });
            await page.goto(`/tests/fixtures/gallery/?only=${subject}&mode=${mode}&dir=${dir}`);
            await page.waitForFunction(() => (window as any).ready);
            mkdirSync(OUT, { recursive: true });
            await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true, animations: "disabled" });
            shots.push({ file: `${name}.png`, label: name });
            await test.info().attach(name, { path: `${OUT}/${name}.png`, contentType: "image/png" });
          } catch (err) {
            test.info().annotations.push({ type: "screenshot skipped", description: String(err) });
          }
        });
      }
    }
  }
}

test.afterAll(() => {
  try {
    mkdirSync(OUT, { recursive: true });
    const cells = shots.sort((a, b) => a.label.localeCompare(b.label))
      .map((s) => `<figure><figcaption>${s.label}</figcaption><img src="${s.file}" loading="lazy"></figure>`).join("\n");
    writeFileSync(`${OUT}/index.html`, `<!doctype html><meta charset="utf-8"><title>agentic-ui screenshot sheet</title>
<style>body{font:13px system-ui;margin:16px;background:#eee}main{display:grid;grid-template-columns:repeat(auto-fill,minmax(360px,1fr));gap:16px}
figure{margin:0;background:#fff;padding:8px;border-radius:8px}img{width:100%;border:1px solid #ddd}figcaption{font-weight:600;margin-bottom:6px}</style>
<h1>Screenshot sheet (report-only)</h1><main>${cells}</main>`);
  } catch { /* report-only */ }
});
