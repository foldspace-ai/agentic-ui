// React: a prop that is removed goes back to its default, for every prop of every component, like any React component.
// (In plain JS update() merges: a prop you leave out keeps its last value; tests/unit/agent-docs.test.ts.)
// Runs in React 18 and 19. The list of props comes from components.json, so a new prop without a case here fails.
import { readFileSync } from "node:fs";
import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Chart, Confirm, JobProgress, KpiTiles, OnboardingCanvas, OnboardingCanvasCard, ThemeProvider, FormApproval, Wizard, FormCanvas, FormCanvasCard, ReportCanvas, ReportCanvasCard, TableCanvas, TableCanvasCard } from "../../src/react/index.ts";
import { AskUserQuestion } from "../../src/react/index.ts";
import { Picker } from "../../src/react/index.ts";
import { Checklist, FileUpload } from "../../src/react/index.ts";
import { Comparison } from "../../src/react/index.ts";
import { Timeline } from "../../src/react/index.ts";
import { DataTable } from "../../src/react/index.ts";
import { RecordsList } from "../../src/react/index.ts";
import { EntityCard } from "../../src/react/index.ts";
import { CustomCanvas, CustomCanvasCard } from "../../src/react/index.ts";
import { CodeCanvas, CodeCanvasCard } from "../../src/react/index.ts";
import { ArticleCanvas, ArticleCanvasCard } from "../../src/react/index.ts";
import { fixtures } from "../../src/testing/index.ts";
import { click, tick } from "./helpers.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const e = React.createElement;
const json = JSON.parse(readFileSync("dist/components.json", "utf8"));
const spies = [vi.spyOn(console, "error"), vi.spyOn(console, "warn")];
const logs: string[] = [];
for (const s of spies) s.mockImplementation((...args: unknown[]) => { logs.push(args.map(String).join(" ")); });
afterEach(() => { logs.length = 0; document.body.innerHTML = ""; });

/** An element as text, for comparing two copies: ids numbered in order, attributes sorted, an emptied style attribute dropped. */
function shape(root: Element): string {
  const ids = [...root.querySelectorAll("[id]")].map((n) => n.id);
  const text = (n: Node): string => {
    if (n.nodeType !== 1) return n.textContent ?? "";
    const attrs = [...(n as Element).attributes].filter((x) => x.name !== "style" || x.value).map((x) => ` ${x.name}="${ids.reduce((v, id, i) => v.replaceAll(id, `#${i}`), x.value)}"`);
    return `<${n.nodeName}${attrs.sort().join("")}>${[...n.childNodes].map(text).join("")}</>`;
  };
  return text(root);
}

/** One React root: show(props) renders the component with exactly these props. */
function app(C: React.ComponentType<any>) {
  const el = document.body.appendChild(document.createElement("div"));
  const root = createRoot(el);
  return {
    el,
    show(props: object) { act(() => root.render(e(React.StrictMode, null, e(ThemeProvider, { theme: { motion: "none" } }, e(C, props))))); },
    html: () => shape(el.querySelector(".aui-host")!.firstElementChild!),
  };
}

const COMPONENTS = {
  KpiTiles: { C: KpiTiles, data: fixtures.KpiTiles.default.data, labels: { trend: "{label} over time" } },
  Confirm: { C: Confirm, data: fixtures.Confirm.default.data, labels: { changes: "All the changes", from: "before: " } },
  OnboardingCanvas: { C: OnboardingCanvas, data: fixtures.OnboardingCanvas.default.data, labels: { eyebrow: "Hello" } },
  EntityCard: { C: EntityCard, data: fixtures.EntityCard.default.data, labels: { tags: "Labels" } },
  RecordsList: { C: RecordsList, data: fixtures.RecordsList.default.data, labels: { showAll: "See {total} {noun}" } },
  DataTable: { C: DataTable, data: fixtures.DataTable.default.data, labels: { previous: "Back" } },
  Timeline: { C: Timeline, data: fixtures.Timeline.default.data, labels: { from: "before:" } },
  Comparison: { C: Comparison, data: fixtures.Comparison.default.data, labels: { onlyDifferences: "Just differences" } },
  AskUserQuestion: { C: AskUserQuestion, data: fixtures.AskUserQuestion.default.data, labels: { skip: "Not now" } },
  Picker: { C: Picker, data: fixtures.Picker.default.data, labels: { chooseOne: "Take one" } },
  Checklist: { C: Checklist, data: fixtures.Checklist.default.data, labels: { selectAll: "Every one" } },
  FileUpload: { C: FileUpload, data: fixtures.FileUpload.default.data, labels: { drop: "Put files here" } },
  "OnboardingCanvas.Card": { C: OnboardingCanvasCard, data: fixtures.OnboardingCanvas.default.data, labels: { progress: "{0} out of {1}" } },
  JobProgress: { C: JobProgress, data: fixtures.JobProgress.default.data, labels: { running: "On its way" } },
  Chart: { C: Chart, data: fixtures.Chart.default.data, labels: { legend: "Lines" } },
  FormApproval: { C: FormApproval, data: fixtures.FormApproval.default.data, labels: { suggested: "From the agent" } },
  Wizard: { C: Wizard, data: fixtures.Wizard.default.data, labels: { next: "Go on" } },
  FormCanvas: { C: FormCanvas, data: fixtures.FormCanvas.default.data, labels: { eyebrow: "Formular" } },
  "FormCanvas.Card": { C: FormCanvasCard, data: fixtures.FormCanvas.default.data, labels: { cardProgress: "{done} out of {total}" } },
  CustomCanvas: { C: CustomCanvas, data: fixtures.CustomCanvas.default.data, labels: { shared: "The agent has it" } },
  "CustomCanvas.Card": { C: CustomCanvasCard, data: fixtures.CustomCanvas.default.data, labels: { cardProgress: "{0} out of {1}" } },
  ReportCanvas: { C: ReportCanvas, data: fixtures.ReportCanvas.default.data, labels: { insights: "Findings" } },
  "ReportCanvas.Card": { C: ReportCanvasCard, data: fixtures.ReportCanvas.default.data, labels: { updated: "As of {when}" } },
  CodeCanvas: { C: CodeCanvas, data: fixtures.CodeCanvas.default.data, labels: { shared: "The agent has it" } },
  "CodeCanvas.Card": { C: CodeCanvasCard, data: fixtures.CodeCanvas.default.data, labels: { cardSubtitle: "{0}, {1}" } },
  TableCanvas: { C: TableCanvas, data: fixtures.TableCanvas.default.data, labels: { eyebrow: "Tabelle" } },
  "TableCanvas.Card": { C: TableCanvasCard, data: fixtures.TableCanvas.default.data, labels: { cardLine: "{count} to look at" } },
  ArticleCanvas: { C: ArticleCanvas, data: fixtures.ArticleCanvas.default.data, labels: { add: "One more paragraph" } },
  "ArticleCanvas.Card": { C: ArticleCanvasCard, data: fixtures.ArticleCanvas.default.data, labels: { readTime: "{0} minutes" } },
} as const;

/** A value of each prop that shows (labels: each component's own, above). */
const VALUES: Record<string, unknown> = {
  state: "loading",
  theme: { primary: "#ff0000", mode: "dark" },
  locale: "de-DE",
  dir: "rtl",
  size: "compact",
  classNames: { root: "my-root", card: "my-card" },
  className: "mine",
  testId: "mine",
  style: { marginTop: "7px" },
  stepHeight: "own",
  answer: { confirmed: true, approved: true, chosen: "team", selected: ["team"], answers: [{ header: "Period", selected: ["This month"] }], files: [{ id: "f1", name: "a.pdf" }] },
};

for (const [name, { C, data, labels }] of Object.entries(COMPONENTS)) {
  describe(`${name}: a removed prop goes back to its default`, () => {
    const values: Record<string, unknown> = { ...VALUES, labels };
    const props = Object.keys(json.components.find((c: any) => name.startsWith(c.name)).props.properties);

    it("every prop has a case here", () => {
      expect(props.filter((p) => !(p in values) && !["data", "defaultData", "redact", "webmcp"].includes(p))).toEqual([]);
    });

    for (const prop of props.filter((p) => p in values)) {
      it(prop, () => {
        const plain = app(C), changed = app(C);
        plain.show({ data });
        changed.show({ data, [prop]: values[prop] });
        expect(changed.html(), "the prop shows").not.toBe(plain.html());
        changed.show({ data });
        expect(changed.html()).toBe(plain.html());
        // And once more: the second render without it changes nothing either.
        changed.show({ data });
        expect(changed.html()).toBe(plain.html());
        expect(logs).toEqual([]);
      });
    }

    // A tool in the browser, where it has WebMCP: nothing of it is on the page.
    if (props.includes("webmcp")) it("webmcp", () => {
      const names = new Set<string>();
      const registerTool = ({ name }: { name: string }, { signal }: { signal: AbortSignal }) => { names.add(name); signal.addEventListener("abort", () => names.delete(name)); return Promise.resolve(); };
      Object.defineProperty(document, "modelContext", { value: Object.assign(new EventTarget(), { registerTool }), configurable: true });
      try {
        const changed = app(C);
        changed.show({ data, webmcp: false });
        expect(names.size).toBe(0);
        changed.show({ data });
        expect(names.size).toBe(1);
        expect(logs).toEqual([]);
      } finally { delete (document as any).modelContext; }
    });

    it("data: what the component shows without any", () => {
      const plain = app(C), changed = app(C);
      plain.show({});
      changed.show({ data });
      changed.show({});
      expect(changed.html()).toBe(plain.html());
    });

    it("every prop at once", () => {
      const plain = app(C), changed = app(C);
      plain.show({ data });
      changed.show({ data, ...Object.fromEntries(props.filter((p) => p in values).map((p) => [p, values[p]])) });
      changed.show({ data });
      expect(changed.html()).toBe(plain.html());
    });

    it("defaultData is read once, at mount: removing it keeps the component's own copy", () => {
      const a = app(C);
      a.show({ defaultData: data });
      const before = a.html();
      a.show({});
      expect(a.html()).toBe(before);
    });
  });
}

describe("removed callbacks and redact", () => {
  it("a removed label is the default word again", () => {
    const a = app(Confirm);
    const data = { title: "T", summary: "S" };
    a.show({ data, labels: { confirm: "Go on", cancel: "Never mind" } });
    expect(a.el.querySelector(".aui-confirm__actions")!.textContent).toBe("Never mindGo on");
    a.show({ data, labels: { confirm: "Go on" } });
    expect(a.el.querySelector(".aui-confirm__actions")!.textContent).toBe("CancelGo on");
    a.show({ data });
    expect(a.el.querySelector(".aui-confirm__actions")!.textContent).toBe("CancelConfirm");
  });

  it("onStepClick: not called any more, and the button it stood for goes too", () => {
    const a = app(OnboardingCanvas);
    const data = { title: "T", steps: [{ id: "a", title: "First", detail: "", done: false }], current: "a" };
    const onStepClick = vi.fn((): false => false);
    a.show({ data, size: "full", onStepClick });
    click(a.el.querySelector(".aui-onboarding__cta"));
    expect(onStepClick).toHaveBeenCalledTimes(1);
    a.show({ data, size: "full" });
    expect(a.el.querySelector(".aui-onboarding__cta")).toBeNull();
  });

  it("redact: a removed one changes and drops nothing", async () => {
    const a = app(Confirm);
    const onTrack = vi.fn();
    const data = { title: "T", summary: "S" };
    a.show({ data, onTrack, redact: () => null });
    await act(tick);
    expect(onTrack).not.toHaveBeenCalled();
    a.show({ data, onTrack });
    click(a.el.querySelector(".aui-confirm__confirm"));
    expect(onTrack.mock.calls.map(([d]) => d.event)).toEqual(["confirmed"]);
  });

  it("props that stay the same don't redraw the component", () => {
    const a = app(KpiTiles);
    const data = fixtures.KpiTiles.default.data;
    a.show({ data, state: "ready", className: "x" });
    a.show({ data });
    const root = a.el.querySelector(".aui-kpi")!;
    const writes = vi.spyOn(root, "setAttribute");
    a.show({ data });
    a.show({ data, state: undefined });
    expect(writes).not.toHaveBeenCalled();
  });
});
