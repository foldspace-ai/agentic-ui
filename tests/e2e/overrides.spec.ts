// The app's plain CSS wins over the library without !important; [data-*] state is stylable.
// (With Tailwind v4: tailwind.spec.ts.)
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

test("plain CSS beats the library's layer, without !important", async ({ page }) => {
  await page.goto("/tests/fixtures/overrides/");
  const styles = await page.evaluate(() => ({
    title: getComputedStyle(document.querySelector(".aui-kpi__title")!).fontWeight,
    card: getComputedStyle(document.querySelector(".aui-kpi__card")!).borderTopLeftRadius,
    myTile: getComputedStyle(document.querySelector(".my-tile")!).letterSpacing,
    badLabel: getComputedStyle(document.querySelector('.aui-kpi__tile[data-tone="bad"] .aui-kpi__label')!).textDecorationLine,
    goodLabel: getComputedStyle(document.querySelector('.aui-kpi__tile[data-tone="good"] .aui-kpi__label')!).textDecorationLine,
    footer: getComputedStyle(document.querySelector(".aui-kpi__footer")!).textTransform,
  }));
  expect(styles).toEqual({ title: "800", card: "2px", myTile: "3px", badLabel: "underline", goodLabel: "none", footer: "uppercase" });
});

test("every rule of the library sits inside @layer agentic-ui, except the guard, which comes after it", async ({ request }) => {
  const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").trim();
  const css = strip(await (await request.get("/dist/agentic-ui.css")).text());
  const guard = strip(readFileSync("src/core/guard.css", "utf8"));
  expect(guard).toMatch(/^:where\(\.aui, \.aui \*\)/);
  expect(css.startsWith("@layer agentic-ui {")).toBe(true);
  expect(css.endsWith(guard), "the guard is the last thing, after the layer").toBe(true);
  const layer = css.slice(0, -guard.length).trim();
  expect(layer.endsWith("}")).toBe(true);
  expect(css.match(/@layer/g)).toHaveLength(1);
  // Nothing else outside the layer: its braces close exactly at its end.
  let depth = 0, closedAt = -1;
  for (let i = 0; i < layer.length; i++) {
    if (layer[i] === "{") depth++;
    else if (layer[i] === "}" && --depth === 0) { closedAt = i; break; }
  }
  expect(closedAt).toBe(layer.length - 1);
});

// docs/sections/styling.md, "What still reaches inside a component": a page's !important element rule and its class
// rules aimed at elements do; the same rules scoped away from the component (:not(.aui *)) don't.
test("what the guard can't stop, and the documented fix", async ({ page }) => {
  await page.goto("/tests/fixtures/overrides/");
  const title = () => page.evaluate(() => {
    const s = getComputedStyle(document.querySelector(".aui-kpi__title")!);
    return { color: s.color, transform: s.textTransform, style: s.fontStyle };
  });
  const before = await title();
  await page.evaluate(() => { document.body.classList.add("content"); });
  await page.addStyleTag({ content: "h3 { color: rgb(255, 0, 0) !important; } .content h3 { text-transform: uppercase; } h3 { font-style: italic; }" });
  expect(await title(), "!important element rules and class rules reach in; a plain element rule doesn't").toEqual({ color: "rgb(255, 0, 0)", transform: "uppercase", style: before.style });
  await page.evaluate(() => document.querySelectorAll("style")[1]!.remove());
  await page.addStyleTag({ content: ":not(.aui *):is(h3) { color: rgb(255, 0, 0) !important; } .content h3:not(.aui *) { text-transform: uppercase; }" });
  expect(await title(), "scoped to the page's own markup, they don't").toEqual(before);
});
