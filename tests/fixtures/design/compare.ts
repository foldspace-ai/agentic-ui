// A component in a scope themed with --aui-* variables (theme.ts), for tests/e2e/design.spec.ts. ?c= picks the component,
// ?mode= the mode.
import {
  ArticleCanvas, Chart, CodeCanvas, Comparison, Confirm, CustomCanvas, DataTable, EntityCard, FormApproval, FormCanvas,
  JobProgress, KpiTiles, OnboardingCanvas, Picker, RecordsList, ReportCanvas, TableCanvas, Timeline, Wizard,
} from "../../../src/inline/index.ts";
import { fixtures } from "../../../src/testing/index.ts";
import { THEMES } from "./theme.ts";

const q = new URLSearchParams(location.search);
const c = q.get("c") ?? "kpi-tiles";
const mode = q.get("mode") === "dark" ? "dark" : "light";
const values = THEMES[mode];
document.body.dataset.mode = mode;
document.body.dataset.c = c;

const slot = document.getElementById("ours")!;
const host = slot.querySelector<HTMLElement>(".host")!;
for (const [k, v] of Object.entries(values)) slot.style.setProperty(`--aui-${k}`, v);
slot.setAttribute("data-aui-mode", mode);
const still = { theme: { motion: "none" as const } };
if (c === "kpi-tiles") KpiTiles.mount(host, { data: fixtures.KpiTiles.default.data, ...still });
else if (c === "confirm") Confirm.mount(host, { data: fixtures.Confirm.default.data, ...still });
else if (c === "entity-card") EntityCard.mount(host, { data: fixtures.EntityCard.default.data, ...still });
else if (c === "records-list") RecordsList.mount(host, { data: fixtures.RecordsList.default.data, ...still });
else if (c === "data-table") DataTable.mount(host, { data: fixtures.DataTable.default.data, ...still });
else if (c === "timeline") Timeline.mount(host, { data: fixtures.Timeline.default.data, ...still });
else if (c === "job-progress") JobProgress.mount(host, { data: fixtures.JobProgress.default.data, ...still });
else if (c === "chart") Chart.mount(host, { data: fixtures.Chart.default.data, ...still });
else if (c === "form-approval") FormApproval.mount(host, { data: fixtures.FormApproval.default.data, ...still });
else if (c === "wizard") Wizard.mount(host, { data: fixtures.Wizard.default.data, ...still });
else if (c === "form-canvas") FormCanvas.mount(host, { data: fixtures.FormCanvas.default.data, ...still });
else if (c === "custom-canvas") CustomCanvas.mount(host, { data: fixtures.CustomCanvas.default.data, ...still });
else if (c === "report-canvas") ReportCanvas.mount(host, { data: fixtures.ReportCanvas.default.data, ...still });
else if (c === "code-canvas") CodeCanvas.mount(host, { data: fixtures.CodeCanvas.default.data, onRun() {}, ...still });
else if (c === "comparison") Comparison.mount(host, { data: fixtures.Comparison.default.data, ...still });
else if (c === "picker") Picker.mount(host, { data: fixtures.Picker.default.data, ...still });
else if (c === "table-canvas") TableCanvas.mount(host, { data: fixtures.TableCanvas.default.data, ...still });
else if (c === "article-canvas") ArticleCanvas.mount(host, { data: fixtures.ArticleCanvas.default.data, onPublish() {}, ...still });
else OnboardingCanvas.mount(host, { data: fixtures.OnboardingCanvas.default.data, ...still });
Object.assign(window, { values, ready: true });
