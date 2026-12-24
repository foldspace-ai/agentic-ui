// Typings for <aui-…> in Vue templates (GlobalComponents). Opt in:
// add `import type {} from "@foldspace_npm/agentic-ui/elements/vue"` (or list it in tsconfig "types").
import type { DefineComponent } from "vue";
import type { KpiTilesProps } from "../components/kpi-tiles/types.ts";
import type { ConfirmProps } from "../components/confirm/types.ts";
import type { OnboardingCanvasCardProps, OnboardingCanvasProps } from "../components/onboarding-canvas/types.ts";
import type { EntityCardProps } from "../components/entity-card/types.ts";
import type { RecordsListProps } from "../components/records-list/types.ts";
import type { DataTableProps } from "../components/data-table/types.ts";
import type { TimelineProps } from "../components/timeline/types.ts";
import type { JobProgressProps } from "../components/job-progress/types.ts";
import type { ChartProps } from "../components/chart/types.ts";
import type { FormApprovalProps } from "../components/form-approval/types.ts";
import type { WizardProps } from "../components/wizard/types.ts";
import type { FormCanvasCardProps, FormCanvasProps } from "../components/form-canvas/types.ts";
import type { CustomCanvasCardProps, CustomCanvasProps } from "../components/custom-canvas/types.ts";
import type { ReportCanvasCardProps, ReportCanvasProps } from "../components/report-canvas/types.ts";
import type { CodeCanvasCardProps, CodeCanvasProps } from "../components/code-canvas/types.ts";
import type { ComparisonProps } from "../components/comparison/types.ts";
import type { FileUploadProps } from "../components/file-upload/types.ts";
import type { ChecklistProps } from "../components/checklist/types.ts";
import type { AskUserQuestionProps } from "../components/ask-user-question/types.ts";
import type { PickerProps } from "../components/picker/types.ts";
import type { TableCanvasCardProps, TableCanvasProps } from "../components/table-canvas/types.ts";
import type { ArticleCanvasCardProps, ArticleCanvasProps } from "../components/article-canvas/types.ts";

type AuiVueProps<P> = Partial<Omit<P, "className" | "style" | `on${string}`>>;

declare module "vue" {
  interface GlobalComponents {
    "aui-kpi-tiles": DefineComponent<AuiVueProps<KpiTilesProps>>;
    "aui-confirm": DefineComponent<AuiVueProps<ConfirmProps>>;
    "aui-onboarding-canvas": DefineComponent<AuiVueProps<OnboardingCanvasProps>>;
    "aui-onboarding-canvas-card": DefineComponent<AuiVueProps<OnboardingCanvasCardProps>>;
    "aui-file-upload": DefineComponent<AuiVueProps<FileUploadProps>>;
    "aui-checklist": DefineComponent<AuiVueProps<ChecklistProps>>;
    "aui-ask-user-question": DefineComponent<AuiVueProps<AskUserQuestionProps>>;
    "aui-picker": DefineComponent<AuiVueProps<PickerProps>>;
    "aui-comparison": DefineComponent<AuiVueProps<ComparisonProps>>;
    "aui-timeline": DefineComponent<AuiVueProps<TimelineProps>>;
    "aui-data-table": DefineComponent<AuiVueProps<DataTableProps>>;
    "aui-records-list": DefineComponent<AuiVueProps<RecordsListProps>>;
    "aui-entity-card": DefineComponent<AuiVueProps<EntityCardProps>>;
    "aui-job-progress": DefineComponent<AuiVueProps<JobProgressProps>>;
    "aui-chart": DefineComponent<AuiVueProps<ChartProps>>;
    "aui-form-approval": DefineComponent<AuiVueProps<FormApprovalProps>>;
    "aui-wizard": DefineComponent<AuiVueProps<WizardProps>>;
    "aui-form-canvas": DefineComponent<AuiVueProps<FormCanvasProps>>;
    "aui-form-canvas-card": DefineComponent<AuiVueProps<FormCanvasCardProps>>;
    "aui-custom-canvas": DefineComponent<AuiVueProps<CustomCanvasProps>>;
    "aui-custom-canvas-card": DefineComponent<AuiVueProps<CustomCanvasCardProps>>;
    "aui-report-canvas": DefineComponent<AuiVueProps<ReportCanvasProps>>;
    "aui-report-canvas-card": DefineComponent<AuiVueProps<ReportCanvasCardProps>>;
    "aui-code-canvas": DefineComponent<AuiVueProps<CodeCanvasProps>>;
    "aui-code-canvas-card": DefineComponent<AuiVueProps<CodeCanvasCardProps>>;
    "aui-table-canvas": DefineComponent<AuiVueProps<TableCanvasProps>>;
    "aui-table-canvas-card": DefineComponent<AuiVueProps<TableCanvasCardProps>>;
    "aui-article-canvas": DefineComponent<AuiVueProps<ArticleCanvasProps>>;
    "aui-article-canvas-card": DefineComponent<AuiVueProps<ArticleCanvasCardProps>>;
  }
}
