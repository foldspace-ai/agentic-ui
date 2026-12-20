// The CDN file fails to load (the request is blocked, or answered 404). The page is not affected: no script
// error, the host's own scripts run, its form works, and its layout is the same as a page with no library at all.
// The tags simply stay undefined, empty and without a box.
import { expect, test, type Page } from "@playwright/test";

const LIB = /\/dist\/cdn\/agentic-ui\.(css|js|mjs)$/;

type Failure = "abort" | "404" | "script-only" | "none";

const open = async (page: Page, failure: Failure) => {
  await page.route(LIB, (route) => {
    // The styles load but both scripts fail: our CSS alone must not move the page either.
    if (failure === "script-only") return route.request().url().endsWith(".css") ? route.continue() : route.abort("blockedbyclient");
    if (failure === "abort") return route.abort("blockedbyclient");
    if (failure === "404") return route.fulfill({ status: 404, contentType: "text/html", body: "<!doctype html><h1>Not found</h1>" });
    // "none": a page without the library at all (empty files), the layout to compare with.
    const type = route.request().url().endsWith(".css") ? "text/css" : "text/javascript";
    return route.fulfill({ status: 200, contentType: type, body: "" });
  });
  await page.goto("/tests/fixtures/cdn-down/");
  await page.waitForFunction(() => (window as any).hostReady);
  await page.waitForLoadState("load");
};

const layout = (page: Page) => page.evaluate(() =>
  [...document.querySelectorAll("body, body *")].filter((el) => !el.closest("aui-kpi-tiles")).map((el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return `${el.tagName}#${el.id} ${r.x},${r.y},${r.width},${r.height} ${s.color} ${s.fontSize} ${s.fontFamily}`;
  }));

let baseline: string[];
test.beforeAll(async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  await open(page, "none");
  baseline = await layout(page);
  await context.close();
});

const say = { abort: "are blocked", "404": "answer 404", "script-only": "load the styles but not the scripts" };
for (const failure of ["abort", "404", "script-only"] as const) {
  test(`the CDN files ${say[failure]}: the page is not affected`, async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));
    await open(page, failure);

    expect(pageErrors, "uncaught script errors").toEqual([]);
    expect(await page.evaluate(() => (window as any).errors)).toEqual([]);
    expect(await layout(page), "the host's layout, against a page without the library").toEqual(baseline);

    // The tags are undefined, empty and take no room; nothing of ours is on the page.
    const ours = await page.evaluate(() => ({
      defined: customElements.get("aui-kpi-tiles") !== undefined,
      api: "AgenticUI" in window,
      undefinedTags: document.querySelectorAll("aui-kpi-tiles:not(:defined)").length,
      rendered: document.querySelectorAll(".aui").length,
      box: (() => { const r = document.getElementById("kpi-tiles")!.getBoundingClientRect(); return r.width * r.height; })(),
      esm: (window as any).esmMounted === true,
    }));
    expect(ours).toEqual({ defined: false, api: false, undefinedTags: 1, rendered: 0, box: 0, esm: false });

    // The host's own code still runs.
    const ticks = await page.evaluate(() => (window as any).ticks);
    await expect.poll(() => page.evaluate(() => (window as any).ticks)).toBeGreaterThan(ticks + 2);
    await page.locator("#name").fill("Ada");
    await page.locator("#save").click();
    await expect(page.locator("#saved")).toHaveText("Saved Ada");
    await page.locator("nav a").nth(1).click();
    await expect(page).toHaveURL(/#b$/);
  });
}

test("control: with the CDN up the same page renders both cards, so the checks above can tell", async ({ page }) => {
  await page.goto("/tests/fixtures/cdn-down/");
  await page.waitForFunction(() => (window as any).hostReady && (window as any).esmMounted);
  await expect(page.locator(".aui")).toHaveCount(2);
  expect(await layout(page)).not.toEqual(baseline);
});
