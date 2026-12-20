// A card on a messy host page (an old Bootstrap 3 build, `* { line-height: 3; box-sizing: content-box }`,
// `button { all: unset }`, `div { display: flex }`, `html { font-size: 10px }`, !important rules). Our components look
// as they do on a clean page (computed styles and boxes, within a pixel), and the page's own elements look exactly as
// they did before our CSS and script loaded.
import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

const SLOTS = ["kpi", "kpi-tag", "kpi-loading", "confirm", "danger", "confirm-error", "onbcard", "onb"];
/** The styles that make a component look right. Lengths compare within TOLERANCE px, everything else exactly. */
const PROPS = [
  "display", "position", "box-sizing", "float", "line-height", "font-size", "font-weight", "font-style", "font-family",
  "color", "background-color", "background-image", "text-decoration-line", "text-transform", "letter-spacing", "text-align",
  "white-space", "vertical-align", "list-style-type", "opacity", "visibility", "cursor", "appearance",
  "border-top-width", "border-top-style", "border-top-color", "border-inline-start-width", "border-top-left-radius",
  "padding-top", "padding-bottom", "padding-left", "padding-right", "margin-top", "margin-bottom", "margin-left", "margin-right",
  "box-shadow", "outline-style", "fill", "stroke", "overflow-x", "flex-direction", "grid-template-columns", "gap",
];
const TOLERANCE = 1;

type Box = { path: string; rect: number[]; styles: Record<string, string> };

/** Every element of each mounted component: where it sits (relative to the component's root) and its key styles. */
const measure = (page: Page) => page.evaluate(({ slots, props }) => {
  const out: Record<string, Box[]> = {};
  for (const id of slots) {
    const root = document.getElementById(id)!.querySelector<HTMLElement>(".aui")!;
    const origin = root.getBoundingClientRect();
    out[id] = [root, ...root.querySelectorAll<Element>("*")].map((el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return {
        path: `${el.tagName.toLowerCase()}.${(el.getAttribute("class") ?? "").trim().replace(/\s+/g, ".")}`,
        rect: [r.left - origin.left, r.top - origin.top, r.width, r.height].map((v) => Math.round(v * 2) / 2),
        styles: Object.fromEntries(props.map((p) => [p, cs.getPropertyValue(p)])),
      };
    });
  }
  return out;
}, { slots: SLOTS, props: PROPS });

/** Every computed style of the page's own elements (and their ::before / ::after), outside the components' stage. */
const hostStyles = (page: Page) => page.evaluate(() => {
  const stage = document.getElementById("stage")!;
  const els = [document.documentElement, document.body, ...document.body.querySelectorAll("*")].filter((el) => !stage.contains(el));
  const out: Record<string, string> = {};
  els.forEach((el, i) => {
    for (const pseudo of [null, "::before", "::after"]) {
      const cs = getComputedStyle(el, pseudo);
      for (let j = 0; j < cs.length; j++) {
        const name = cs[j]!;
        out[`${i} ${el.tagName.toLowerCase()}#${el.id}.${el.getAttribute("class") ?? ""}${pseudo ?? ""} ${name}`] = cs.getPropertyValue(name);
      }
    }
  });
  return out;
});

const px = /^-?\d+(\.\d+)?px$/;
function differences(clean: Record<string, Box[]>, hostile: Record<string, Box[]>): string[] {
  const diffs: string[] = [];
  for (const slot of SLOTS) {
    const a = clean[slot] ?? [], b = hostile[slot] ?? [];
    if (a.length !== b.length) {
      diffs.push(`${slot}: ${a.length} elements on the clean page, ${b.length} on the hostile one`);
      continue;
    }
    a.forEach((x, i) => {
      const y = b[i]!;
      const where = `${slot} ${x.path}`;
      if (x.path !== y.path) diffs.push(`${where}: became ${y.path}`);
      // An element with no box (display: none) has no position to compare, only its size.
      const boxless = !x.rect[2] && !x.rect[3] && !y.rect[2] && !y.rect[3];
      x.rect.forEach((v, k) => {
        if (boxless && k < 2) return;
        if (Math.abs(v - y.rect[k]!) > TOLERANCE) diffs.push(`${where}: ${["x", "y", "width", "height"][k]} ${v} → ${y.rect[k]}`);
      });
      for (const p of PROPS) {
        const u = x.styles[p] ?? "", v = y.styles[p] ?? "";
        if (u === v) continue;
        if (px.test(u) && px.test(v) && Math.abs(parseFloat(u) - parseFloat(v)) <= TOLERANCE) continue;
        diffs.push(`${where}: ${p} "${u}" → "${v}"`);
      }
    });
  }
  return diffs;
}

const open = async (page: Page, hostile: boolean) => {
  await page.setViewportSize({ width: 1700, height: 1200 });
  await page.goto(`/tests/fixtures/hostile/${hostile ? "?hostile" : ""}`);
  await page.evaluate(() => (window as any).hostReady);
};

test("our components look the same on the hostile page as on a clean one", async ({ page, browserName }) => {
  await open(page, false);
  await page.evaluate(() => (window as any).loadLib());
  const clean = await measure(page);
  mkdirSync("screenshots", { recursive: true });
  await page.locator("#stage").screenshot({ path: `screenshots/hostile-clean-${browserName}.png` });

  await open(page, true);
  await page.evaluate(() => (window as any).loadLib());
  const hostile = await measure(page);
  await page.locator("#stage").screenshot({ path: `screenshots/hostile-page-${browserName}.png` });
  await test.info().attach("clean", { path: `screenshots/hostile-clean-${browserName}.png`, contentType: "image/png" });
  await test.info().attach("hostile", { path: `screenshots/hostile-page-${browserName}.png`, contentType: "image/png" });

  expect(clean.kpi!.length).toBeGreaterThan(20);
  expect(differences(clean, hostile)).toEqual([]);
});

for (const hostile of [true, false]) {
  test(`the page's own elements look exactly the same before and after our CSS and script load (${hostile ? "hostile" : "clean"} page)`, async ({ page }) => {
    await open(page, hostile);
    const before = await hostStyles(page);
    await page.evaluate(() => (window as any).loadLib());
    const after = await hostStyles(page);
    expect(Object.keys(before).length).toBeGreaterThan(1000);
    const changed = Object.keys(before).filter((k) => before[k] !== after[k]).map((k) => `${k}: "${before[k]}" → "${after[k]}"`);
    expect(changed).toEqual([]);
  });
}
