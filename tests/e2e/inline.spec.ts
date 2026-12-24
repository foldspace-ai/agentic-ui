// "@foldspace_npm/agentic-ui/inline" and cdn/agentic-ui-inline.mjs: components that bring their stylesheet, for places one
// can't load. Every component and the Card in a sandbox="allow-scripts" srcdoc frame with no stylesheet: each element
// computes to the same style as with the CSS file, and the main action works. Then a nonce-only CSP, injectStyles
// beside it, and a shadow root. (What happens on import, once per root, detached elements: tests/unit/inline.test.ts.)
import { expect, test, type FrameLocator, type Page } from "@playwright/test";

const CASES = [
  { c: "kpi", name: "KpiTiles", root: ".aui-kpi", main: ".aui-kpi__link", event: "onLinkClick" },
  { c: "confirm", name: "Confirm", root: ".aui-confirm", main: ".aui-confirm__confirm", event: "onSubmit" },
  { c: "onboarding", name: "OnboardingCanvas", root: ".aui-onboarding", main: '.aui-onboarding__step[data-step="project"] .aui-onboarding__markDone', event: "onDataChange" },
  { c: "onboarding-card", name: "OnboardingCanvas.Card", root: ".aui-onboarding", main: ".aui-canvas-card__btn", event: "onOpen" },
  { c: "entity", name: "EntityCard", root: ".aui-entity", main: '.aui-entity__link', event: "onLinkClick" },
  { c: "records", name: "RecordsList", root: ".aui-records", main: '.aui-records__showAll', event: "onShowAll" },
  { c: "table", name: "DataTable", root: ".aui-table", main: '.aui-table__link', event: "onLinkClick" },
  { c: "timeline", name: "Timeline", root: ".aui-timeline", main: '.aui-timeline__link', event: "onLinkClick" },
  { c: "form-approval", name: "FormApproval", root: ".aui-form", main: '.aui-form__cancel', event: "onCancel" },
  { c: "wizard", name: "Wizard", root: ".aui-wizard", main: '.aui-wizard__close', event: "onCancel" },
  { c: "form-canvas", name: "FormCanvas", root: ".aui-form-canvas", main: '.aui-form-canvas__submit', event: "onSubmit" },
  { c: "form-canvas-card", name: "FormCanvas.Card", root: ".aui-form-canvas", main: ".aui-canvas-card__btn", event: "onOpen" },
  { c: "custom-canvas", name: "CustomCanvas", root: ".aui-custom", main: ".aui-custom__buttons .aui-btn--primary", event: "onAction" },
  { c: "code-canvas", name: "CodeCanvas", root: ".aui-code", main: ".aui-code__run", event: "onRun" },
  { c: "compare", name: "Comparison", root: ".aui-compare", main: '.aui-compare__cancel', event: "onCancel" },
  { c: "checklist", name: "Checklist", root: ".aui-checklist", main: '.aui-checklist__cancel', event: "onCancel" },
  { c: "file-upload", name: "FileUpload", root: ".aui-file-upload", main: '.aui-file-upload__cancel', event: "onCancel" },
  { c: "ask", name: "AskUserQuestion", root: ".aui-ask", main: ".aui-ask__close", event: "onCancel" },
  { c: "picker", name: "Picker", root: ".aui-picker", main: '.aui-picker__cancel', event: "onCancel" },
  { c: "table-canvas", name: "TableCanvas", root: ".aui-table-canvas", main: 'thead .aui-table-canvas__check', event: "onDataChange" },
  { c: "table-canvas-card", name: "TableCanvas.Card", root: ".aui-table-canvas", main: ".aui-canvas-card__btn", event: "onOpen" },
  { c: "article-canvas", name: "ArticleCanvas", root: ".aui-article", main: ".aui-article__publish", event: "onPublish" },
] as const;

async function open(page: Page, c: string, css: "inline" | "link" | "none", mode = "light"): Promise<FrameLocator> {
  await page.goto(`/tests/fixtures/inline/?c=${c}&css=${css}&mode=${mode}`);
  await page.waitForFunction(() => (window as any).rendered);
  return page.frameLocator("#frame");
}

/** Every element of the component with its whole computed style (and its ::before / ::after) and its box. */
const look = (f: FrameLocator, root: string) => f.locator(root).first().evaluate((el) => [el, ...el.querySelectorAll("*")].map((node) => {
  const of = (pseudo?: string) => { const s = getComputedStyle(node, pseudo); return Object.fromEntries([...s].map((p) => [p, s.getPropertyValue(p)])); };
  const b = node.getBoundingClientRect();
  return { node: `${node.tagName} ${node.getAttribute("class") ?? ""}`, box: [b.x, b.y, b.width, b.height].map(Math.round), own: of(), before: of("::before"), after: of("::after") };
}));

for (const x of CASES) {
  for (const [size, width] of [["desktop", 900], ["mobile", 375]] as const) {
    test(`${x.name} (${size}) in a sandboxed srcdoc frame with no stylesheet looks the same as with the CSS file, light and dark`, async ({ page }) => {
      test.slow(x.c === "table-canvas", "every computed style of a table of 24 rows, four times");
      await page.setViewportSize({ width, height: 900 });
      for (const mode of ["light", "dark"]) {
        const linked = await look(await open(page, x.c, "link", mode), x.root);
        const inlined = await look(await open(page, x.c, "inline", mode), x.root);
        expect(linked.length).toBeGreaterThan(width === 375 && x.name.endsWith("Canvas") ? 4 : 5); // a canvas with no room: a title and a line
        expect(inlined, mode).toEqual(linked);
        const r = await page.evaluate(() => (window as any).rendered);
        expect([r.before, r.after, r.origin], "no style on import, one after mount, an opaque origin").toEqual([0, 1, "null"]);
      }
    });
  }

  test(`${x.name}: its main action works in that frame`, async ({ page }) => {
    const f = await open(page, x.c, "inline");
    await f.locator(x.main).click();
    await expect.poll(() => page.evaluate(() => (window as any).events.map((e: any) => e.name))).toEqual([x.event]);
  });
}

test("the comparison can fail: without the CSS file, the main entry is unstyled there", async ({ page }) => {
  const linked = await look(await open(page, "confirm", "link"), ".aui-confirm");
  const bare = await look(await open(page, "confirm", "none"), ".aui-confirm");
  expect(bare).not.toEqual(linked);
});

const csp = (page: Page) => page.evaluate(() => ({
  styles: (window as any).root.querySelectorAll("style[data-agentic-ui]").length,
  grid: getComputedStyle((window as any).root.querySelector(".aui-kpi__grid")).display,
  radius: getComputedStyle((window as any).root.querySelector(".aui-kpi__link")).borderTopLeftRadius,
  violations: (window as any).violations.length as number,
}));

test("a nonce-only style-src: with nonce the components are styled, with no violation", async ({ page }) => {
  await page.goto("/tests/fixtures/csp-nonce/inline.html?nonce=1");
  await page.waitForFunction(() => (window as any).ready);
  expect(await csp(page)).toEqual({ styles: 1, grid: "grid", radius: "12px", violations: 0 });
});

test("without the nonce the browser refuses the style (the components still render)", async ({ page }) => {
  await page.goto("/tests/fixtures/csp-nonce/inline.html");
  await page.waitForFunction(() => (window as any).ready);
  const got = await csp(page);
  expect(got.grid).toBe("block");
  expect(got.violations).toBeGreaterThan(0);
});

for (const where of ["the page", "a shadow root"]) {
  test(`the first component mounts without the nonce, the next one with it: both are styled (${where})`, async ({ page }) => {
    await page.goto(`/tests/fixtures/csp-nonce/inline.html?late=1${where === "the page" ? "" : "&shadow=1"}`);
    await page.waitForFunction(() => (window as any).ready);
    const got = await csp(page);
    expect(got).toMatchObject({ styles: 1, grid: "grid", radius: "12px" });
    expect(got.violations, "only the first style was refused").toBe(1);
  });
}

test("AgenticUI.injectStyles on the same page, before or after: still one style", async ({ page }) => {
  for (const both of ["first", "last"]) {
    await page.goto(`/tests/fixtures/csp-nonce/inline.html?nonce=1&both=${both}`);
    await page.waitForFunction(() => (window as any).ready);
    expect(await csp(page), both).toEqual({ styles: 1, grid: "grid", radius: "12px", violations: 0 });
  }
});

test("in a shadow root: styled there, and nothing is added to the page", async ({ page }) => {
  await page.goto("/tests/fixtures/static/blank.html");
  const got = await page.evaluate(async () => {
    const { Confirm, KpiTiles } = await import("/dist/cdn/agentic-ui-inline.mjs" as string);
    const shadow = document.body.appendChild(document.createElement("div")).attachShadow({ mode: "open" });
    const [a, b] = [0, 1].map(() => shadow.appendChild(document.createElement("div")));
    KpiTiles.mount(a, { data: { title: "T", metrics: [{ label: "A", value: 1 }, { label: "B", value: 2 }] }, theme: { paper: "#fafaf0", motion: "none" } });
    Confirm.mount(b, { data: { title: "T", summary: "S" }, theme: { motion: "none" } });
    return {
      page: document.querySelectorAll("style[data-agentic-ui]").length, shadow: shadow.querySelectorAll("style[data-agentic-ui]").length,
      grid: getComputedStyle(shadow.querySelector(".aui-kpi__grid")!).display, paper: getComputedStyle(shadow.querySelector(".aui-kpi__card")!).backgroundColor,
    };
  });
  expect(got).toEqual({ page: 0, shadow: 1, grid: "grid", paper: "rgb(250, 250, 240)" });
});

test("agentic-ui-inline.mjs registers no element and adds nothing to the page on import", async ({ page }) => {
  await page.goto("/tests/fixtures/static/blank.html");
  const got = await page.evaluate(async () => {
    const before = new Set(Object.getOwnPropertyNames(window));
    const lib = await import("/dist/cdn/agentic-ui-inline.mjs" as string);
    const plain = await import("/dist/index.js" as string);
    return {
      globals: Object.getOwnPropertyNames(window).filter((k) => !before.has(k)), tag: !!customElements.get("aui-kpi-tiles"),
      styles: document.querySelectorAll("style").length, same: Object.keys(lib).sort().join() === Object.keys(plain).sort().join(),
    };
  });
  expect(got).toEqual({ globals: [], tag: false, styles: 0, same: true });
});
