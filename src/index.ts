// @foldspace_npm/agentic-ui: every component, the primitives, applyTheme, validate and the types. No side effects on import.
export { KpiTiles } from "./components/kpi-tiles/index.ts";
export { Confirm } from "./components/confirm/index.ts";
export type { ConfirmChange, ConfirmData, ConfirmLabel, ConfirmPart, ConfirmProps, ConfirmResult } from "./components/confirm/index.ts";
export { OnboardingCanvas } from "./components/onboarding-canvas/index.ts";
export type { OnboardingCanvasCardProps, OnboardingCanvasData, OnboardingCanvasLabel, OnboardingCanvasPart, OnboardingCanvasProps, OnboardingStep } from "./components/onboarding-canvas/index.ts";
export type { KpiMetric, KpiTilesData, KpiTilesLabel, KpiTilesPart, KpiTilesProps } from "./components/kpi-tiles/index.ts";
export { EntityCard } from "./components/entity-card/index.ts";
export type { EntityCardData, EntityCardLabel, EntityCardPart, EntityCardProps, EntityField, EntityLink, EntityLinkClick } from "./components/entity-card/index.ts";
export { RecordsList } from "./components/records-list/index.ts";
export type { ListRecord, RecordsListData, RecordsListLabel, RecordsListPart, RecordsListProps } from "./components/records-list/index.ts";
export { DataTable } from "./components/data-table/index.ts";
export type { DataTableData, DataTableLabel, DataTablePart, DataTableProps, TableCell, TableColumn, TableLink } from "./components/data-table/index.ts";
export { Timeline } from "./components/timeline/index.ts";
export type { TimelineChange, TimelineData, TimelineEvent, TimelineKind, TimelineLabel, TimelinePart, TimelineProps } from "./components/timeline/index.ts";
export { JobProgress } from "./components/job-progress/index.ts";
export type { JobProgressData, JobProgressLabel, JobProgressPart, JobProgressProps, JobStatus, JobStep, JobStepStatus } from "./components/job-progress/index.ts";
export { Chart } from "./components/chart/index.ts";
export type { ChartData, ChartHeadline, ChartLabel, ChartPart, ChartProps, ChartSeries } from "./components/chart/index.ts";
export { FormApproval } from "./components/form-approval/index.ts";
export type { FormApprovalData, FormApprovalLabel, FormApprovalPart, FormApprovalProps, FormApprovalResult, FormField, FormOption, FormReceipt, FormValues } from "./components/form-approval/index.ts";
export { Wizard } from "./components/wizard/index.ts";
export type { WizardData, WizardField, WizardLabel, WizardOption, WizardPart, WizardProps, WizardReceipt, WizardResult, WizardStep, WizardValues } from "./components/wizard/index.ts";
export { FormCanvas } from "./components/form-canvas/index.ts";
export type { FormCanvasCardProps, FormCanvasData, FormCanvasField, FormCanvasLabel, FormCanvasOption, FormCanvasPart, FormCanvasProps, FormCanvasReceipt, FormCanvasResult, FormCanvasSection } from "./components/form-canvas/index.ts";
export { CustomCanvas } from "./components/custom-canvas/index.ts";
export type {
  CustomCanvasBlock, CustomCanvasButton, CustomCanvasCardProps, CustomCanvasData, CustomCanvasItem, CustomCanvasLabel, CustomCanvasPart, CustomCanvasProps, CustomCanvasStatus,
} from "./components/custom-canvas/index.ts";
export { ReportCanvas } from "./components/report-canvas/index.ts";
export type { ReportCanvasCardProps, ReportCanvasData, ReportCanvasLabel, ReportCanvasPart, ReportCanvasProps, ReportChart, ReportColumn, ReportInsight, ReportKpi, ReportRow, ReportSeries, ReportTable } from "./components/report-canvas/index.ts";
export { CodeCanvas } from "./components/code-canvas/index.ts";
export type {
  CodeCanvasCardProps, CodeCanvasData, CodeCanvasLabel, CodeCanvasPart, CodeCanvasProblem, CodeCanvasProps, CodeCanvasResult, CodeCanvasRun, CodeLanguage,
} from "./components/code-canvas/index.ts";
export { Comparison } from "./components/comparison/index.ts";
export type { CompareValue, ComparisonData, ComparisonItem, ComparisonLabel, ComparisonPart, ComparisonProps, ComparisonResult, ComparisonRow } from "./components/comparison/index.ts";
export { FileUpload } from "./components/file-upload/index.ts";
export type { FileUploadData, FileUploadLabel, FileUploadPart, FileUploadProps, FileUploadResult } from "./components/file-upload/index.ts";
export { Checklist } from "./components/checklist/index.ts";
export type { ChecklistData, ChecklistItem, ChecklistLabel, ChecklistPart, ChecklistProps, ChecklistResult, ChecklistValue } from "./components/checklist/index.ts";
export { AskUserQuestion } from "./components/ask-user-question/index.ts";
export type { AskAnswer, AskOption, AskQuestion, AskUserQuestionData, AskUserQuestionLabel, AskUserQuestionPart, AskUserQuestionProps, AskUserQuestionResult } from "./components/ask-user-question/index.ts";
export { Picker } from "./components/picker/index.ts";
export type { PickerData, PickerLabel, PickerOption, PickerPart, PickerProps, PickerResult } from "./components/picker/index.ts";
export { TableCanvas } from "./components/table-canvas/index.ts";
export type { TableCanvasCardProps, TableCanvasColumn, TableCanvasData, TableCanvasLabel, TableCanvasPart, TableCanvasProps, TableCanvasReceipt, TableCanvasResult, TableCanvasRow } from "./components/table-canvas/index.ts";
export { ArticleCanvas } from "./components/article-canvas/index.ts";
export type {
  ArticleCanvasBlock, ArticleCanvasBlockType, ArticleCanvasCardProps, ArticleCanvasData, ArticleCanvasLabel, ArticleCanvasPart, ArticleCanvasProps,
} from "./components/article-canvas/index.ts";
// The primitives every component is built from: functions returning DOM nodes. Import only what you use.
export {
  Avatar, Badge, Button, Card, Checkbox, Chip, EmptyState, ErrorState, Icon, IconButton, ProgressBar, Select, Skeleton,
  Sparkline, Spinner, Textarea, TextField, Toggle,
} from "./primitives/index.ts";
// The larger parts: each has its own words, states and styles.
export {
  BeforeAfter, CanvasCard, Combobox, DateRange, DownloadButton, FileDrop, Pager, Receipt, SearchField, ShowMore, Tabs, toCsv,
} from "./primitives/index.ts";
export type {
  BeforeAfterProps, CanvasCardProps, Change, ComboboxOption, ComboboxProps, CsvColumn, DateRangeProps, DateRangeValue, DownloadButtonProps,
  FileDropProps, FileRow, FilesFrom, PagerProps, ReceiptLink, ReceiptProps, ReceiptStatus, SearchFieldProps, ShowMoreProps, TabItem, TabsProps,
} from "./primitives/index.ts";
export type {
  ButtonProps, CardProps, CheckboxProps, ChipProps, EmptyStateProps, ErrorStateLabels, ErrorStateProps, FieldProps,
  IconButtonProps, ProgressBarProps, SelectProps, TextareaProps, TextFieldProps, ToggleProps, Tone,
} from "./primitives/index.ts";
// Several components in one action: the code decides the order, the agent hears once.
export { flow } from "./flow/index.ts";
export type { FlowProps, FlowResults, Step } from "./flow/index.ts";
export { applyTheme } from "./core/theme.ts";
export type { Mode, Theme } from "./core/theme.ts";
export { validate } from "./core/validate.ts";
export type { Issue } from "./core/validate.ts";
export type {
  BaseProps, CanvasRole, Component, ComponentDef, DataChangeDetail, EventDoc, FailedItem, FormatApi, Handle, IconName, LabelValue, NumberFormat,
  Outcome, RenderContext, ReportDoc, ScreenState, TrackDetail, TrackDoc, TrackExtra, ViewState, WebMcpTool,
} from "./core/types.ts";
