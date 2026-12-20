import type { BaseProps, IconName, LabelValue, NumberFormat } from "../../core/types.ts";
import type { STATE_LABELS } from "../../core/state.ts";
import type { kpiLabels, kpiParts } from "./labels.ts";

/** One headline number. */
export interface KpiMetric {
  /** What is measured, e.g. "Open pipeline". A metric without a label is skipped. */
  label: string;
  /** The number (formatted with `format` in the reader's locale), or text shown as given. */
  value: number | string;
  /** How to format a number value. */
  format?: NumberFormat;
  /** Change in percent. good: false when up is bad (costs, churn); default: up is good. */
  delta?: {
    /** Percent, e.g. 12.4 or -2.1. */
    value: number;
    good?: boolean;
    /** What it is compared with, e.g. "vs Q3". */
    vs?: string;
  };
  /** Recent values, oldest first, for the sparkline (2 or more). */
  trend?: number[];
}

/** KpiTiles data: a card with 2–6 headline numbers, each with a trend. */
export interface KpiTilesData {
  /** The card's title, e.g. "Pipeline this quarter". */
  title: string;
  /** One line under the title, e.g. "Q4 · updated 2 min ago". */
  subtitle?: string;
  /** An icon before the title, where there is room (from 640 px). */
  icon?: IconName;
  /**
   * 2–6 tiles; with more, the card says how many there are.
   * @minItems 1
   * @maxItems 6
   */
  metrics: KpiMetric[];
  /** Small text in the footer. */
  footnote?: string;
  /** A link in the footer. Unsafe URLs (javascript:, …) are dropped. */
  link?: {
    label: string;
    /** @format safe-url */
    href: string;
  };
}

export type KpiTilesPart = (typeof kpiParts)[number] | "root" | "card";
export type KpiTilesLabel = keyof typeof kpiLabels | keyof typeof STATE_LABELS;

export interface KpiTilesProps extends BaseProps<KpiTilesData> {
  labels?: Partial<Record<KpiTilesLabel, LabelValue>>;
  classNames?: Partial<Record<KpiTilesPart, string>>;
  /** The footer link was clicked. Cancelable: return false (or preventDefault() on aui-link-click) to stay on the page. */
  onLinkClick?(detail: { href: string }): void | false;
}
