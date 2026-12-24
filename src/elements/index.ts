// @foldspace_npm/agentic-ui/elements: registers <aui-…> for every component. Importing this file is the side effect.
// One generic element per definition: properties = props (camelCase), JSON attributes (kebab-case), callbacks = DOM events.
import { kebab } from "../core/define.ts";
import { DEV, warn } from "../core/dev.ts";
import { KpiTiles } from "../components/kpi-tiles/index.ts";
import type { KpiTilesProps } from "../components/kpi-tiles/types.ts";
import { Confirm } from "../components/confirm/index.ts";
import type { ConfirmProps } from "../components/confirm/types.ts";
import { OnboardingCanvas } from "../components/onboarding-canvas/index.ts";
import type { OnboardingCanvasCardProps, OnboardingCanvasProps } from "../components/onboarding-canvas/types.ts";
import { EntityCard } from "../components/entity-card/index.ts";
import type { EntityCardProps } from "../components/entity-card/types.ts";
import { RecordsList } from "../components/records-list/index.ts";
import type { RecordsListProps } from "../components/records-list/types.ts";
import { DataTable } from "../components/data-table/index.ts";
import type { DataTableProps } from "../components/data-table/types.ts";
import { Timeline } from "../components/timeline/index.ts";
import type { TimelineProps } from "../components/timeline/types.ts";
import { JobProgress } from "../components/job-progress/index.ts";
import { Chart } from "../components/chart/index.ts";
import { ReportCanvas } from "../components/report-canvas/index.ts";
import type { JobProgressProps } from "../components/job-progress/types.ts";
import type { ChartProps } from "../components/chart/types.ts";
import { FormApproval } from "../components/form-approval/index.ts";
import type { FormApprovalProps } from "../components/form-approval/types.ts";
import { Wizard } from "../components/wizard/index.ts";
import type { WizardProps } from "../components/wizard/types.ts";
import { FormCanvas } from "../components/form-canvas/index.ts";
import type { FormCanvasCardProps, FormCanvasProps } from "../components/form-canvas/types.ts";
import { CustomCanvas } from "../components/custom-canvas/index.ts";
import { CodeCanvas } from "../components/code-canvas/index.ts";
import type { CustomCanvasCardProps, CustomCanvasProps } from "../components/custom-canvas/types.ts";
import type { ReportCanvasCardProps, ReportCanvasProps } from "../components/report-canvas/types.ts";
import type { CodeCanvasCardProps, CodeCanvasProps } from "../components/code-canvas/types.ts";
import { Comparison } from "../components/comparison/index.ts";
import type { ComparisonProps } from "../components/comparison/types.ts";
import { FileUpload } from "../components/file-upload/index.ts";
import type { FileUploadProps } from "../components/file-upload/types.ts";
import { Checklist } from "../components/checklist/index.ts";
import type { ChecklistProps } from "../components/checklist/types.ts";
import { AskUserQuestion } from "../components/ask-user-question/index.ts";
import type { AskUserQuestionProps } from "../components/ask-user-question/types.ts";
import { Picker } from "../components/picker/index.ts";
import type { PickerProps } from "../components/picker/types.ts";
import { TableCanvas } from "../components/table-canvas/index.ts";
import type { TableCanvasCardProps, TableCanvasProps } from "../components/table-canvas/types.ts";
import { ArticleCanvas } from "../components/article-canvas/index.ts";
import type { ArticleCanvasCardProps, ArticleCanvasProps } from "../components/article-canvas/types.ts";
import type { BaseProps, Component, Handle, ScreenState } from "../core/types.ts";

/** Replaced by the app's bundler; see dev.ts. Typed here, not from @types/node. */
declare const process: { env: Record<string, string | undefined> };

/** Every component that has a tag. */
export const components = [
  KpiTiles, Confirm, OnboardingCanvas, OnboardingCanvas.Card,
  EntityCard, RecordsList, DataTable, Timeline, Comparison, AskUserQuestion, Picker, Checklist, FileUpload,
  JobProgress, Chart, ReportCanvas, ReportCanvas.Card,
  FormApproval, Wizard, FormCanvas, FormCanvas.Card, TableCanvas, TableCanvas.Card,
  CustomCanvas, CustomCanvas.Card,
  CodeCanvas, CodeCanvas.Card,
  ArticleCanvas, ArticleCanvas.Card,
] as const;

/** Props the element exposes as properties. className and style stay the element's own (they style the host). */
const PROPS = ["data", "defaultData", "state", "labels", "theme", "locale", "dir", "size", "classNames", "testId", "redact"] as const;
/** Attributes read as JSON (other attributes are plain strings). */
const JSON_ATTRS = new Set(["data", "defaultData", "theme", "labels", "classNames"]);
const camel = (s: string) => s.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());

/** The element's API: its props as properties, plus update() and destroy() (the element is the handle). */
export type AuiElement<P> = HTMLElement & Partial<Omit<P, "className" | "style">> & {
  update(props: Partial<P>): void;
  /** What is on the screen now, and what the user did with it. undefined until the element is on the page. */
  screen(): ScreenState | undefined;
  destroy(): void;
  readonly props: Readonly<P>;
};
export type AuiKpiTilesElement = AuiElement<KpiTilesProps>;
export type AuiConfirmElement = AuiElement<ConfirmProps>;
export type AuiOnboardingCanvasElement = AuiElement<OnboardingCanvasProps>;
/** <aui-onboarding-canvas-card>: OnboardingCanvas.Card as its own tag. */
export type AuiOnboardingCanvasCardElement = AuiElement<OnboardingCanvasCardProps>;
export type AuiJobProgressElement = AuiElement<JobProgressProps>;
export type AuiChartElement = AuiElement<ChartProps>;
export type AuiFormApprovalElement = AuiElement<FormApprovalProps>;
export type AuiWizardElement = AuiElement<WizardProps>;
export type AuiFormCanvasElement = AuiElement<FormCanvasProps>;
/** <aui-form-canvas-card>: FormCanvas.Card as its own tag. */
export type AuiFormCanvasCardElement = AuiElement<FormCanvasCardProps>;
export type AuiCustomCanvasElement = AuiElement<CustomCanvasProps>;
/** <aui-custom-canvas-card>: CustomCanvas.Card as its own tag. */
export type AuiCustomCanvasCardElement = AuiElement<CustomCanvasCardProps>;
export type AuiReportCanvasElement = AuiElement<ReportCanvasProps>;
export type AuiReportCanvasCardElement = AuiElement<ReportCanvasCardProps>;
export type AuiCodeCanvasElement = AuiElement<CodeCanvasProps>;
/** <aui-code-canvas-card>: CodeCanvas.Card as its own tag. */
export type AuiCodeCanvasCardElement = AuiElement<CodeCanvasCardProps>;
export type AuiTableCanvasElement = AuiElement<TableCanvasProps>;
/** <aui-table-canvas-card>: TableCanvas.Card as its own tag. */
export type AuiTableCanvasCardElement = AuiElement<TableCanvasCardProps>;
export type AuiArticleCanvasElement = AuiElement<ArticleCanvasProps>;
/** <aui-article-canvas-card>: ArticleCanvas.Card as its own tag. */
export type AuiArticleCanvasCardElement = AuiElement<ArticleCanvasCardProps>;

export type AuiEntityCardElement = AuiElement<EntityCardProps>;
export type AuiRecordsListElement = AuiElement<RecordsListProps>;
export type AuiDataTableElement = AuiElement<DataTableProps>;
export type AuiTimelineElement = AuiElement<TimelineProps>;
export type AuiComparisonElement = AuiElement<ComparisonProps>;
export type AuiFileUploadElement = AuiElement<FileUploadProps>;
export type AuiChecklistElement = AuiElement<ChecklistProps>;
export type AuiAskUserQuestionElement = AuiElement<AskUserQuestionProps>;
export type AuiPickerElement = AuiElement<PickerProps>;
/** Builds the element class for a component. Only call where HTMLElement exists. */
export function createElementClass<P extends BaseProps<unknown>>(C: Component<P>): CustomElementConstructor {
  // dir is HTML's own attribute (read through [dir]); redact is a function: a property only.
  const own = C.def.props ?? []; // the component's own props (Confirm's answer): JSON attributes
  const props = [...PROPS, ...own];
  const attrs = props.filter((p) => p !== "dir" && p !== "redact").map(kebab);

  class Element extends HTMLElement {
    static get observedAttributes() { return attrs; }
    #props: Record<string, unknown> = {};
    #handle: Handle<P> | undefined;
    #pending = false;

    constructor() {
      super();
      // A property set before the element was defined sits on the instance and hides our accessor: move it over.
      for (const key of props) {
        if (Object.prototype.hasOwnProperty.call(this, key)) {
          this.#props[key] = (this as Record<string, unknown>)[key];
          delete (this as Record<string, unknown>)[key];
        }
      }
    }

    get props(): Readonly<P> { return (this.#handle?.props ?? this.#props) as P; }

    connectedCallback() {
      for (const name of attrs) if (this.hasAttribute(name)) this.#fromAttribute(name, this.getAttribute(name));
      if (!this.#handle) this.#handle = C.mount(this, this.#props as P);
    }

    disconnectedCallback() {
      // A move is a disconnect and a connect in the same task: wait one microtask before tearing down.
      if (this.#pending) return;
      this.#pending = true;
      queueMicrotask(() => {
        this.#pending = false;
        if (!this.isConnected) this.destroy();
      });
    }

    attributeChangedCallback(name: string, _old: string | null, value: string | null) {
      this.#fromAttribute(name, value);
    }

    update(next: Partial<P>) {
      Object.assign(this.#props, next);
      this.#handle?.update(next);
    }

    screen() { return this.#handle?.screen(); }

    destroy() {
      this.#handle?.destroy();
      this.#handle = undefined;
    }

    #fromAttribute(name: string, raw: string | null) {
      const key = camel(name);
      let value: unknown = raw ?? undefined;
      if (raw != null && (JSON_ATTRS.has(key) || (own.includes(key) && key !== "stepHeight") || (key === "state" && /^\s*\{/.test(raw)))) {
        try {
          value = raw === "" && key === "open" ? true : JSON.parse(raw); // `open` alone, as HTML writes a yes
        } catch {
          if (DEV) if (process.env.NODE_ENV !== "production") {
            warn(`<${C.tag}>: the ${name} attribute is not valid JSON; it is ignored.`);
          }
          return;
        }
      }
      if (this.#props[key] !== value) this.update({ [key]: value } as Partial<P>);
    }
  }

  for (const key of props) {
    Object.defineProperty(Element.prototype, key, {
      configurable: true, enumerable: true,
      get(this: Element) { return (this as unknown as { props: Record<string, unknown> }).props[key]; },
      set(this: Element & { update(p: object): void }, value: unknown) { this.update({ [key]: value }); },
    });
  }
  return Element;
}

/**
 * Registers every <aui-…> tag. Safe to call more than once and with two copies of the library on one page:
 * a tag that is already defined is skipped, with one warning for the whole call.
 */
export function defineElements(): void {
  if (typeof customElements === "undefined" || typeof HTMLElement === "undefined") return; // server: nothing to do
  const skipped: string[] = [];
  for (const C of components) {
    if (customElements.get(C.tag)) skipped.push(C.tag);
    else customElements.define(C.tag, createElementClass(C as Component<any>));
  }
  if (skipped.length) {
    console.warn(`[agentic-ui] ${skipped.join(", ")} already defined (agentic-ui is loaded twice?). This copy uses the existing elements.`);
  }
}

defineElements();

declare global {
  interface HTMLElementTagNameMap {
    "aui-kpi-tiles": AuiKpiTilesElement;
    "aui-confirm": AuiConfirmElement;
    "aui-onboarding-canvas": AuiOnboardingCanvasElement;
    "aui-onboarding-canvas-card": AuiOnboardingCanvasCardElement;
    "aui-file-upload": AuiFileUploadElement;
    "aui-checklist": AuiChecklistElement;
    "aui-ask-user-question": AuiAskUserQuestionElement;
    "aui-picker": AuiPickerElement;
    "aui-comparison": AuiComparisonElement;
    "aui-timeline": AuiTimelineElement;
    "aui-data-table": AuiDataTableElement;
    "aui-records-list": AuiRecordsListElement;
    "aui-entity-card": AuiEntityCardElement;
    "aui-job-progress": AuiJobProgressElement;
    "aui-chart": AuiChartElement;
    "aui-form-approval": AuiFormApprovalElement;
    "aui-wizard": AuiWizardElement;
    "aui-form-canvas": AuiFormCanvasElement;
    "aui-form-canvas-card": AuiFormCanvasCardElement;
    "aui-custom-canvas": AuiCustomCanvasElement;
    "aui-custom-canvas-card": AuiCustomCanvasCardElement;
    "aui-report-canvas": AuiReportCanvasElement;
    "aui-report-canvas-card": AuiReportCanvasCardElement;
    "aui-code-canvas": AuiCodeCanvasElement;
    "aui-code-canvas-card": AuiCodeCanvasCardElement;
    "aui-table-canvas": AuiTableCanvasElement;
    "aui-table-canvas-card": AuiTableCanvasCardElement;
    "aui-article-canvas": AuiArticleCanvasElement;
    "aui-article-canvas-card": AuiArticleCanvasCardElement;
  }
}
