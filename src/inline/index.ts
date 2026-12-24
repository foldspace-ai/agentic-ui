// @foldspace_npm/agentic-ui/inline: everything in ".", for places a stylesheet can't load (a sandboxed frame, a single-file
// app). Each component adds the library's stylesheet to its root node (the document, or the shadow root it is in) the
// first time one mounts there; `nonce` goes on that <style>. Nothing happens on import. Everywhere else, use "." and
// the CSS file: it is cached, and the styles are there before the script.
import css from "agentic-ui:css";
import { addStylesheet, type StylesheetOptions } from "../core/stylesheet.ts";
import type { Component, Handle } from "../core/types.ts";
import { Confirm as CoreConfirm } from "../components/confirm/index.ts";
import { KpiTiles as CoreKpiTiles } from "../components/kpi-tiles/index.ts";
import { OnboardingCanvas as CoreOnboardingCanvas } from "../components/onboarding-canvas/index.ts";
import { EntityCard as CoreEntityCard } from "../components/entity-card/index.ts";
import { RecordsList as CoreRecordsList } from "../components/records-list/index.ts";
import { DataTable as CoreDataTable } from "../components/data-table/index.ts";
import { Timeline as CoreTimeline } from "../components/timeline/index.ts";
import { JobProgress as CoreJobProgress } from "../components/job-progress/index.ts";
import { Chart as CoreChart } from "../components/chart/index.ts";
import { ReportCanvas as CoreReportCanvas } from "../components/report-canvas/index.ts";
import { Comparison as CoreComparison } from "../components/comparison/index.ts";
import { FileUpload as CoreFileUpload } from "../components/file-upload/index.ts";
import { Checklist as CoreChecklist } from "../components/checklist/index.ts";
import { AskUserQuestion as CoreAskUserQuestion } from "../components/ask-user-question/index.ts";
import { Picker as CorePicker } from "../components/picker/index.ts";
import type { ConfirmProps } from "../components/confirm/index.ts";
import type { KpiTilesProps } from "../components/kpi-tiles/index.ts";
import type { OnboardingCanvasCardProps, OnboardingCanvasProps } from "../components/onboarding-canvas/index.ts";
import type { EntityCardProps } from "../components/entity-card/index.ts";
import type { RecordsListProps } from "../components/records-list/index.ts";
import type { DataTableProps } from "../components/data-table/index.ts";
import type { TimelineProps } from "../components/timeline/index.ts";
import type { JobProgressProps } from "../components/job-progress/index.ts";
import type { ChartProps } from "../components/chart/index.ts";
import { FormApproval as CoreFormApproval } from "../components/form-approval/index.ts";
import type { FormApprovalProps } from "../components/form-approval/index.ts";
import { Wizard as CoreWizard } from "../components/wizard/index.ts";
import type { WizardProps } from "../components/wizard/index.ts";
import { FormCanvas as CoreFormCanvas } from "../components/form-canvas/index.ts";
import type { FormCanvasCardProps, FormCanvasProps } from "../components/form-canvas/index.ts";
import { CustomCanvas as CoreCustomCanvas } from "../components/custom-canvas/index.ts";
import { CodeCanvas as CoreCodeCanvas } from "../components/code-canvas/index.ts";
import type { CustomCanvasCardProps, CustomCanvasProps } from "../components/custom-canvas/index.ts";
import type { ReportCanvasCardProps, ReportCanvasProps } from "../components/report-canvas/index.ts";
import type { CodeCanvasCardProps, CodeCanvasProps } from "../components/code-canvas/index.ts";
import type { ComparisonProps } from "../components/comparison/index.ts";
import type { FileUploadProps } from "../components/file-upload/index.ts";
import type { ChecklistProps } from "../components/checklist/index.ts";
import type { AskUserQuestionProps } from "../components/ask-user-question/index.ts";
import type { PickerProps } from "../components/picker/index.ts";
import { TableCanvas as CoreTableCanvas } from "../components/table-canvas/index.ts";
import type { TableCanvasCardProps, TableCanvasProps } from "../components/table-canvas/index.ts";
import { ArticleCanvas as CoreArticleCanvas } from "../components/article-canvas/index.ts";
import type { ArticleCanvasCardProps, ArticleCanvasProps } from "../components/article-canvas/index.ts";

export * from "../index.ts";
export type { StylesheetOptions } from "../core/stylesheet.ts";

/** Where a <style> for `el` belongs: its shadow root, or its document (also when `el` isn't attached yet). */
function rootOf(el: HTMLElement): Document | ShadowRoot {
  const root = el.getRootNode() as Document | ShadowRoot;
  return root.nodeType === 11 && (root as ShadowRoot).host ? root : el.ownerDocument;
}

/** The same component (and its Card); mount adds the stylesheet first, so the first paint is styled. */
function inline<P>(C: Component<P>): Component<P & StylesheetOptions> {
  return {
    ...(C as Component<any>),
    mount(el, { nonce, ...props }) {
      addStylesheet(rootOf(el), css, { nonce });
      return C.mount(el, props as P) as Handle<P & StylesheetOptions>;
    },
    ...(C.Card ? { Card: inline(C.Card) } : {}),
  };
}

// These stand in for the ones `export *` brings (a module's own export wins over a star export).
export const KpiTiles = /* @__PURE__ */ inline<KpiTilesProps>(CoreKpiTiles);
export const Confirm = /* @__PURE__ */ inline<ConfirmProps>(CoreConfirm);
export const OnboardingCanvas = /* @__PURE__ */ inline<OnboardingCanvasProps>(CoreOnboardingCanvas) as Omit<Component<OnboardingCanvasProps & StylesheetOptions>, "Card"> & { readonly Card: Component<OnboardingCanvasCardProps & StylesheetOptions> };
export const EntityCard = /* @__PURE__ */ inline<EntityCardProps>(CoreEntityCard);
export const RecordsList = /* @__PURE__ */ inline<RecordsListProps>(CoreRecordsList);
export const DataTable = /* @__PURE__ */ inline<DataTableProps>(CoreDataTable);
export const Timeline = /* @__PURE__ */ inline<TimelineProps>(CoreTimeline);
export const JobProgress = /* @__PURE__ */ inline<JobProgressProps>(CoreJobProgress);
export const Chart = /* @__PURE__ */ inline<ChartProps>(CoreChart);
export const FormApproval = /* @__PURE__ */ inline<FormApprovalProps>(CoreFormApproval);
export const Wizard = /* @__PURE__ */ inline<WizardProps>(CoreWizard);
export const FormCanvas = /* @__PURE__ */ inline<FormCanvasProps>(CoreFormCanvas) as Omit<Component<FormCanvasProps & StylesheetOptions>, "Card"> & { readonly Card: Component<FormCanvasCardProps & StylesheetOptions> };
export const CustomCanvas = /* @__PURE__ */ inline<CustomCanvasProps>(CoreCustomCanvas) as Omit<Component<CustomCanvasProps & StylesheetOptions>, "Card"> & { readonly Card: Component<CustomCanvasCardProps & StylesheetOptions> };
export const ReportCanvas = /* @__PURE__ */ inline<ReportCanvasProps>(CoreReportCanvas) as Omit<Component<ReportCanvasProps & StylesheetOptions>, "Card"> & { readonly Card: Component<ReportCanvasCardProps & StylesheetOptions> };
export const CodeCanvas = /* @__PURE__ */ inline<CodeCanvasProps>(CoreCodeCanvas) as Omit<Component<CodeCanvasProps & StylesheetOptions>, "Card"> & { readonly Card: Component<CodeCanvasCardProps & StylesheetOptions> };
export const Comparison = /* @__PURE__ */ inline<ComparisonProps>(CoreComparison);
export const FileUpload = /* @__PURE__ */ inline<FileUploadProps>(CoreFileUpload);
export const Checklist = /* @__PURE__ */ inline<ChecklistProps>(CoreChecklist);
export const AskUserQuestion = /* @__PURE__ */ inline<AskUserQuestionProps>(CoreAskUserQuestion);
export const Picker = /* @__PURE__ */ inline<PickerProps>(CorePicker);
export const TableCanvas = /* @__PURE__ */ inline<TableCanvasProps>(CoreTableCanvas) as Omit<Component<TableCanvasProps & StylesheetOptions>, "Card"> & { readonly Card: Component<TableCanvasCardProps & StylesheetOptions> };
export const ArticleCanvas = /* @__PURE__ */ inline<ArticleCanvasProps>(CoreArticleCanvas) as Omit<Component<ArticleCanvasProps & StylesheetOptions>, "Card"> & { readonly Card: Component<ArticleCanvasCardProps & StylesheetOptions> };
