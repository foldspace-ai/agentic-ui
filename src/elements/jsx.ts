// Typings for <aui-…> in React 19 JSX. Opt in (only if you use the web components inside React; React apps normally
// use @foldspace_npm/agentic-ui/react): add `import type {} from "@foldspace_npm/agentic-ui/elements/jsx"`.
import type { HTMLAttributes, DetailedHTMLProps } from "react";
import type { KpiTilesProps } from "../components/kpi-tiles/types.ts";
import type { ConfirmProps } from "../components/confirm/types.ts";
import type { OnboardingCanvasCardProps, OnboardingCanvasProps } from "../components/onboarding-canvas/types.ts";
import type { JobProgressProps } from "../components/job-progress/types.ts";
import type { ChartProps } from "../components/chart/types.ts";
import type { FormApprovalProps } from "../components/form-approval/types.ts";
import type { WizardProps } from "../components/wizard/types.ts";
import type { FormCanvasCardProps, FormCanvasProps } from "../components/form-canvas/types.ts";
import type { ReportCanvasCardProps, ReportCanvasProps } from "../components/report-canvas/types.ts";
import type { TableCanvasCardProps, TableCanvasProps } from "../components/table-canvas/types.ts";
import type { AuiChartElement, AuiConfirmElement, AuiJobProgressElement, AuiKpiTilesElement, AuiOnboardingCanvasCardElement, AuiOnboardingCanvasElement, AuiFormApprovalElement, AuiWizardElement, AuiFormCanvasCardElement, AuiFormCanvasElement, AuiReportCanvasCardElement, AuiReportCanvasElement, AuiTableCanvasCardElement, AuiTableCanvasElement } from "./index.ts";
import type { EntityCardProps } from "../components/entity-card/types.ts";
import type { AuiEntityCardElement } from "./index.ts";
import type { RecordsListProps } from "../components/records-list/types.ts";
import type { AuiRecordsListElement } from "./index.ts";
import type { DataTableProps } from "../components/data-table/types.ts";
import type { AuiDataTableElement } from "./index.ts";
import type { TimelineProps } from "../components/timeline/types.ts";
import type { AuiTimelineElement } from "./index.ts";
import type { CustomCanvasCardProps, CustomCanvasProps } from "../components/custom-canvas/types.ts";
import type { CodeCanvasCardProps, CodeCanvasProps } from "../components/code-canvas/types.ts";
import type { ArticleCanvasCardProps, ArticleCanvasProps } from "../components/article-canvas/types.ts";
import type { AuiArticleCanvasCardElement, AuiArticleCanvasElement } from "./index.ts";
import type { AuiCustomCanvasCardElement, AuiCustomCanvasElement } from "./index.ts";
import type { AuiCodeCanvasCardElement, AuiCodeCanvasElement } from "./index.ts";
import type { ComparisonProps } from "../components/comparison/types.ts";
import type { AuiComparisonElement } from "./index.ts";
import type { FileUploadProps } from "../components/file-upload/types.ts";
import type { AuiFileUploadElement } from "./index.ts";
import type { ChecklistProps } from "../components/checklist/types.ts";
import type { AuiChecklistElement } from "./index.ts";
import type { AskUserQuestionProps } from "../components/ask-user-question/types.ts";
import type { PickerProps } from "../components/picker/types.ts";
import type { AuiAskUserQuestionElement } from "./index.ts";
import type { AuiPickerElement } from "./index.ts";

/** Props of an <aui-…> element in JSX: the component's props (objects as properties) plus HTML attributes. */
export type AuiJsxProps<P, E> = DetailedHTMLProps<HTMLAttributes<E>, E> & Partial<Omit<P, "className" | "style" | `on${string}`>> & { class?: string };

declare module "react" {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      "aui-kpi-tiles": AuiJsxProps<KpiTilesProps, AuiKpiTilesElement>;
      "aui-confirm": AuiJsxProps<ConfirmProps, AuiConfirmElement>;
      "aui-onboarding-canvas": AuiJsxProps<OnboardingCanvasProps, AuiOnboardingCanvasElement>;
      "aui-onboarding-canvas-card": AuiJsxProps<OnboardingCanvasCardProps, AuiOnboardingCanvasCardElement>;
      "aui-file-upload": AuiJsxProps<FileUploadProps, AuiFileUploadElement>;
      "aui-checklist": AuiJsxProps<ChecklistProps, AuiChecklistElement>;
      "aui-ask-user-question": AuiJsxProps<AskUserQuestionProps, AuiAskUserQuestionElement>;
      "aui-picker": AuiJsxProps<PickerProps, AuiPickerElement>;
      "aui-comparison": AuiJsxProps<ComparisonProps, AuiComparisonElement>;
      "aui-timeline": AuiJsxProps<TimelineProps, AuiTimelineElement>;
      "aui-data-table": AuiJsxProps<DataTableProps, AuiDataTableElement>;
      "aui-records-list": AuiJsxProps<RecordsListProps, AuiRecordsListElement>;
      "aui-entity-card": AuiJsxProps<EntityCardProps, AuiEntityCardElement>;
      "aui-job-progress": AuiJsxProps<JobProgressProps, AuiJobProgressElement>;
      "aui-chart": AuiJsxProps<ChartProps, AuiChartElement>;
      "aui-form-approval": AuiJsxProps<FormApprovalProps, AuiFormApprovalElement>;
      "aui-wizard": AuiJsxProps<WizardProps, AuiWizardElement>;
      "aui-form-canvas": AuiJsxProps<FormCanvasProps, AuiFormCanvasElement>;
      "aui-form-canvas-card": AuiJsxProps<FormCanvasCardProps, AuiFormCanvasCardElement>;
      "aui-custom-canvas": AuiJsxProps<CustomCanvasProps, AuiCustomCanvasElement>;
      "aui-custom-canvas-card": AuiJsxProps<CustomCanvasCardProps, AuiCustomCanvasCardElement>;
      "aui-report-canvas": AuiJsxProps<ReportCanvasProps, AuiReportCanvasElement>;
      "aui-report-canvas-card": AuiJsxProps<ReportCanvasCardProps, AuiReportCanvasCardElement>;
      "aui-code-canvas": AuiJsxProps<CodeCanvasProps, AuiCodeCanvasElement>;
      "aui-code-canvas-card": AuiJsxProps<CodeCanvasCardProps, AuiCodeCanvasCardElement>;
      "aui-table-canvas": AuiJsxProps<TableCanvasProps, AuiTableCanvasElement>;
      "aui-table-canvas-card": AuiJsxProps<TableCanvasCardProps, AuiTableCanvasCardElement>;
      "aui-article-canvas": AuiJsxProps<ArticleCanvasProps, AuiArticleCanvasElement>;
      "aui-article-canvas-card": AuiJsxProps<ArticleCanvasCardProps, AuiArticleCanvasCardElement>;
    }
  }
}
