// @vitest-environment node
// The snippet generator (scripts/gen-docs.mjs) writes the code of any example, not only of a component's default one:
// the site shows several per component, with other props than data. It works from components.json.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error: a plain .mjs script
import { dataJson, exampleSnippets } from "../../scripts/gen-docs.mjs";

const json = JSON.parse(readFileSync("dist/components.json", "utf8"));
const component = (name: string) => json.components.find((c: any) => c.name === name);
const codes = (name: string, props: object) => exampleSnippets(component(name), props, json.cdn) as Record<"scriptTag" | "jsMount" | "cdnImport" | "react", { lang: string; code: string }>;

describe("the snippets of an example", () => {
  it("with only data: the same four the docs have", () => {
    for (const c of json.components) expect(codes(c.name, { data: c.example.data }), c.name).toEqual(c.snippets);
  });

  it("another prop is in all four, the way each form takes it", () => {
    const s = codes("Confirm", { data: { title: "Add 5 seats", summary: "More seats." }, answer: { confirmed: true } });
    expect(s.scriptTag.code).toContain(`  confirm.answer = { confirmed: true };`);
    expect(s.jsMount.code).toContain(`  answer: { confirmed: true },`);
    expect(s.cdnImport.code).toContain(`    answer: { confirmed: true },`);
    expect(s.react.code).toContain(`        answer={{ confirmed: true }}`);
  });

  it("a text prop: a plain attribute in React, an expression when quotes would break it", () => {
    const data = { title: "Umsatz", metrics: [{ label: "Umsatz", value: 1 }] };
    expect(codes("KpiTiles", { data, locale: "de-DE" }).react.code).toContain(`        locale="de-DE"`);
    expect(codes("KpiTiles", { data, locale: "de-DE" }).jsMount.code).toContain(`  locale: "de-DE",`);
    expect(codes("KpiTiles", { data, className: `a"b` }).react.code).toContain(`        className={"a\\"b"}`);
  });

  it("a canvas keeps its own copy of the data in plain JavaScript, and React holds it in state", () => {
    const s = codes("OnboardingCanvas", { data: component("OnboardingCanvas").example.data, locale: "en-US" });
    expect(s.jsMount.code).toContain("  defaultData: {");
    expect(s.react.code).toContain("useState(initial)");
  });

  it("HTML: a callback the component looks for is set on the tag, once the tag is there; the others are listeners", () => {
    // What draws or does something only with its callback: a listener alone leaves the button out, or off.
    const set: Record<string, string[]> = {
      ArticleCanvas: ["onPublish"],
      CodeCanvas: ["onRun", "onSave", "onValidate"],
      CustomCanvas: ["onAction"],
      EntityCard: ["onLinkClick"],
      JobProgress: ["onCancel", "onRetryJob"],
      OnboardingCanvas: ["onStepClick"],
      RecordsList: ["onRecordClick", "onShowAll"],
      Timeline: ["onEventClick"],
    };
    for (const c of json.components) {
      const { code } = codes(c.name, { data: c.example.data }).scriptTag;
      const [listeners, update = ""] = code.split(`customElements.whenDefined("${c.tag}").then(() => `);
      const own = c.events.filter((e: any) => code.includes(`"${e.domEvent}"`) || code.includes(`${e.callback}:`));
      const inUpdate = own.filter((e: any) => update.includes(`    ${e.callback}: `)).map((e: any) => e.callback);
      expect(inUpdate.sort(), c.name).toEqual(set[c.name] ?? []);
      for (const e of own) expect(listeners!.includes(`addEventListener("${e.domEvent}"`), `${c.name} ${e.callback}`).toBe(!inUpdate.includes(e.callback));
      if (set[c.name]) expect(update, c.name).toMatch(/^\w+\.update\(\{\n/);
    }
  });

  it("what the app answers is in the code: returned from the callback, which HTML sets on the tag", () => {
    const { data } = component("Picker").example;
    const returns = { submit: { status: "partial", done: 1, total: 2, failed: [{ id: "a" }] }, retry: { status: "done" }, check: { status: "done" } };
    const s = exampleSnippets(component("Picker"), { data }, json.cdn, returns) as Record<string, { code: string }>;
    for (const form of ["react", "jsMount", "cdnImport", "scriptTag"]) {
      const code = s[form]!.code.replace(/\s+/g, " ");
      expect(code, form).toContain(`(detail) => { console.log("submit", detail); return detail.retry ? { status: "done" } : { status: "partial", done: 1, total: 2, failed: [{ id: "a" }] }; }`);
      expect(code, form).toContain(`(detail) => { console.log("check", detail); return { status: "done" }; }`);
    }
    // Rows that fail, whatever the user ticks: worked out from what was sent.
    const { data: rows } = component("Checklist").example, fails = [{ id: "a", label: "A", reason: "Busy" }];
    const list = exampleSnippets(component("Checklist"), { data: rows }, json.cdn, { fails }) as Record<string, { code: string }>;
    for (const form of ["react", "jsMount", "cdnImport", "scriptTag"]) {
      expect(list[form]!.code.replace(/\s+/g, " "), form).toContain(`const failed = [{ id: "a", label: "A", reason: "Busy" }].filter((row) => detail.selected.includes(row.id)); `
        + `if (detail.retry || !failed.length) return { status: "done" }; return { status: "partial", done: detail.selected.length - failed.length, total: detail.selected.length, failed }; }`);
    }
    const [listeners, update] = s.scriptTag!.code.split("whenDefined") as [string, string];
    expect(listeners).not.toMatch(/aui-submit|aui-check/);
    expect(listeners).toContain(`addEventListener("aui-cancel"`);
    expect(update).toContain("onSubmit: ");
    expect(update).toContain("onCheck: ");
  });

  it("markup in the data can't close the script it is in", () => {
    const s = codes("Confirm", { data: { title: "</script>", summary: "x" }, className: "</script>" });
    expect(s.scriptTag.code.match(/<\/script>/g)).toHaveLength(2); // the library's tag and the snippet's own
  });

  it("the data as the agent sends it is JSON", () => {
    const { data } = component("KpiTiles").example;
    expect(JSON.parse(dataJson(data))).toEqual(data);
  });
});
