// Rule: no component depends on form submission. Agents often show components in an iframe with
// sandbox="allow-scripts" (no allow-forms), where the browser blocks form submission: a <form onsubmit> or a
// type="submit" button does nothing there. Main actions run on a click (and Enter in a field calls the same handler).
// The browser half of the rule: tests/e2e/sandbox.spec.ts.
import { readdirSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { Chart, Confirm, JobProgress, KpiTiles, OnboardingCanvas, FormApproval, Wizard, FormCanvas, ReportCanvas, TableCanvas } from "../../src/index.ts";
import { fixtures as kpi } from "../../src/components/kpi-tiles/fixtures.ts";
import { fixtures as confirm } from "../../src/components/confirm/fixtures.ts";
import { fixtures as onboarding } from "../../src/components/onboarding-canvas/fixtures.ts";
import { EntityCard } from "../../src/index.ts";
import { fixtures as entityCard } from "../../src/components/entity-card/fixtures.ts";
import { RecordsList } from "../../src/index.ts";
import { fixtures as recordsList } from "../../src/components/records-list/fixtures.ts";
import { DataTable } from "../../src/index.ts";
import { fixtures as dataTable } from "../../src/components/data-table/fixtures.ts";
import { Timeline } from "../../src/index.ts";
import { fixtures as timeline } from "../../src/components/timeline/fixtures.ts";
import { fixtures as job } from "../../src/components/job-progress/fixtures.ts";
import { fixtures as chart } from "../../src/components/chart/fixtures.ts";
import { fixtures as formApproval } from "../../src/components/form-approval/fixtures.ts";
import { fixtures as wizard } from "../../src/components/wizard/fixtures.ts";
import { fixtures as formCanvas } from "../../src/components/form-canvas/fixtures.ts";
import { CustomCanvas } from "../../src/index.ts";
import { CodeCanvas } from "../../src/index.ts";
import { fixtures as custom } from "../../src/components/custom-canvas/fixtures.ts";
import { fixtures as report } from "../../src/components/report-canvas/fixtures.ts";
import { fixtures as code } from "../../src/components/code-canvas/fixtures.ts";
import { Comparison } from "../../src/index.ts";
import { fixtures as comparison } from "../../src/components/comparison/fixtures.ts";
import { AskUserQuestion } from "../../src/index.ts";
import { fixtures as ask } from "../../src/components/ask-user-question/fixtures.ts";
import { Picker } from "../../src/index.ts";
import { fixtures as picker } from "../../src/components/picker/fixtures.ts";
import { fixtures as tableCanvas } from "../../src/components/table-canvas/fixtures.ts";
import { ArticleCanvas } from "../../src/index.ts";
import { fixtures as article } from "../../src/components/article-canvas/fixtures.ts";
import { Checklist, FileUpload } from "../../src/index.ts";
import { fixtures as checklist } from "../../src/components/checklist/fixtures.ts";
import { fixtures as fileUpload } from "../../src/components/file-upload/fixtures.ts";
import { tick } from "./helpers.ts";

const still = { theme: { motion: "none" as const } };
const host = () => document.body.appendChild(document.createElement("div"));
/** Every component, in each of its fixtures, by component directory. */
const CASES: Record<string, [string, (el: HTMLElement) => void][]> = {
  "kpi-tiles": Object.entries(kpi).map(([k, data]) => [`KpiTiles ${k}`, (el) => void KpiTiles.mount(el, { data, ...still })]),
  confirm: Object.entries(confirm).map(([k, data]) => [`Confirm ${k}`, (el) => void Confirm.mount(el, { data, ...still })]),
  "onboarding-canvas": Object.entries(onboarding).flatMap(([k, data]) => [
    [`OnboardingCanvas ${k}`, (el: HTMLElement) => void OnboardingCanvas.mount(el, { data, ...still })],
    [`OnboardingCanvas.Card ${k}`, (el: HTMLElement) => void OnboardingCanvas.Card.mount(el, { data, ...still })],
  ] as [string, (el: HTMLElement) => void][]),
  "entity-card": Object.entries(entityCard).map(([k, data]) => [`EntityCard ${k}`, (el) => void EntityCard.mount(el, { data, ...still })]),
  "records-list": Object.entries(recordsList).map(([k, data]) => [`RecordsList ${k}`, (el) => void RecordsList.mount(el, { data, ...still })]),
  "data-table": Object.entries(dataTable).map(([k, data]) => [`DataTable ${k}`, (el) => void DataTable.mount(el, { data, ...still })]),
  timeline: Object.entries(timeline).map(([k, data]) => [`Timeline ${k}`, (el) => void Timeline.mount(el, { data, ...still })]),
  "job-progress": Object.entries(job).map(([k, data]) => [`JobProgress ${k}`, (el) => void JobProgress.mount(el, { data, onCancel() {}, onRetryJob() {}, ...still })]),
  chart: Object.entries(chart).map(([k, data]) => [`Chart ${k}`, (el) => void Chart.mount(el, { data, ...still })]),
  "form-approval": Object.entries(formApproval).map(([k, data]) => [`FormApproval ${k}`, (el) => void FormApproval.mount(el, { data, ...still })]),
  "wizard": Object.entries(wizard).map(([k, data]) => [`Wizard ${k}`, (el) => void Wizard.mount(el, { data, ...still })]),
  "form-canvas": Object.entries(formCanvas).flatMap(([k, data]) => [
    [`FormCanvas ${k}`, (el: HTMLElement) => void FormCanvas.mount(el, { data, ...still })],
    [`FormCanvas.Card ${k}`, (el: HTMLElement) => void FormCanvas.Card.mount(el, { data, ...still })],
  ] as [string, (el: HTMLElement) => void][]),
  "custom-canvas": Object.entries(custom).flatMap(([k, data]) => [
    [`CustomCanvas ${k}`, (el: HTMLElement) => void CustomCanvas.mount(el, { data, ...still })],
    [`CustomCanvas.Card ${k}`, (el: HTMLElement) => void CustomCanvas.Card.mount(el, { data, ...still })],
  ] as [string, (el: HTMLElement) => void][]),
  "report-canvas": Object.entries(report).flatMap(([k, data]) => [
    [`ReportCanvas ${k}`, (el: HTMLElement) => void ReportCanvas.mount(el, { data, ...still })],
    [`ReportCanvas.Card ${k}`, (el: HTMLElement) => void ReportCanvas.Card.mount(el, { data, ...still })],
  ]),
  "code-canvas": Object.entries(code).flatMap(([k, data]) => [
    [`CodeCanvas ${k}`, (el: HTMLElement) => void CodeCanvas.mount(el, { data, onRun: () => ({ output: "ok" }), onSave() {}, ...still })],
    [`CodeCanvas.Card ${k}`, (el: HTMLElement) => void CodeCanvas.Card.mount(el, { data, ...still })],
  ] as [string, (el: HTMLElement) => void][]),
  comparison: Object.entries(comparison).map(([k, data]) => [`Comparison ${k}`, (el) => void Comparison.mount(el, { data, ...still })]),
  "ask-user-question": Object.entries(ask).map(([k, data]) => [`AskUserQuestion ${k}`, (el) => void AskUserQuestion.mount(el, { data, ...still })]),
  picker: Object.entries(picker).map(([k, data]) => [`Picker ${k}`, (el) => void Picker.mount(el, { data, ...still })]),
  checklist: Object.entries(checklist).map(([k, data]) => [`Checklist ${k}`, (el) => void Checklist.mount(el, { data, ...still })]),
  "file-upload": Object.entries(fileUpload).map(([k, data]) => [`FileUpload ${k}`, (el) => void FileUpload.mount(el, { data, onUpload: () => ({ id: "f" }), ...still })]),
  "table-canvas": Object.entries(tableCanvas).flatMap(([k, data]) => [
    [`TableCanvas ${k}`, (el: HTMLElement) => void TableCanvas.mount(el, { data, ...still })],
    [`TableCanvas.Card ${k}`, (el: HTMLElement) => void TableCanvas.Card.mount(el, { data, ...still })],
  ] as [string, (el: HTMLElement) => void][]),
  "article-canvas": Object.entries(article).flatMap(([k, data]) => [
    [`ArticleCanvas ${k}`, (el: HTMLElement) => void ArticleCanvas.mount(el, { data, onPublish() {}, ...still })],
    [`ArticleCanvas.Card ${k}`, (el: HTMLElement) => void ArticleCanvas.Card.mount(el, { data, ...still })],
  ] as [string, (el: HTMLElement) => void][]),
};

describe("no component depends on form submission", () => {
  it("every component directory is in this rule", () => {
    expect(readdirSync("src/components").sort()).toEqual(Object.keys(CASES).sort());
  });

  for (const [name, mount] of Object.values(CASES).flat()) {
    it(`${name}: no <form>, no submit button`, () => {
      const el = host();
      mount(el);
      expect(el.querySelectorAll("form, button[type=submit], input[type=submit], input[type=image]")).toHaveLength(0);
      // A <button> without a type is a submit button inside a form: every button says what it is.
      expect([...el.querySelectorAll("button")].filter((b) => b.getAttribute("type") !== "button")).toHaveLength(0);
    });
  }

  it("Confirm: Enter in the type-to-confirm field runs the confirm (once the word matches), like the button", async () => {
    const el = host();
    const onSubmit = vi.fn();
    Confirm.mount(el, { data: structuredClone(confirm.destructive), ...still, onSubmit });
    const input = el.querySelector<HTMLInputElement>(".aui-confirm__input")!;
    const enter = () => input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    enter();
    expect(onSubmit).not.toHaveBeenCalled(); // the word doesn't match yet
    input.value = "delete";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    enter();
    await tick();
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});
