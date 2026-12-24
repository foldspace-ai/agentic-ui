"use client";
// @foldspace_npm/agentic-ui/react: typed React components and ThemeProvider. StrictMode safe.
// On the server each component draws a frame of the live size (its data as bones, or its state); the real component mounts after hydration.
import { createContext, createElement, Fragment, useContext, useId, useRef, type ReactNode } from "react";
import { KpiTiles as KpiTilesComponent } from "../components/kpi-tiles/index.ts";
import { room } from "../components/kpi-tiles/room.ts";
import type { KpiMetric, KpiTilesData, KpiTilesProps } from "../components/kpi-tiles/types.ts";
import { Confirm as ConfirmComponent } from "../components/confirm/index.ts";
import type { ConfirmProps } from "../components/confirm/types.ts";
import { OnboardingCanvas as OnboardingCanvasComponent } from "../components/onboarding-canvas/index.ts";
import type { OnboardingCanvasCardProps, OnboardingCanvasProps } from "../components/onboarding-canvas/types.ts";
import { EntityCard as EntityCardComponent } from "../components/entity-card/index.ts";
import type { EntityCardProps } from "../components/entity-card/types.ts";
import { RecordsList as RecordsListComponent } from "../components/records-list/index.ts";
import type { RecordsListProps } from "../components/records-list/types.ts";
import { DataTable as DataTableComponent } from "../components/data-table/index.ts";
import type { DataTableProps } from "../components/data-table/types.ts";
import { Timeline as TimelineComponent } from "../components/timeline/index.ts";
import type { TimelineProps } from "../components/timeline/types.ts";
import { JobProgress as JobProgressComponent } from "../components/job-progress/index.ts";
import { Chart as ChartComponent } from "../components/chart/index.ts";
import { ReportCanvas as ReportCanvasComponent } from "../components/report-canvas/index.ts";
import type { JobProgressProps } from "../components/job-progress/types.ts";
import type { ChartProps } from "../components/chart/types.ts";
import { FormApproval as FormApprovalComponent } from "../components/form-approval/index.ts";
import type { FormApprovalProps } from "../components/form-approval/types.ts";
import { Wizard as WizardComponent } from "../components/wizard/index.ts";
import type { WizardProps } from "../components/wizard/types.ts";
import { FormCanvas as FormCanvasComponent } from "../components/form-canvas/index.ts";
import type { FormCanvasCardProps, FormCanvasProps } from "../components/form-canvas/types.ts";
import { CustomCanvas as CustomCanvasComponent } from "../components/custom-canvas/index.ts";
import { CodeCanvas as CodeCanvasComponent } from "../components/code-canvas/index.ts";
import type { CustomCanvasCardProps, CustomCanvasProps } from "../components/custom-canvas/types.ts";
import type { ReportCanvasCardProps, ReportCanvasProps } from "../components/report-canvas/types.ts";
import type { CodeCanvasCardProps, CodeCanvasProps } from "../components/code-canvas/types.ts";
import { Comparison as ComparisonComponent } from "../components/comparison/index.ts";
import type { ComparisonProps } from "../components/comparison/types.ts";
import { FileUpload as FileUploadComponent } from "../components/file-upload/index.ts";
import type { FileUploadProps } from "../components/file-upload/types.ts";
import { Checklist as ChecklistComponent } from "../components/checklist/index.ts";
import type { ChecklistProps } from "../components/checklist/types.ts";
import { AskUserQuestion as AskUserQuestionComponent } from "../components/ask-user-question/index.ts";
import type { AskUserQuestionProps } from "../components/ask-user-question/types.ts";
import { Picker as PickerComponent } from "../components/picker/index.ts";
import type { PickerProps } from "../components/picker/types.ts";
import { TableCanvas as TableCanvasComponent } from "../components/table-canvas/index.ts";
import type { TableCanvasCardProps, TableCanvasProps } from "../components/table-canvas/types.ts";
import { ArticleCanvas as ArticleCanvasComponent } from "../components/article-canvas/index.ts";
import type { ArticleCanvasCardProps, ArticleCanvasProps } from "../components/article-canvas/types.ts";
import { createFormat } from "../core/format.ts";
import { renderState } from "../core/state.ts";
import { themeVars, usableTheme, type Mode, type Theme } from "../core/theme.ts";
import { bone, boneClass, cardOf, createReactComponent, e, line, stateFrame, useClientLayoutEffect, withCard } from "./frame.ts";

export { createReactComponent } from "./frame.ts";

const ModeContext = createContext<Mode>("light");

export interface ThemeProviderProps {
  theme?: Theme;
  locale?: string;
  dir?: "ltr" | "rtl";
  className?: string;
  /**
   * Your Content-Security-Policy nonce. With it the theme is in the server HTML, as a `<style nonce>` scoped to this
   * provider, so the first paint is themed. Without it nothing is inline (a strict policy would refuse it) and the
   * theme goes on at mount: until then a server-rendered page shows the default theme.
   */
  nonce?: string;
  children?: ReactNode;
}

/**
 * A theme scope: a div with display: contents carrying the --aui-* variables, data-aui-mode, lang and dir.
 * The variables are never a style attribute (refused under a strict CSP): with `nonce` they are a `<style nonce>` rule
 * for this div (a stable data-aui-theme from useId); without it they are set through the CSSOM before the first paint
 * of a client render, and at hydration on a server-rendered page.
 */
export function ThemeProvider({ theme = {}, locale, dir, className, nonce, children }: ThemeProviderProps) {
  const inherited = useContext(ModeContext);
  // A value that would break out of its declaration (or the <style>) is dropped, with a warning in development.
  const { vars, attrs } = themeVars(usableTheme(theme, "ThemeProvider"), inherited);
  const id = useId();
  const scope = useRef<HTMLDivElement>(null);
  const applied = useRef<string[]>([]);
  const key = JSON.stringify(vars);

  useClientLayoutEffect(() => {
    const el = scope.current;
    if (!el) return;
    const next = nonce ? {} : vars;
    for (const name of applied.current) if (!(name in next)) el.style.removeProperty(name);
    for (const [name, value] of Object.entries(next)) el.style.setProperty(name, value);
    applied.current = Object.keys(next);
  }, [key, nonce]);

  const div = createElement("div", {
    ref: scope, className: className ? `aui-theme ${className}` : "aui-theme", lang: locale, dir, ...attrs,
    ...(nonce ? { "data-aui-theme": id } : {}),
  }, children);
  const rule = `[data-aui-theme=${JSON.stringify(id)}]{${Object.entries(vars).map(([n, v]) => `${n}:${v};`).join("")}}`;
  return createElement(ModeContext.Provider, { value: theme.mode ?? inherited },
    nonce ? createElement(Fragment, null, createElement("style", { nonce }, rule), div) : div);
}

/** Long numbers change how many tiles fit in a row: a class says how long they are (without a locale prop, in English). */
const longNumbers = (metrics: Partial<KpiMetric>[], locale = "en-US") => {
  const n = room(metrics.map(({ value: v, format }) => (typeof v === "number" ? createFormat(locale).number(v, format) : typeof v === "string" ? v : "")));
  return n < 10 ? "" : ` aui-kpi--n${n}`;
};
/** KpiTiles' tiles in the live tile's layout: label, value, the delta row and the sparkline only where the metric has them. */
const kpiTilesSkeleton = (metrics: Partial<KpiMetric>[], locale?: string) => e("div", { className: "aui-kpi__grid" + longNumbers(metrics, locale), "data-n": metrics.length, "data-live": "" }, metrics.map((m, i) =>
  e("div", { key: i, className: "aui-kpi__tile aui-sk-tile" },
    e("span", { className: "aui-kpi__label" }, line("55%", i)),
    e("span", { className: "aui-kpi__value" }, line("72%", i)),
    m.delta && typeof m.delta === "object" ? e("div", { className: "aui-kpi__row" }, bone("40%", "14px", i)) : null,
    Array.isArray(m.trend) && m.trend.length > 1
      ? e("span", { className: `aui-kpi__sparkline ${boneClass("", null, i, "")}` })
      : e("div", { className: "aui-kpi__nospark" }))));


// ---------- components ----------

export const KpiTiles = createReactComponent<KpiTilesProps>(KpiTilesComponent, (p) => {
  const d = (p.data ?? p.defaultData) as Partial<KpiTilesData> | undefined;
  const metrics: Partial<KpiMetric>[] = Array.isArray(d?.metrics) ? d.metrics.filter((m) => m && typeof m === "object" && typeof m.label === "string" && m.label !== "").slice(0, 6) : [];
  const footnote = typeof d?.footnote === "string" ? d.footnote : "";
  const link = d?.link && typeof d.link.label === "string" && typeof d.link.href === "string" ? d.link.label : "";
  return stateFrame(KpiTilesComponent, p, (ctx) => renderState({ ...ctx, view: "loading" }, {
    icon: typeof d?.icon === "string" && p.size !== "compact" ? d.icon : undefined,
    title: typeof d?.title === "string" ? d.title : undefined,
    subtitle: typeof d?.subtitle === "string" ? d.subtitle : undefined,
    skeleton: () => kpiTilesSkeleton(metrics, p.locale) as any,
    // The link's icon is only its room here: the arrow itself comes with the mount.
    footer: footnote || link
      ? e("footer", { className: "aui-kpi__footer", "aria-hidden": "true" }, e("span", { className: "aui-kpi__footnote" }, footnote),
        link ? e("span", { className: "aui-btn aui-btn--link aui-kpi__link" }, link, e("svg", { className: "aui-icon", width: 14, height: 14 })) : null) as any
      : undefined,
  }));
});

export const Confirm = /* @__PURE__ */ createReactComponent<ConfirmProps>(ConfirmComponent);

/**
 * OnboardingCanvas.Card under its own name: the small box for a chat that has none of its own. A Next.js server component imports this one
 * (it can't read .Card of a client component).
 */
export const OnboardingCanvasCard = /* @__PURE__ */ createReactComponent<OnboardingCanvasCardProps>(/* @__PURE__ */ cardOf(OnboardingCanvasComponent));

/** OnboardingCanvas, and OnboardingCanvas.Card (the small box for the chat, also exported as OnboardingCanvasCard). */
export const OnboardingCanvas = /* @__PURE__ */ withCard(
  /* @__PURE__ */ createReactComponent<OnboardingCanvasProps>(OnboardingCanvasComponent),
  OnboardingCanvasCard,
);

export const EntityCard = /* @__PURE__ */ createReactComponent<EntityCardProps>(EntityCardComponent);
export const RecordsList = /* @__PURE__ */ createReactComponent<RecordsListProps>(RecordsListComponent);
export const DataTable = /* @__PURE__ */ createReactComponent<DataTableProps>(DataTableComponent);
export const Timeline = /* @__PURE__ */ createReactComponent<TimelineProps>(TimelineComponent);
export const Comparison = /* @__PURE__ */ createReactComponent<ComparisonProps>(ComparisonComponent);
export const FileUpload = /* @__PURE__ */ createReactComponent<FileUploadProps>(FileUploadComponent);
export const Checklist = /* @__PURE__ */ createReactComponent<ChecklistProps>(ChecklistComponent);
export const AskUserQuestion = /* @__PURE__ */ createReactComponent<AskUserQuestionProps>(AskUserQuestionComponent);
export const Picker = /* @__PURE__ */ createReactComponent<PickerProps>(PickerComponent);

export const JobProgress = /* @__PURE__ */ createReactComponent<JobProgressProps>(JobProgressComponent);
export const Chart = /* @__PURE__ */ createReactComponent<ChartProps>(ChartComponent);

export const FormApproval = /* @__PURE__ */ createReactComponent<FormApprovalProps>(FormApprovalComponent);

export const Wizard = /* @__PURE__ */ createReactComponent<WizardProps>(WizardComponent);

/** FormCanvas.Card under its own name (for a Next.js server component, which can't read .Card of a client component). */
export const FormCanvasCard = /* @__PURE__ */ createReactComponent<FormCanvasCardProps>(/* @__PURE__ */ cardOf(FormCanvasComponent));

/** FormCanvas, and FormCanvas.Card. */
export const FormCanvas = /* @__PURE__ */ withCard(/* @__PURE__ */ createReactComponent<FormCanvasProps>(FormCanvasComponent), FormCanvasCard);

/** CustomCanvas.Card under its own name, for a Next.js server component. */
export const CustomCanvasCard = /* @__PURE__ */ createReactComponent<CustomCanvasCardProps>(/* @__PURE__ */ cardOf(CustomCanvasComponent));
/** CustomCanvas, and CustomCanvas.Card (the small box for the chat, also exported as CustomCanvasCard). */
export const CustomCanvas = /* @__PURE__ */ withCard(/* @__PURE__ */ createReactComponent<CustomCanvasProps>(CustomCanvasComponent), CustomCanvasCard);
/** CodeCanvas.Card under its own name, for a Next.js server component. */
export const CodeCanvasCard = /* @__PURE__ */ createReactComponent<CodeCanvasCardProps>(/* @__PURE__ */ cardOf(CodeCanvasComponent));
/** CodeCanvas, and CodeCanvas.Card (the small box for the chat, also exported as CodeCanvasCard). */
export const CodeCanvas = /* @__PURE__ */ withCard(/* @__PURE__ */ createReactComponent<CodeCanvasProps>(CodeCanvasComponent), CodeCanvasCard);
/** ArticleCanvas.Card under its own name, for a Next.js server component. */
export const ArticleCanvasCard = /* @__PURE__ */ createReactComponent<ArticleCanvasCardProps>(/* @__PURE__ */ cardOf(ArticleCanvasComponent));
/** ArticleCanvas, and ArticleCanvas.Card (the small box for the chat, also exported as ArticleCanvasCard). */
export const ArticleCanvas = /* @__PURE__ */ withCard(/* @__PURE__ */ createReactComponent<ArticleCanvasProps>(ArticleCanvasComponent), ArticleCanvasCard);
export type { CustomCanvasBlock, CustomCanvasCardProps, CustomCanvasData, CustomCanvasProps } from "../components/custom-canvas/types.ts";
export type { CodeCanvasCardProps, CodeCanvasData, CodeCanvasProps, CodeCanvasResult } from "../components/code-canvas/types.ts";
export type { ArticleCanvasBlock, ArticleCanvasCardProps, ArticleCanvasData, ArticleCanvasProps } from "../components/article-canvas/types.ts";

/** ReportCanvas.Card under its own name. A Next.js server component imports this one (it can't read .Card). */
export const ReportCanvasCard = /* @__PURE__ */ createReactComponent<ReportCanvasCardProps>(/* @__PURE__ */ cardOf(ReportCanvasComponent));

/** ReportCanvas, and ReportCanvas.Card (the small box for the chat, also exported as ReportCanvasCard). */
export const ReportCanvas = /* @__PURE__ */ withCard(/* @__PURE__ */ createReactComponent<ReportCanvasProps>(ReportCanvasComponent), ReportCanvasCard);

/** TableCanvas.Card under its own name (for a Next.js server component, which can't read .Card of a client component). */
export const TableCanvasCard = /* @__PURE__ */ createReactComponent<TableCanvasCardProps>(/* @__PURE__ */ cardOf(TableCanvasComponent));

/** TableCanvas, and TableCanvas.Card. */
export const TableCanvas = /* @__PURE__ */ withCard(/* @__PURE__ */ createReactComponent<TableCanvasProps>(TableCanvasComponent), TableCanvasCard);

export type { KpiTilesData, KpiTilesProps } from "../components/kpi-tiles/types.ts";
export type { ConfirmData, ConfirmProps, ConfirmResult } from "../components/confirm/types.ts";
export type { OnboardingCanvasCardProps, OnboardingCanvasData, OnboardingCanvasProps, OnboardingStep } from "../components/onboarding-canvas/types.ts";
export type { EntityCardData, EntityCardProps, EntityField, EntityLink, EntityLinkClick } from "../components/entity-card/types.ts";
export type { ListRecord, RecordsListData, RecordsListProps } from "../components/records-list/types.ts";
export type { DataTableData, DataTableProps, TableCell, TableColumn, TableLink } from "../components/data-table/types.ts";
export type { TimelineChange, TimelineData, TimelineEvent, TimelineKind, TimelineProps } from "../components/timeline/types.ts";
export type { JobProgressData, JobProgressProps } from "../components/job-progress/types.ts";
export type { ChartData, ChartProps } from "../components/chart/types.ts";
export type { FormApprovalData, FormApprovalProps, FormApprovalResult, FormField, FormValues } from "../components/form-approval/types.ts";
export type { WizardData, WizardProps, WizardResult, WizardStep, WizardValues } from "../components/wizard/types.ts";
export type { FormCanvasCardProps, FormCanvasData, FormCanvasProps, FormCanvasResult, FormCanvasSection } from "../components/form-canvas/types.ts";
export type { ReportCanvasCardProps, ReportCanvasData, ReportCanvasProps } from "../components/report-canvas/types.ts";
export type { CompareValue, ComparisonData, ComparisonItem, ComparisonProps, ComparisonResult, ComparisonRow } from "../components/comparison/types.ts";
export type { FileUploadData, FileUploadProps, FileUploadResult } from "../components/file-upload/types.ts";
export type { ChecklistData, ChecklistItem, ChecklistProps, ChecklistResult, ChecklistValue } from "../components/checklist/types.ts";
export type { AskAnswer, AskOption, AskQuestion, AskUserQuestionData, AskUserQuestionProps, AskUserQuestionResult } from "../components/ask-user-question/types.ts";
export type { PickerData, PickerOption, PickerProps, PickerResult } from "../components/picker/types.ts";
export type { TableCanvasCardProps, TableCanvasColumn, TableCanvasData, TableCanvasProps, TableCanvasResult, TableCanvasRow } from "../components/table-canvas/types.ts";
export type { Theme } from "../core/theme.ts";
