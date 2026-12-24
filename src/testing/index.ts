// @foldspace_npm/agentic-ui/testing: example props for every component, for your own tests, stories and fixtures.
// Each component has default, empty, error, loading and bad. They are plain JSON (no functions, so a server component
// or a snapshot can use them) and importing this file has no side effects.
//
//   import { fixtures } from "@foldspace_npm/agentic-ui/testing";
//   KpiTiles.mount(el, { ...fixtures.KpiTiles.loading, locale: "en-US", theme: { motion: "none" } });
import type { ViewState } from "../core/types.ts";
import type { ConfirmData } from "../components/confirm/types.ts";
import type { KpiTilesData } from "../components/kpi-tiles/types.ts";
import type { OnboardingCanvasData } from "../components/onboarding-canvas/types.ts";
import type { EntityCardData } from "../components/entity-card/types.ts";
import { fixtures as entityCard } from "../components/entity-card/fixtures.ts";
import type { RecordsListData } from "../components/records-list/types.ts";
import { fixtures as recordsList } from "../components/records-list/fixtures.ts";
import type { DataTableData } from "../components/data-table/types.ts";
import { fixtures as dataTable } from "../components/data-table/fixtures.ts";
import type { TimelineData } from "../components/timeline/types.ts";
import { fixtures as timeline } from "../components/timeline/fixtures.ts";
import type { JobProgressData } from "../components/job-progress/types.ts";
import type { ChartData } from "../components/chart/types.ts";
import type { ReportCanvasData } from "../components/report-canvas/types.ts";
import type { ComparisonData } from "../components/comparison/types.ts";
import { fixtures as comparison } from "../components/comparison/fixtures.ts";
import type { FileUploadData } from "../components/file-upload/types.ts";
import { fixtures as fileUpload } from "../components/file-upload/fixtures.ts";
import type { ChecklistData } from "../components/checklist/types.ts";
import { fixtures as checklist } from "../components/checklist/fixtures.ts";
import type { AskUserQuestionData } from "../components/ask-user-question/types.ts";
import { fixtures as askUserQuestion } from "../components/ask-user-question/fixtures.ts";
import type { PickerData } from "../components/picker/types.ts";
import { fixtures as picker } from "../components/picker/fixtures.ts";
import { fixtures as confirm } from "../components/confirm/fixtures.ts";
import { fixtures as kpi } from "../components/kpi-tiles/fixtures.ts";
import { fixtures as onboarding } from "../components/onboarding-canvas/fixtures.ts";
import { fixtures as job } from "../components/job-progress/fixtures.ts";
import { fixtures as chart } from "../components/chart/fixtures.ts";
import type { FormApprovalData } from "../components/form-approval/types.ts";
import { fixtures as formApproval } from "../components/form-approval/fixtures.ts";
import type { WizardData } from "../components/wizard/types.ts";
import { fixtures as wizard } from "../components/wizard/fixtures.ts";
import type { FormCanvasData } from "../components/form-canvas/types.ts";
import { fixtures as formCanvas } from "../components/form-canvas/fixtures.ts";
import type { CustomCanvasData } from "../components/custom-canvas/types.ts";
import type { CodeCanvasData } from "../components/code-canvas/types.ts";
import { fixtures as custom } from "../components/custom-canvas/fixtures.ts";
import { fixtures as report } from "../components/report-canvas/fixtures.ts";
import { fixtures as code } from "../components/code-canvas/fixtures.ts";
import type { TableCanvasData } from "../components/table-canvas/types.ts";
import { fixtures as tableCanvas } from "../components/table-canvas/fixtures.ts";
import type { ArticleCanvasData } from "../components/article-canvas/types.ts";
import { fixtures as article } from "../components/article-canvas/fixtures.ts";

/** One example: props to spread into the component (`data`, and `state` when it isn't "ready"). */
export interface Fixture<D> {
  data: D;
  state?: ViewState;
}

/** A component's examples. */
export interface Fixtures<D> {
  /** Typical data, ready. */
  default: Fixture<D>;
  /** The empty state (no action: add `state.action` with your own onClick if you test it). */
  empty: Fixture<D>;
  /** The error state (no retry: add `onRetry` or `state.retry` if you test it). */
  error: Fixture<D>;
  /** Loading, with the title already known. */
  loading: Fixture<D>;
  /**
   * Deliberately wrong data: wrong types, missing required fields, too many items, markup and a javascript: link in
   * the text. Typed as the component's data so you can pass it; validate() lists what's wrong. The component renders
   * it without throwing: the bad parts are skipped, lists are cut, text stays text and the unsafe link is dropped.
   */
  bad: Fixture<D>;
}

const SCRIPT = "<script>alert(1)</script>";
const JS_URL = "javascript:alert(1)";

export const kpiTilesFixtures: Fixtures<KpiTilesData> = {
  default: { data: kpi.default },
  empty: {
    data: { title: "Pipeline this quarter", metrics: [{ label: "Open pipeline", value: 0 }] },
    state: { kind: "empty", title: "No pipeline yet", text: "Deals show up here once your CRM is connected." },
  },
  error: {
    data: { title: "Pipeline this quarter", metrics: [{ label: "Open pipeline", value: 0 }] },
    state: { kind: "error", text: "The CRM didn't answer.", details: "HTTP 503 from the reports API" },
  },
  loading: { data: { title: "Pipeline this quarter", metrics: [{ label: "Open pipeline", value: 0 }] }, state: "loading" },
  bad: {
    data: {
      title: `Revenue ${SCRIPT}`,
      metrics: [
        { label: `<img src=x onerror=alert(1)>`, value: 1 },
        { label: "No value" },
        { label: 42, value: "not a label" },
        ...Array.from({ length: 50 }, (_, i) => ({ label: `Metric ${i + 1}`, value: i, trend: "up" })),
      ],
      link: { label: "Open", href: JS_URL },
    } as unknown as KpiTilesData,
  },
};

export const confirmFixtures: Fixtures<ConfirmData> & {
  /** A destructive change with type-to-confirm. */
  destructive: Fixture<ConfirmData>;
} = {
  default: { data: confirm.default },
  destructive: { data: confirm.destructive },
  empty: {
    data: { title: "Add 5 seats", summary: "Nothing to change." },
    state: { kind: "empty", title: "Nothing to confirm", text: "Your plan already has 25 seats." },
  },
  error: {
    data: { title: "Add 5 seats", summary: "Your plan goes from 20 to 25 seats." },
    state: { kind: "error", text: "Couldn't load the price.", details: "HTTP 502 from billing" },
  },
  loading: { data: { title: "Add 5 seats", summary: "", changes: [{ field: "Seats" }, { field: "Monthly price" }, { field: "Waiting for a seat" }] }, state: "loading" },
  bad: {
    data: {
      title: 404,
      summary: SCRIPT,
      changes: [{ from: 1, to: 2 }, { field: `<b>Seats</b>`, from: { nested: true }, to: 25 }, "not a row"],
      tone: "loud",
      done: { title: "Done", link: { label: "Open", href: JS_URL } },
    } as unknown as ConfirmData,
  },
};

/** The guide while its steps aren't known yet (the schema needs one step). */
const pending: OnboardingCanvasData = {
  title: "Set up your workspace",
  steps: [{ id: "profile", title: "Complete your profile", detail: "", done: false }],
  current: null,
};

export const onboardingCanvasFixtures: Fixtures<OnboardingCanvasData> = {
  default: { data: onboarding.default },
  empty: {
    data: pending,
    state: { kind: "empty", title: "Nothing to set up", text: "Your workspace is ready." },
  },
  error: {
    data: pending,
    state: { kind: "error", text: "Couldn't load your setup steps.", details: "HTTP 500 from the onboarding API" },
  },
  loading: { data: pending, state: "loading" },
  bad: {
    data: {
      title: SCRIPT,
      steps: [
        { id: "a", title: "Connect", detail: SCRIPT, done: "yes", cta: { label: "Open", href: JS_URL } },
        { title: "No id" },
        { id: "a", title: "Duplicate id" },
        ...Array.from({ length: 30 }, (_, i) => ({ id: `s${i}`, title: `Step ${i + 1}`, minutes: "two" })),
      ],
      current: 3,
    } as unknown as OnboardingCanvasData,
  },
};

/** A record whose fields aren't known yet. */
const record: EntityCardData = { kind: "Account", name: "Acme Logistics", fields: [] };

export const entityCardFixtures: Fixtures<EntityCardData> = {
  default: { data: entityCard.default },
  empty: {
    data: { kind: "Acme Freight", name: "Account search", fields: [] },
    state: { kind: "empty", title: "No account named Acme Freight", text: "Search by website or a contact's email to find it.", icon: "building" },
  },
  error: { data: record, state: { kind: "error", text: "Couldn't load this account.", details: "HTTP 503 from the CRM" } },
  loading: { data: record, state: "loading" },
  bad: {
    data: {
      name: SCRIPT,
      kind: 7,
      avatarUrl: JS_URL,
      status: { label: "<b>Active</b>", tone: "loud" },
      fields: [{ value: 1 }, { label: "Site", value: "acme.example", href: JS_URL }, "not a field", ...Array.from({ length: 10 }, (_, i) => ({ label: `F${i}`, value: i, meter: "half" }))],
      tags: ["ok", 4],
      links: [{ label: "Open", href: JS_URL }],
    } as unknown as EntityCardData,
  },
};

/** A list whose records aren't known yet. */
const deals: RecordsListData = { title: "Deals closing this month", subtitle: "Your pipeline · November", icon: "briefcase", records: [] };

export const recordsListFixtures: Fixtures<RecordsListData> = {
  default: { data: recordsList.default },
  empty: { data: deals, state: { kind: "empty", title: "No deals close this month", text: "Your open deals close later.", icon: "calendar" } },
  error: { data: deals, state: { kind: "error", text: "Couldn't load your deals.", details: "HTTP 504 from the CRM" } },
  loading: { data: deals, state: "loading" },
  bad: {
    data: {
      title: SCRIPT,
      total: "many",
      allHref: JS_URL,
      records: [
        { id: "1", title: "<b>Deal</b>", href: JS_URL, avatarUrl: JS_URL, value: { nested: true }, status: { label: "Open", tone: "loud" } },
        { id: "2" },
        "not a record",
        ...Array.from({ length: 20 }, () => ({ id: "same", title: "Same id", value: 5 })),
      ],
    } as unknown as RecordsListData,
  },
};

/** The columns are known, the rows aren't yet. */
const invoices: DataTableData = { ...dataTable.default, subtitle: undefined, rows: [] };

export const dataTableFixtures: Fixtures<DataTableData> = {
  default: { data: dataTable.default },
  empty: { data: invoices, state: { kind: "empty", title: "No unpaid invoices", text: "Every invoice you've sent is paid in full.", icon: "check" } },
  error: { data: invoices, state: { kind: "error", text: "Couldn't load your invoices.", details: "HTTP 503 from billing" } },
  loading: { data: invoices, state: "loading" },
  bad: {
    data: {
      title: SCRIPT,
      pageSize: -1,
      sortBy: "nope",
      link: { label: "All", href: JS_URL },
      columns: [{ id: "a", label: "<b>A</b>" }, { label: "no id" }, "not a column", { id: "n", label: "N", type: "number" }, { id: "s", label: "S", type: "status", tones: 3 }, ...Array.from({ length: 9 }, () => ({ id: "same", label: "Same id" }))],
      rows: [{ a: SCRIPT, n: "many", s: { nested: true } }, "not a row", ...Array.from({ length: 300 }, (_, i) => ({ a: "Row", n: i, s: "Open" }))],
    } as unknown as DataTableData,
  },
};

/** The record is known, its events aren't yet. */
const activity: TimelineData = { title: "EU rollout · Globex Retail", subtitle: "Deal activity", icon: "briefcase", events: [] };

export const timelineFixtures: Fixtures<TimelineData> = {
  default: { data: timeline.default },
  empty: { data: activity, state: { kind: "empty", title: "No activity yet", text: "Emails, calls, notes and stage changes show up here.", icon: "clock" } },
  error: { data: activity, state: { kind: "error", text: "Couldn't load the activity.", details: "HTTP 503 from the CRM" } },
  loading: { data: activity, state: "loading" },
  bad: {
    data: {
      title: SCRIPT,
      visible: -2,
      link: { label: "Open", href: JS_URL },
      events: [
        { id: "1", kind: "loud", actor: SCRIPT, actorAvatarUrl: JS_URL, action: "did <b>this</b>", at: "2026-11-20T12:00:00Z", detail: SCRIPT, changes: [{ field: "F" }, 3, { field: "F", to: SCRIPT }], link: { label: "Open", href: JS_URL } },
        { id: "2", kind: "comment", action: "no date" },
        "not an event",
        ...Array.from({ length: 150 }, () => ({ id: "same", kind: "system", action: "same id", at: "2026-11-19T12:00:00Z" })),
      ],
    } as unknown as TimelineData,
  },
};

/** The job while nothing is known about it yet. */
const starting: JobProgressData = { title: "Importing contacts", status: "running", done: 0, total: 0, steps: [] };

export const jobProgressFixtures: Fixtures<JobProgressData> & {
  /** Finished, with the link to the result. */
  done: Fixture<JobProgressData>;
  /** Finished, some items failed. */
  partial: Fixture<JobProgressData>;
  /** The job itself failed. */
  failed: Fixture<JobProgressData>;
} = {
  default: { data: job.default },
  done: { data: job.done },
  partial: { data: job.partial },
  failed: { data: job.failed },
  empty: { data: starting, state: { kind: "empty", title: "No import is running", text: "The last one finished yesterday." } },
  error: { data: starting, state: { kind: "error", text: "Couldn't reach the import.", details: "HTTP 503 from the jobs API" } },
  loading: { data: starting, state: "loading" },
  bad: {
    data: {
      title: SCRIPT,
      status: "paused",
      done: "half",
      total: -3,
      steps: [{ id: "a", label: "<b>Read</b>", status: "what" }, { label: "No id" }, { id: "a", label: "Duplicate id" }, "not a step", ...Array.from({ length: 60 }, (_, i) => ({ id: `s${i}`, label: `Step ${i + 1}`, status: "done", failed: "two" }))],
      startedAt: "soon",
      link: { label: "Open", href: JS_URL },
      reportHref: JS_URL,
    } as unknown as JobProgressData,
  },
};

/** The chart while its numbers aren't known. */
const unplotted: ChartData = { type: "line", title: "Revenue by month", subtitle: "Jan to Nov 2026", labels: [], series: [] };

export const chartFixtures: Fixtures<ChartData> & {
  /** Stacked bars. */
  stacked: Fixture<ChartData>;
  /** Parts of a whole. */
  donut: Fixture<ChartData>;
} = {
  default: { data: chart.default },
  stacked: { data: chart.stacked },
  donut: { data: chart.donut },
  empty: { data: unplotted, state: { kind: "empty", title: "No revenue yet", text: "The first paid invoice shows up here." } },
  error: { data: unplotted, state: { kind: "error", text: "Couldn't load the revenue.", details: "HTTP 503 from the metrics API" } },
  loading: { data: unplotted, state: "loading" },
  bad: {
    data: {
      type: "radar",
      title: SCRIPT,
      labels: ["Jan", 2, null, "<b>Apr</b>"],
      series: [{ name: "A", values: [1, "two", null] }, { values: [1] }, { name: "A", values: [9] }, "not a series", ...["B", "C", "D", "E"].map((name) => ({ name, values: [3, 1, 2, 4] }))],
      headline: { value: {}, delta: "up" },
      link: { label: "Open", href: JS_URL },
    } as unknown as ChartData,
  },
};

export const formApprovalFixtures: Fixtures<FormApprovalData> = {
  default: { data: formApproval.default },
  empty: {
    data: { title: "New deal", fields: [] },
    state: { kind: "empty", title: "Nothing to fill in", text: "This deal is already in your pipeline." },
  },
  error: {
    data: { title: "New deal", subtitle: "Acme Logistics", fields: [] },
    state: { kind: "error", title: "Couldn't load the deal form", text: "Your pipeline's stages and owners didn't load, so there's nothing to fill in yet. Nothing was saved.", details: "HTTP 503 from the pipeline API" },
  },
  loading: { data: { title: "New deal", subtitle: "Acme Logistics · from today's call", fields: [] }, state: "loading" },
  bad: {
    data: {
      title: { text: "New deal" },
      note: SCRIPT,
      fields: [
        { label: "No id" }, { id: "n", label: "<b>Amount</b>", type: "number", value: "lots" }, { id: "n", label: "Same id" }, "not a field",
        { id: "s", label: "Stage", type: "select", options: [{ label: "No value" }, 4], value: { nested: true } }, { id: "c", label: "Color", type: "color", rows: -2 },
        ...Array.from({ length: 30 }, (_, i) => ({ id: `f${i}`, label: `Field ${i + 1}` })),
      ],
      receipt: { link: { label: "Open", href: JS_URL } },
    } as unknown as FormApprovalData,
  },
};

/** The setup while its steps aren't known yet (the schema needs one step). */
const noSetup: WizardData = { title: "New webhook", subtitle: "Send workspace events to your own endpoint", icon: "link", steps: [{ id: "endpoint", title: "Endpoint", fields: [] }] };

export const wizardFixtures: Fixtures<WizardData> = {
  default: { data: wizard.default },
  empty: { data: noSetup, state: { kind: "empty", title: "Nothing to set up", text: "This workspace already sends every event." } },
  error: {
    data: noSetup,
    state: { kind: "error", title: "Couldn't load the webhook setup", text: "The list of events you can send didn't load, so there's nothing to set up yet. Nothing was created.", details: "HTTP 503 from the events API" },
  },
  loading: { data: noSetup, state: "loading" },
  bad: {
    data: {
      title: SCRIPT,
      steps: [
        { id: "a", title: "<b>One</b>", fields: [{ id: "x", label: "X", type: "choice", options: "none" }, { id: "x", label: "Same id" }, { label: "No id" }, { id: "p", label: "P", pattern: "(" }] },
        { title: "No id" }, "not a step", { id: "a", title: "Same id", fields: [] }, { id: "e", title: "Five", fields: [] },
      ],
      receipt: { link: { label: "Open", href: JS_URL } },
    } as unknown as WizardData,
  },
};

/** The form while its sections aren't known yet (the schema needs one). */
const noForm: FormCanvasData = { title: "New vendor onboarding", canvasTitle: "New vendor", sections: [{ id: "company", title: "Company", fields: [] }] };

export const formCanvasFixtures: Fixtures<FormCanvasData> = {
  default: { data: formCanvas.default },
  empty: { data: noForm, state: { kind: "empty", title: "Nothing to fill in", text: "This vendor already has everything procurement needs." } },
  error: {
    data: noForm,
    state: { kind: "error", title: "Couldn't load the form", text: "The vendor form didn't load, so there's nothing to fill in yet. Nothing was sent.", details: "HTTP 503 from the procurement API" },
  },
  loading: { data: noForm, state: "loading" },
  bad: {
    data: {
      title: SCRIPT,
      sections: [
        { id: "a", title: "<b>One</b>", fields: [{ id: "x", label: "X", type: "select", options: "none" }, { id: "x", label: "Same id" }, { label: "No id" }, { id: "m", label: "M", type: "email", prefix: 4 }] },
        { title: "No id" }, "not a section", { id: "a", title: "Same id", fields: [] },
      ],
      values: { x: 4, m: ["not a text"] },
      suggested: "all",
    } as unknown as FormCanvasData,
  },
};

/** The canvas while its blocks aren't known yet. */
const noBlocks: CustomCanvasData = { title: "Move the EU workspace to Frankfurt", blocks: [] };

export const customCanvasFixtures: Fixtures<CustomCanvasData> = {
  default: { data: custom.default },
  empty: { data: noBlocks, state: { kind: "empty", title: "Nothing to plan yet", text: "Pick a workspace and the agent drafts the plan." } },
  error: { data: noBlocks, state: { kind: "error", text: "Couldn't load the workspace settings.", details: "HTTP 500 from the workspace API" } },
  loading: { data: noBlocks, state: "loading" },
  bad: {
    data: {
      title: SCRIPT,
      status: "Draft",
      blocks: [
        { id: "a", type: "text", text: SCRIPT, editable: "yes" },
        { id: "a", type: "keyValue", items: [{ label: `<img src=x onerror=alert(1)>`, value: { nested: true } }, { id: "x" }, "not a row"] },
        { id: "b", type: "map" },
        ...Array.from({ length: 80 }, (_, i) => ({ id: `t${i}`, type: "callout", tone: "loud", text: JS_URL })),
      ],
      buttons: [{ label: "No id" }],
    } as unknown as CustomCanvasData,
  },
};

/** The report while its numbers aren't known. */
const unread: ReportCanvasData = { title: "Revenue, October 2026", period: "Oct 1 to Oct 31, 2026", kpis: [] };

/** ReportCanvas and ReportCanvas.Card. */
export const reportCanvasFixtures: Fixtures<ReportCanvasData> & {
  /** A bar chart with a comparison, two headline numbers, no table. */
  bars: Fixture<ReportCanvasData>;
} = {
  default: { data: report.default },
  bars: { data: report.bars },
  empty: { data: unread, state: { kind: "empty", title: "No numbers for October yet", text: "The report fills up after the first paid invoice." } },
  error: { data: unread, state: { kind: "error", text: "Couldn't load the report.", details: "HTTP 503 from the metrics API" } },
  loading: { data: unread, state: "loading" },
  bad: {
    data: {
      title: SCRIPT,
      summary: 42,
      kpis: [{ label: "No value" }, "not a number", { label: "A", value: 1, delta: { value: "up" }, trend: "flat" }, ...["B", "C", "D", "E"].map((label) => ({ label, value: "<b>2</b>" }))],
      chart: { type: "radar", title: 7, labels: "Jan", series: [{ name: "A" }] },
      table: { title: "Rows", rowLabel: null, columns: [{ label: "One", bar: true }, null], rows: [{ label: "a", values: [-1, 2, 3] }, { values: [1] }, { label: "b" }], limit: "all" },
      insights: [{ tone: "loud", title: SCRIPT }, { tone: "positive" }],
      link: { label: "Open", href: JS_URL },
    } as unknown as ReportCanvasData,
  },
};

/** The canvas while its code isn't known yet. */
const noCode: CodeCanvasData = { title: "Churned accounts last quarter", language: "sql", code: "" };

export const codeCanvasFixtures: Fixtures<CodeCanvasData> = {
  default: { data: code.default },
  empty: { data: noCode, state: { kind: "empty", title: "No saved query by that name", text: "Tell the agent what you want to see and it writes the query here." } },
  error: { data: noCode, state: { kind: "error", text: "The saved queries didn't answer.", details: "HTTP 503 from the reporting API" } },
  loading: { data: noCode, state: "loading" },
  bad: {
    data: { title: SCRIPT, intro: ["a"], language: "php", code: `${SCRIPT}\nSELECT '<img src=x onerror=alert(1)>\n${JS_URL}`, lastRun: { ok: false, at: "yesterday", error: SCRIPT } } as unknown as CodeCanvasData,
  },
};

/** The plans are known, what they include isn't yet. */
const plans: ComparisonData = { ...comparison.default, subtitle: undefined, recommended: undefined, rows: [] };

export const comparisonFixtures: Fixtures<ComparisonData> = {
  default: { data: comparison.default },
  empty: { data: plans, state: { kind: "empty", title: "No plans to compare", text: "You're on the only plan we offer in your region.", icon: "table" } },
  error: { data: plans, state: { kind: "error", text: "Couldn't load the plans.", details: "HTTP 503 from billing" } },
  loading: { data: plans, state: "loading" },
  bad: {
    data: {
      title: SCRIPT,
      selectable: "yes",
      recommended: { id: "a", reason: 5 },
      link: { label: "Open", href: JS_URL },
      items: [{ id: "a", name: "<b>A</b>", price: 12 }, { id: "a", name: "Same id" }, { name: "No id" }, "not an item", { id: "b" }, ...Array.from({ length: 6 }, (_, i) => ({ id: `x${i}`, name: "Extra" }))],
      rows: [
        { label: "Seats", values: { a: "5", b: { nested: true } }, better: "more" },
        { label: "Rating", kind: "rating", max: -1, values: { a: 4, b: "four" }, better: "higher" },
        { values: "none" },
        "not a row",
      ],
    } as unknown as ComparisonData,
  },
};

const noQuestions: AskUserQuestionData = { questions: [] };

export const askUserQuestionFixtures: Fixtures<AskUserQuestionData> = {
  default: { data: askUserQuestion.default },
  empty: { data: noQuestions, state: { kind: "empty", title: "Nothing left to ask", text: "The report already has a period, a split and a format.", icon: "check" } },
  error: { data: noQuestions, state: { kind: "error", title: "Couldn't load the questions", text: "Reload the chat to go on.", details: "HTTP 504 from the agent" } },
  loading: { data: noQuestions, state: "loading" },
  bad: {
    data: {
      questions: [
        { question: SCRIPT, header: { nested: true }, multiSelect: "yes", options: [{ label: "<b>A</b>", description: 12 }, "not an option", { label: 5 }, { label: "Same" }, { label: "Same" }] },
        "not a question",
        { question: "No options" },
        { options: [{ label: "No question" }] },
        ...Array.from({ length: 6 }, () => ({ question: "Again?", options: Array.from({ length: 9 }, (_, i) => ({ label: `Option ${i}` })) })),
      ],
    } as unknown as AskUserQuestionData,
  },
};

/** The question is known, the plans aren't yet. */
const choosePlan: PickerData = { ...picker.default, note: undefined, subtitle: undefined, options: [] };

export const pickerFixtures: Fixtures<PickerData> = {
  default: { data: picker.default },
  empty: { data: choosePlan, state: { kind: "empty", title: "No plans to switch to", text: "Your plan is set by your contract, so it can't be changed here.", icon: "doc" } },
  error: { data: choosePlan, state: { kind: "error", title: "Couldn't load the plans", text: "Billing didn't answer. Your plan is unchanged.", details: "HTTP 504 from billing" } },
  loading: { data: choosePlan, state: "loading" },
  bad: {
    data: {
      title: SCRIPT,
      note: 5,
      multiple: "yes",
      max: -2,
      selected: "a",
      options: [
        { id: "a", label: "<b>A</b>", avatar: JS_URL, meta: 12 },
        { id: "b", icon: "no such icon", badge: { nested: true } },
        { label: "No id" },
        "not an option",
        ...Array.from({ length: 20 }, () => ({ id: "same", label: "Same id" })),
      ],
    } as unknown as PickerData,
  },
};

/** The table while its rows aren't known yet. */
const noTable: TableCanvasData = { title: "Review imported contacts", canvasTitle: "Import contacts", columns: [{ id: "name", label: "Name" }], rows: [] };

export const tableCanvasFixtures: Fixtures<TableCanvasData> = {
  default: { data: tableCanvas.default },
  empty: { data: noTable, state: { kind: "empty", icon: "users", title: "No contacts in this file", text: "trade-show-leads.csv has a header row and nothing under it. Upload the export again with its rows." } },
  error: {
    data: noTable,
    state: { kind: "error", title: "Couldn't read the file", text: "trade-show-leads.csv didn't open, so there's nothing to review yet. Nothing was imported.", details: "Unexpected end of file at line 1" },
  },
  loading: { data: noTable, state: "loading" },
  bad: {
    data: {
      title: SCRIPT,
      columns: [{ id: "a", label: "<b>One</b>", type: "select", options: "none" }, { id: "a", label: "Same id" }, { label: "No id" }, { id: "m", label: "M", type: "email", width: "wide" }],
      rows: [{ id: "r", a: SCRIPT, m: 4 }, { id: "r", a: "Same id" }, { a: "No id" }, "not a row", { id: "o", a: { not: "a text" } }],
      selected: "all", skipped: [4], noun: "contact",
    } as unknown as TableCanvasData,
  },
};

/** The canvas while the agent writes the first draft, or when a saved one can't be read. */
const noArticle: ArticleCanvasData = { kind: "Help article", collection: "Help center / Reports", title: "Schedule a report", blocks: [] };

export const articleCanvasFixtures: Fixtures<ArticleCanvasData> = {
  default: { data: article.default },
  empty: { data: noArticle, state: { kind: "empty", title: "No article open", text: "Tell the agent what to write and the draft shows here." } },
  error: {
    data: noArticle,
    state: { kind: "error", title: "Couldn't open your article", text: "Your saved article didn't load. It's still saved, so nothing is lost.", details: "HTTP 500 from the help center" },
  },
  loading: { data: noArticle, state: "loading" },
  bad: {
    data: {
      kind: SCRIPT, icon: "nope", collection: `${SCRIPT} / x`, title: SCRIPT, subtitle: ["a"], author: 7, tags: [SCRIPT, null, 3],
      blocks: [
        { type: "p", text: `${SCRIPT} **bold [x](${JS_URL})** [y](data:text/html,x)` },
        { id: "a", type: "h9", text: "<img src=x onerror=alert(1)>" },
        { id: "a", type: "ul", items: [SCRIPT, null, `[z](${JS_URL})`] },
        null, "text", { id: "c", type: "callout", text: "**open *and `odd [marks](" }, { id: "d", type: "ol" },
      ],
      publishedAt: "yesterday", url: JS_URL,
    } as unknown as ArticleCanvasData,
  },
};

/** The question is known, the rows aren't yet. */
const addToOrder: ChecklistData = { ...checklist.default, items: [] };

export const checklistFixtures: Fixtures<ChecklistData> = {
  default: { data: checklist.default },
  empty: { data: addToOrder, state: { kind: "empty", title: "Nothing to add", text: "Every line of the invoice is in the order already.", icon: "list" } },
  error: { data: addToOrder, state: { kind: "error", title: "Couldn't read the invoice", text: "The file can't be opened. Send it again as a PDF.", details: "HTTP 422 from invoices" } },
  loading: { data: addToOrder, state: "loading" },
  bad: {
    data: {
      title: SCRIPT,
      min: "two", max: -1,
      value: { type: "number", label: 4, min: "a" },
      items: [
        { id: "a", label: "<b>A</b>", checked: "yes", value: { nested: true }, meta: 12 },
        { id: "b", disabled: true, reason: JS_URL }, { label: "No id" }, "not a row",
        ...Array.from({ length: 12 }, () => ({ id: "same", label: "Same id" })),
        ...Array.from({ length: 230 }, (_, i) => ({ id: `x${i}`, label: "Extra" })),
      ],
    } as unknown as ChecklistData,
  },
};

export const fileUploadFixtures: Fixtures<FileUploadData> = {
  default: { data: fileUpload.default },
  empty: { data: fileUpload.default, state: { kind: "empty", title: "No file is needed", text: "The report already has everything.", icon: "doc" } },
  error: { data: fileUpload.default, state: { kind: "error", title: "Files can't be added now", text: "The file store didn't answer.", details: "HTTP 503 from files" } },
  loading: { data: fileUpload.default, state: "loading" },
  bad: {
    data: {
      title: SCRIPT,
      note: { nested: true },
      accept: 12,
      maxSize: "a lot",
      maxFiles: -3,
      template: { label: "<b>Template</b>", href: JS_URL },
    } as unknown as FileUploadData,
  },
};

/** Every component's examples, by component name. */
export const fixtures = {
  KpiTiles: kpiTilesFixtures,
  Confirm: confirmFixtures,
  OnboardingCanvas: onboardingCanvasFixtures,
  EntityCard: entityCardFixtures,
  RecordsList: recordsListFixtures,
  DataTable: dataTableFixtures,
  Timeline: timelineFixtures,
  JobProgress: jobProgressFixtures,
  Chart: chartFixtures,
  FormApproval: formApprovalFixtures,
  Wizard: wizardFixtures,
  FormCanvas: formCanvasFixtures,
  CustomCanvas: customCanvasFixtures,
  ReportCanvas: reportCanvasFixtures,
  CodeCanvas: codeCanvasFixtures,
  Comparison: comparisonFixtures,
  AskUserQuestion: askUserQuestionFixtures,
  Picker: pickerFixtures,
  Checklist: checklistFixtures,
  FileUpload: fileUploadFixtures,
  TableCanvas: tableCanvasFixtures,
  ArticleCanvas: articleCanvasFixtures,
};

export { startTesting } from "./start.ts";
export type { TestCard, TestControl, TestingApi, TestingOptions, TestResult, TestSnapshot } from "./start.ts";
