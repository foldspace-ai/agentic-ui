import type { OpensCanvas } from "../../primitives/CanvasCard.ts";
import type { BaseProps, LabelValue, NumberFormat } from "../../core/types.ts";
import type { STATE_LABELS } from "../../core/state.ts";
import type { reportLabels, reportParts } from "./labels.ts";

/** A headline number, with its change and its recent values. */
export interface ReportKpi {
  /** What it measures, e.g. "New customers". A number without a label or a value is skipped. */
  label: string;
  /** A string shows as is. */
  value: number | string;
  format?: NumberFormat;
  /** Change against a period. value: percent (12.5 or -3). good: false when up is bad (costs, churn). vs: "vs Sep". */
  delta?: { value: number; good?: boolean; vs?: string };
  /** Recent values, oldest first, for the sparkline. Fewer than 2: no sparkline. */
  trend?: number[];
}

/** One line, or one set of bars. */
export interface ReportSeries {
  /** The legend and readout name, e.g. "MRR". Unique; a series without a name is skipped. */
  name: string;
  /** One value per label, in the same order. null where there is none: a gap, not a 0. */
  values: (number | null)[];
  /** A comparison series (last period, a target): muted, and dashed on a line chart. At most one. */
  compare?: boolean;
}

/** The report's one chart. */
export interface ReportChart {
  /** bar: amounts per period or category. line: a trend. */
  type: "bar" | "line";
  /** What it shows, e.g. "Monthly recurring revenue". */
  title: string;
  /**
   * The x-axis labels, oldest first.
   * @maxItems 366
   */
  labels: string[];
  /**
   * 1–3 series in all; with more, the report says how many aren't drawn.
   * @maxItems 3
   */
  series: ReportSeries[];
  /** How the axis and the readout format values. */
  format?: NumberFormat;
}

/** A column of numbers in the breakdown. */
export interface ReportColumn {
  /** Its header, e.g. "Customers". */
  label: string;
  format?: NumberFormat;
  /** A change in percent: an arrow, and a color by its sign. */
  delta?: boolean;
  /** For a change column: false when up is bad (costs, churn). */
  upIsGood?: boolean;
  /** A bar beside each number, scaled to the column's largest one. */
  bar?: boolean;
}

/** A row of the breakdown. */
export interface ReportRow {
  /** What the row is about, e.g. "North America". */
  label: string;
  /** One value per column, in the same order. A string shows as is. */
  values: (number | string)[];
}

/** A button that saves the breakdown as a CSV file. The page makes the file: nothing is sent anywhere. */
export interface ReportCsv {
  /** The button. Default: Download CSV. */
  label?: string;
  /** The file's name. Default: the table's title. */
  filename?: string;
}

/** A period the user can switch the report to. */
export interface ReportPeriod {
  /** What onPeriodChange gets. */
  id: string;
  /** The button, e.g. "Quarter". */
  label: string;
}

/** The breakdown: the biggest rows of one table. */
export interface ReportTable {
  /** The section's title, e.g. "MRR by region". */
  title: string;
  /** The first column's header, e.g. "Region". */
  rowLabel: string;
  /**
   * 1–6 columns; with more, the report says how many aren't shown.
   * @maxItems 6
   */
  columns: ReportColumn[];
  /**
   * In the order they start in (biggest first); the user can sort by any column. Keep it to the top ones: a report isn't an export.
   * @maxItems 50
   */
  rows: ReportRow[];
  /** Rows shown. The rest are counted under the table ("4 more rows"), and sorting a column can bring them up. Default 6. */
  limit?: number;
  /** A button for a CSV file with every row and column given here. `{}` is enough. Leave it out when the user doesn't need a file. */
  csv?: ReportCsv;
}

/** One finding. */
export interface ReportInsight {
  /** positive: good news. negative: needs attention. neutral: context. */
  tone: "positive" | "negative" | "neutral";
  /** One short line the user can scan. */
  title: string;
  detail?: string;
}

/** ReportCanvas data: the report the agent reads and explains. Keep it small (about 3 KB): summaries and top rows, not raw data. */
export interface ReportCanvasData {
  /** The canvas's title (up to 80 characters). Default: the title. */
  canvasTitle?: string;
  /** The badge above the title. Default "Report". */
  eyebrow?: string;
  /** The report's title, e.g. "Revenue, October 2026". */
  title: string;
  /** One or two sentences that answer the user's question. */
  summary?: string;
  /** The period the numbers cover, e.g. "Oct 1 to Oct 31, 2026". */
  period?: string;
  /**
   * 2–6 periods as buttons, when the app can load the report for another one: a press calls onPeriodChange, and the app
   * passes the new data. Leave it out when the report has one period.
   * @maxItems 6
   */
  periods?: ReportPeriod[];
  /** The id of the period the numbers are for. */
  periodId?: string;
  /** When the data was read, e.g. "8 min ago". */
  updated?: string;
  /**
   * 2–4 headline numbers; at most 8 show, then "and 2 more".
   * @maxItems 8
   */
  kpis: ReportKpi[];
  chart?: ReportChart;
  table?: ReportTable;
  /**
   * 2–4 findings; at most 8 show, then "and 2 more".
   * @maxItems 8
   */
  insights?: ReportInsight[];
  /** The full report in your app: a link in the header, and under a table that has more rows. Unsafe URLs (javascript:, …) are dropped. */
  link?: {
    label: string;
    /** @format safe-url */
    href: string;
  };
}

export type ReportCanvasPart = (typeof reportParts)[number] | "root" | "card";
export type ReportCanvasLabel = keyof typeof reportLabels | keyof typeof STATE_LABELS;

export interface ReportCanvasProps extends BaseProps<ReportCanvasData> {
  labels?: Partial<Record<ReportCanvasLabel, LabelValue>>;
  classNames?: Partial<Record<ReportCanvasPart, string>>;
  /** The link to the full report was clicked. Cancelable: return false (or preventDefault() on aui-link-click) to open it yourself. */
  onLinkClick?(detail: { href: string }): void | false;
  /** The user picked another of data.periods. Load it and pass the new data, with its periodId; until then the button is busy. */
  onPeriodChange?(detail: { id: string }): void;
}

/** ReportCanvas.Card: an optional small box for a chat that has none of its own (title, one line, and Open with onOpen). */
export interface ReportCanvasCardProps extends ReportCanvasProps, OpensCanvas {}
