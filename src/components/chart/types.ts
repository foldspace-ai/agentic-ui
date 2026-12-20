import type { BaseProps, IconName, LabelValue, NumberFormat } from "../../core/types.ts";
import type { STATE_LABELS } from "../../core/state.ts";
import type { chartLabels, chartParts } from "./labels.ts";

/** One line, one set of bars, or a donut's values. */
export interface ChartSeries {
  /** The legend and readout name, e.g. "2026" or "Organic". Unique; a series without a name is skipped. */
  name: string;
  /** One value per label, in the same order. null where there is none: a gap, not a 0. */
  values: (number | null)[];
  /** A comparison series (last year, last period, a target): muted and dashed, never stacked. At most one. */
  compare?: boolean;
}

/** The number above the chart, with its change. */
export interface ChartHeadline {
  /** The big number. Default: the last period's value (summed when stacked), or a donut's total. */
  value?: number | string;
  /** What the number is, e.g. "Revenue in November". Default: the last label, or "Total" on a donut. */
  label?: string;
  /** Change in percent, e.g. 12.4 or -2.1. Default: the last period against the compare series, or the period before. */
  delta?: number;
  /** false when up is bad (costs, churn). Default: up is good. */
  good?: boolean;
  /** What the change is against, e.g. "vs Nov 2025". */
  vs?: string;
}

/** Chart data: a card with one chart (a trend, amounts per period, or how a whole splits up). */
export interface ChartData {
  /** line: a trend over time. bar: amounts per period or category. donut: parts of one whole. */
  type: "line" | "bar" | "donut";
  /** The card's title, e.g. "Revenue by month". */
  title: string;
  /** One line under the title, e.g. "Jan to Nov 2026 · all plans". */
  subtitle?: string;
  /** An icon before the title, where there is room (from 640 px). */
  icon?: IconName;
  /**
   * The x-axis labels, oldest first. On a donut, the slice names. With more than 366, the card says how many aren't drawn.
   * @maxItems 366
   */
  labels: string[];
  /**
   * 1–3 series plus one compare series; with more, the card says how many aren't drawn. A donut draws its first series, up to 5 slices (with more than 5,
   * the fifth on become "Other").
   * @maxItems 4
   */
  series: ChartSeries[];
  /** Bars only: stack the series instead of grouping them. Values should be 0 or more. */
  stacked?: boolean;
  /** How the axis, the readout and the headline format values. */
  format?: NumberFormat;
  /** The number above the chart, with its change. */
  headline?: ChartHeadline;
  /** Small text in the footer, e.g. "Excludes refunds". */
  footnote?: string;
  /** A link in the footer. Unsafe URLs (javascript:, …) are dropped. */
  link?: {
    label: string;
    /** @format safe-url */
    href: string;
  };
}

export type ChartPart = (typeof chartParts)[number] | "root" | "card";
export type ChartLabel = keyof typeof chartLabels | keyof typeof STATE_LABELS;

export interface ChartProps extends BaseProps<ChartData> {
  labels?: Partial<Record<ChartLabel, LabelValue>>;
  classNames?: Partial<Record<ChartPart, string>>;
  /** The footer link was clicked. Cancelable: return false (or preventDefault() on aui-link-click) to stay on the page. */
  onLinkClick?(detail: { href: string }): void | false;
}
