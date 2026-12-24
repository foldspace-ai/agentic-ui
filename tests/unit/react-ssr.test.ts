// @vitest-environment node
// On the server the wrapper renders a skeleton of the final size and never touches document.
import { describe, expect, it, vi } from "vitest";
import * as React from "react";
import { renderToString } from "react-dom/server";
import { readFileSync } from "node:fs";
import { fixtures } from "../../src/components/kpi-tiles/fixtures.ts";
import { fixtures as examples } from "../../src/testing/index.ts";

describe("React on the server", () => {
  it("has no document", () => {
    expect(typeof document).toBe("undefined");
  });

  it("imports without touching the DOM and renders a skeleton, with the theme scope", async () => {
    const { KpiTiles, ThemeProvider } = await import("../../src/react/index.ts");
    const html = renderToString(React.createElement(ThemeProvider, { theme: { mode: "auto", primary: "#7c3aed" }, dir: "rtl" },
      React.createElement(KpiTiles, { data: fixtures.default })));
    expect(html).toContain('data-aui-mode="auto"');
    expect(html).toContain('dir="rtl"');
    expect(html).toContain("aui-ssr");
    expect(html).toContain("aui-kpi");
    expect((html.match(/aui-sk-tile"/g) ?? []).length).toBe(4);
    expect(html).toContain("Pipeline this quarter"); // the title is known on the server
  });

  // Under a strict CSP a style attribute is refused. ThemeProvider with a nonce: a <style nonce> scoped to its own
  // element (a stable attribute from useId) carries the variables. Without one: nothing on the server (the theme is
  // applied on mount).
  it("ThemeProvider with a nonce: the variables in a <style nonce> scoped to its element, no style attribute", async () => {
    const { KpiTiles, ThemeProvider } = await import("../../src/react/index.ts");
    const html = renderToString(React.createElement(ThemeProvider, { theme: { mode: "auto", primary: "#7c3aed", paper: "#fdf6e3" }, nonce: "abc123" },
      React.createElement(KpiTiles, { data: fixtures.default })));
    expect(html.match(/\sstyle="/g) ?? []).toEqual([]);
    const scope = /<div[^>]*\sdata-aui-theme="([^"]+)"/.exec(html);
    expect(scope, "the scope carries data-aui-theme").toBeTruthy();
    const id = scope![1]!.replace(/&quot;/g, '"').replace(/&amp;/g, "&");
    const style = /<style nonce="abc123">([^<]*)<\/style>/.exec(html);
    expect(style, "a <style nonce>").toBeTruthy();
    const rule = style![1]!.replace(/&quot;/g, '"').replace(/&amp;/g, "&");
    expect(rule.startsWith(`[data-aui-theme=${JSON.stringify(id)}]{`)).toBe(true);
    expect(rule).toContain("--aui-l-primary:#7c3aed;");
    expect(rule).toContain("--aui-l-paper:#fdf6e3;");
    expect(html).toContain('data-aui-mode="auto"');
    // Two providers on one page get two scopes.
    const two = renderToString(React.createElement(React.Fragment, null,
      React.createElement(ThemeProvider, { theme: { primary: "#111111" }, nonce: "n" }), React.createElement(ThemeProvider, { theme: { primary: "#222222" }, nonce: "n" })));
    const ids = [...two.matchAll(/data-aui-theme="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(2);
  });

  it("ThemeProvider with a nonce: the exact dark colors are in the server's rule too", async () => {
    const { ThemeProvider } = await import("../../src/react/index.ts");
    const html = renderToString(React.createElement(ThemeProvider, { theme: { mode: "auto", primary: "#7c3aed", dark: { primary: "#c4b5fd", paper: "#000000" } }, nonce: "abc123" }));
    for (const rule of ["--aui-l-primary:#7c3aed;", "--aui-d-primary:#c4b5fd;", "--aui-d-paper:#000000;"]) expect(html).toContain(rule);
  });

  it("ThemeProvider without a nonce: no style attribute and no <style> on the server", async () => {
    const { KpiTiles, ThemeProvider } = await import("../../src/react/index.ts");
    const html = renderToString(React.createElement(ThemeProvider, { theme: { primary: "#7c3aed", radius: 8 } },
      React.createElement(KpiTiles, { data: fixtures.default })));
    expect(html.match(/\sstyle="/g) ?? []).toEqual([]);
    expect(html).not.toContain("<style");
    expect(html).not.toContain("#7c3aed");
    expect(html).toContain('class="aui-theme"');
  });

  it("a theme value can't leave its rule: values with braces, semicolons or markup are dropped", async () => {
    const { ThemeProvider } = await import("../../src/react/index.ts");
    const html = renderToString(React.createElement(ThemeProvider, {
      theme: { primary: "red}body{display:none", paper: "#fff;--aui-x:1", fontFamily: "x</style><script>alert(1)</script>", text: "#121926" }, nonce: "n" }));
    expect(html).not.toContain("display:none");
    expect(html).not.toContain("--aui-x");
    expect(html).not.toContain("<script");
    expect(html).toContain("--aui-text:#121926;");
  });

  it("/react exports OnboardingCanvasCard (OnboardingCanvas.Card, for server components), and every other canvas's", async () => {
    const react = await import("../../src/react/index.ts");
    expect(react.OnboardingCanvasCard).toBe(react.OnboardingCanvas.Card);
    expect(react.CustomCanvasCard).toBe(react.CustomCanvas.Card);
    expect(react.CodeCanvasCard).toBe(react.CodeCanvas.Card);
    expect(react.ArticleCanvasCard).toBe(react.ArticleCanvas.Card);
  });

  // Under a strict CSP (style-src without 'unsafe-inline'): a style attribute in server HTML is refused, so the
  // skeletons size their bones with classes. Every component, its Card, every example (bad data included).
  it("no component's server HTML has a style attribute; every bone size class it uses exists in the CSS", async () => {
    const react = await import("../../src/react/index.ts");
    const css = readFileSync("src/primitives/primitives.css", "utf8");
    const comps = { KpiTiles: [react.KpiTiles], Confirm: [react.Confirm], OnboardingCanvas: [react.OnboardingCanvas, react.OnboardingCanvas.Card], Timeline: [react.Timeline], DataTable: [react.DataTable], RecordsList: [react.RecordsList], EntityCard: [react.EntityCard], JobProgress: [react.JobProgress], Chart: [react.Chart], FormApproval: [react.FormApproval], Wizard: [react.Wizard], FormCanvas: [react.FormCanvas, react.FormCanvas.Card], CustomCanvas: [react.CustomCanvas, react.CustomCanvas.Card], ReportCanvas: [react.ReportCanvas, react.ReportCanvas.Card], CodeCanvas: [react.CodeCanvas, react.CodeCanvas.Card], Comparison: [react.Comparison], AskUserQuestion: [react.AskUserQuestion], Picker: [react.Picker], Checklist: [react.Checklist], FileUpload: [react.FileUpload], TableCanvas: [react.TableCanvas, react.TableCanvas.Card], ArticleCanvas: [react.ArticleCanvas, react.ArticleCanvas.Card] } as const;
    let checked = 0;
    // React warns here about what it finds wrong in the drawing, an editable text with parts for one.
    const said = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const [name, Cs] of Object.entries(comps)) {
      for (const C of Cs) {
        for (const [kind, props] of Object.entries((examples as unknown as Record<string, Record<string, object>>)[name]!)) {
          const html = renderToString(React.createElement(C as unknown as React.FC<Record<string, unknown>>, { ...props, classNames: { title: "my-title" }, className: "my-root" }));
          expect(html, `${name} ${kind}`).toContain("aui-ssr");
          expect(html, `${name} ${kind}: the frame has a drawing in it`).not.toMatch(/data-ssr="\w+"[^>]*><\/div>/);
          expect(html.match(/\sstyle="/g) ?? [], `${name} ${kind}`).toEqual([]);
          for (const cls of new Set(html.match(/aui-bone--[a-z]+\d*/g) ?? [])) {
            if (cls === "aui-bone--round" || cls === "aui-bone--box") continue;
            expect(css, `${name} ${kind}: .${cls} is in primitives.css`).toContain(`.${cls} {`);
          }
          checked++;
        }
      }
    }
    expect(checked).toBe(5 + 5 + 5 + 5 + 6 + 5 * 2 + 5 + 5 + 5 + 5 + 8 + 7 + 6 * 2 + 5 * 2 + 5 * 2 + 5 * 2 + 5 * 2 + 5 + 5 + 5 * 2 + 5 * 2);
    expect(said.mock.calls.map((c) => c.join(" ").slice(0, 120))).toEqual([]);
    said.mockRestore();
  });

  it("OnboardingCanvas: a guide with no steps says so on the server; one that is still loading doesn't", async () => {
    const { OnboardingCanvas } = await import("../../src/react/index.ts");
    for (const C of [OnboardingCanvas, OnboardingCanvas.Card]) {
      const html = (props: object) => renderToString(React.createElement(C, props));
      expect(html({ data: { title: "Set up", steps: [] } })).toContain("Nothing to set up");
      expect(html({ data: { title: "Set up", steps: [] }, labels: { noSteps: "All quiet" } })).toContain("All quiet");
      for (const state of ["loading", { kind: "error" }, { kind: "empty" }]) expect(html({ state })).not.toContain("Nothing to set up");
    }
  });

  it("OnboardingCanvas sends its page and its small box (the stylesheet shows the one that fits); with a size set, only that one", async () => {
    const { OnboardingCanvas } = await import("../../src/react/index.ts");
    const sent = (size?: "auto" | "compact" | "full") => {
      const html = renderToString(React.createElement(OnboardingCanvas, { ...examples.OnboardingCanvas.default, size }));
      const sizes = [...html.matchAll(/data-ssr="(\w+)"/g)].map((m) => m[1]);
      return [sizes, html.includes("aui-onboarding__page"), html.includes("aui-onboarding__card")];
    };
    expect(sent()).toEqual([["full", "compact"], true, true]);
    expect(sent("auto")).toEqual([["full", "compact"], true, true]);
    expect(sent("full")).toEqual([["full"], true, false]);
    expect(sent("compact")).toEqual([["compact"], false, true]);
  });

  it("KpiTiles: a class says how long the numbers are, so the tiles per row are the live card's; each class has its rule", async () => {
    const { KpiTiles } = await import("../../src/react/index.ts");
    const { room } = await import("../../src/components/kpi-tiles/room.ts");
    const css = readFileSync("src/components/kpi-tiles/styles.css", "utf8");
    const grid = (value: number | string, locale?: string) => /class="aui-kpi__grid([^"]*)"/.exec(renderToString(React.createElement(KpiTiles, {
      data: { title: "T", metrics: [{ label: "A", value, format: { style: "currency", currency: "USD" } }] }, locale,
    })))![1];
    expect(grid(1284000)).toBe(""); // short: the layout of every card before it
    expect(grid("Not available this quarter")).toBe("");
    expect(grid(-12840000000)).toBe(` aui-kpi--n${room(["-$12,840,000,000"])}`);
    const french = room(["1\u202f284\u202f000\u202f000\u00a0$US"]);
    expect(french).not.toBe(room(["$1,284,000,000"]));
    expect(grid(1284000000, "fr-FR"), "the page's locale, not English").toBe(` aui-kpi--n${french}`);
    expect(grid(-12840000000, "de-DE")).toBe(` aui-kpi--n${room(["-12.840.000.000\u00a0$"])}`);
    for (const n of [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 99]) {
      expect(grid("1".repeat(n === 99 ? 40 : Math.floor((n + 0.25) / 0.97)))).toBe(` aui-kpi--n${n}`);
      expect(css).toContain(`.aui-kpi--n${n} { --n: ${n}; }`);
    }
  });

  it("Confirm with an answer: the server HTML is the line itself, nothing to press and nothing loading", async () => {
    const { Confirm } = await import("../../src/react/index.ts");
    const html = (props: object) => renderToString(React.createElement(Confirm, { ...examples.Confirm.default, className: "my-root", classNames: { doneTitle: "my-done" }, ...props }));
    const done = html({ answer: { confirmed: true } });
    expect(done).toContain('data-phase="done"');
    expect(done).toContain('data-state="ready"');
    expect(done).toContain("5 seats added");
    expect(done).toContain("aui-confirm__doneTitle my-done");
    expect(done).toContain('href="/settings/billing"');
    expect(done).toContain("my-root");
    const cancelled = html({ answer: { confirmed: false }, state: "loading" });
    expect(cancelled).toContain('data-phase="cancelled"');
    expect(cancelled).toContain("Cancelled. Your plan stays at 20 seats.");
    for (const h of [done, cancelled]) {
      expect(h).toContain("aui-ssr");
      expect(h).not.toMatch(/aui-bone|aria-busy|Add 5 seats|<button|aui-confirm__actions|\sstyle="/);
    }
    const bad = { ...examples.Confirm.default.data, done: { title: "Done", link: { label: "Go", href: "javascript:alert(1)" } } };
    expect(html({ data: bad, answer: { confirmed: true } })).not.toContain("javascript:");
    expect(html({ data: undefined, answer: { confirmed: true }, labels: { doneTitle: "All set" } })).toContain("All set");
    // The app's own words, where the data has none.
    const { cancelledText: _, ...plain } = examples.Confirm.default.data!;
    const own = html({ data: plain, answer: { confirmed: false }, labels: { cancelled: "Nothing was changed" } });
    expect(own).toContain("Nothing was changed");
    expect(own).not.toContain("Cancelled");
    expect(html({ answer: { confirmed: "yes" } })).toContain("aui-bone"); // not an answer: the card's skeleton
  });

  it("Confirm's numbers are in the server frame as bones of their own text, in the live row's markup, so it wraps where the card does", async () => {
    const { Confirm } = await import("../../src/react/index.ts");
    const values = (change: object, props: object = {}) => {
      const html = renderToString(React.createElement(Confirm, { data: { title: "T", changes: [{ field: "F", ...change }] }, size: "compact", ...props } as never));
      const inner = /aui-confirm__values[^"]*">(.*?)<\/span><\/li>/.exec(html.replace(/<svg.*?<\/svg>/g, "~"))![1]!;
      return inner.replace(/<span class="aui-sr">(.*?)<\/span>/g, "($1)").replace(/<span class="aui-bone aui-bone--text">(.*?)<\/span>/g, "[$1]").replace(/<(\w+)[^>]*>/g, "<$1>").replaceAll("<!-- -->", "");
    };
    const format = { style: "currency", currency: "USD" };
    expect(values({ from: 20, to: 1284000, format })).toBe("<del>(from )[$20]</del>~<ins>(to )[$1,284,000]</ins>");
    expect(values({ from: 20, to: 1284000 }, { locale: "de-DE" })).toBe("<del>(from )[20]</del>~<ins>(to )[1.284.000]</ins>");
    // A text is known on the server: it is there to read.
    expect(values({ from: "Reports" })).toBe("<del>(was )Reports</del><span>~Removed</span>");
    expect(values({ to: "EU" }, { labels: { added: "Fresh" } })).toBe("<span>~Fresh</span><ins>EU</ins>");
    expect(values({})).toBe("<del>(from )Not set</del>~<ins>(to )Not set</ins>");
  });

  it("the skeleton carries what the server knows as text, and the app's className and classNames", async () => {
    const { Confirm, OnboardingCanvas } = await import("../../src/react/index.ts");
    const confirm = renderToString(React.createElement(Confirm, { ...examples.Confirm.destructive, className: "my-root", classNames: { title: "my-title" } }));
    expect(confirm).toContain("Delete 3 automations");
    expect(confirm).toContain("Trial welcome sequence");
    expect(confirm).toContain("my-root");
    expect(confirm).toContain("aui-confirm__title my-title");
    expect(confirm).toContain("Type <code>delete</code> to confirm");
    const guide = renderToString(React.createElement(OnboardingCanvas, { ...examples.OnboardingCanvas.default, labels: { markDone: "Mark it done" } }));
    expect(guide).toContain("Connect your calendar");
    expect(guide).toContain("Sync Google or Outlook"); // the current step's detail
    expect(guide).not.toContain("Mark it done"); // the current step (calendar) is an auto step: no button
    expect(guide).toContain("Checks off by itself");
  });
});
