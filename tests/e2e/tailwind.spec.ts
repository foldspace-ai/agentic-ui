// In a Tailwind v4 app, `font-bold` on .aui-kpi__title wins (no !important) once the app's CSS
// starts with the documented layer-order line, and Tailwind's preflight doesn't undo the library's own look.
// The control build (same app, no line) shows the line is what does it. Two documented setups: the app's CSS loads before
// agentic-ui.css (index.html), or one CSS file with the line, Tailwind and the library's CSS (imported.html).
import { expect, test } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const APP = resolve("tests/fixtures/tailwind");
const OUT = resolve("tests/fixtures/.build/tailwind");
const LINE = "@layer theme, base, agentic-ui, components, utilities;";

test.describe.configure({ mode: "serial" });

test.beforeAll(() => {
  mkdirSync(OUT, { recursive: true });
  const cli = join(APP, "node_modules/@tailwindcss/cli/dist/index.mjs");
  for (const file of ["app.css", "control.css", "imported.css"]) {
    const r = spawnSync(process.execPath, [cli, "-i", file, "-o", join(OUT, file)], { cwd: APP, encoding: "utf8" });
    if (r.status !== 0) throw new Error(`tailwind build of ${file} failed:\n${r.stdout}${r.stderr}`);
  }
});

test("the app's CSS starts with the documented line, and the docs give that line", () => {
  expect(readFileSync(join(APP, "app.css"), "utf8").split("\n")[0]).toBe(LINE);
  expect(readFileSync(join(APP, "imported.css"), "utf8").split("\n")[0]).toBe(LINE);
  expect(readFileSync("docs/sections/styling.md", "utf8")).toContain(LINE);
  const fontBold = /\.font-bold\s*\{[^}]*\}/.exec(readFileSync(join(OUT, "app.css"), "utf8"));
  expect(fontBold, "Tailwind generated .font-bold").toBeTruthy();
  expect(fontBold![0]).not.toContain("!important");
});

const titleWeight = async (page: import("@playwright/test").Page, path: string) => {
  await page.goto(path);
  await expect(page.locator(".aui-kpi__tile")).toHaveCount(4);
  return page.evaluate(() => {
    const t = document.querySelector(".aui-kpi__title")!;
    return { classes: t.className, weight: getComputedStyle(t).fontWeight };
  });
};

for (const page_ of ["index", "imported"]) {
  test(`with the line (${page_}.html): font-bold on .aui-kpi__title wins`, async ({ page }) => {
    const t = await titleWeight(page, `/tests/fixtures/tailwind/${page_}.html`);
    expect(t.classes).toContain("font-bold");
    expect(t.weight).toBe("700");
  });
}

test("control, without the line: the library's weight stays (Tailwind's layers come first)", async ({ page }) => {
  const t = await titleWeight(page, "/tests/fixtures/tailwind/control.html");
  expect(t.classes).toContain("font-bold");
  expect(t.weight).not.toBe("700");
});

test("with the line, Tailwind's preflight doesn't undo the library's own look", async ({ page }) => {
  // The card title's size, the tile value's size and the link's color are the same with and without Tailwind.
  const measure = () => page.evaluate(() => {
    const cs = (sel: string) => getComputedStyle(document.querySelector(sel)!);
    return { titleSize: cs(".aui-kpi__title").fontSize, valueSize: cs(".aui-kpi__value").fontSize, valueWeight: cs(".aui-kpi__value").fontWeight, link: cs(".aui-kpi__link").color, headGap: cs(".aui-kpi__header").gap };
  });
  await page.goto("/tests/fixtures/tailwind/plain.html");
  await expect(page.locator(".aui-kpi__tile")).toHaveCount(4);
  const plain = await measure();
  for (const p of ["index", "imported"]) {
    await page.goto(`/tests/fixtures/tailwind/${p}.html`);
    await expect(page.locator(".aui-kpi__tile")).toHaveCount(4);
    expect(await measure(), p).toEqual(plain);
  }
});
