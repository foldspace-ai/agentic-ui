import type { BaseProps, IconName, LabelValue, NumberFormat } from "../../core/types.ts";
import type { STATE_LABELS } from "../../core/state.ts";
import type { Tone } from "../../primitives/Badge.ts";
import type { tableLabels, tableParts } from "./labels.ts";

/** One cell: a text, a number, or null for none. */
export type TableCell = string | number | null;

export interface TableColumn {
  /** The key of this column's value in each row. A column without an id is skipped. */
  id: string;
  /** The header. */
  label: string;
  /** Default: text. Numbers and currency align to the end. A date is ISO: "2026-11-03" is that day everywhere, one with a time shows in the reader's time zone. A status shows as a badge. */
  type?: "text" | "number" | "currency" | "date" | "status";
  /** How a number or currency column shows. Currency: USD unless it says another. */
  format?: NumberFormat;
  /** Default: true, the header sorts the rows. */
  sortable?: boolean;
  /** Status columns: the tone of each value, e.g. { "Overdue": "error", "Paid": "success" }. Default: neutral. */
  tones?: Record<string, Tone>;
}

export interface TableLink {
  label: string;
  /**
   * Unsafe URLs (javascript:, …) are dropped.
   * @format safe-url
   */
  href: string;
}

/** A button that saves the rows as a CSV file. The page makes the file: nothing is sent anywhere. */
export interface TableCsv {
  /** The button. Default: Download CSV. */
  label?: string;
  /** The file's name. Default: the card's title. */
  filename?: string;
}

/** DataTable data: rows to compare. The card sorts them itself, so pass them all. */
export interface DataTableData {
  /** The card's title, e.g. "Unpaid invoices". */
  title: string;
  /** One line under the title, e.g. "23 invoices · $289,850 outstanding". */
  subtitle?: string;
  /** The title's icon, where the card has the room of a page. Default: table. */
  icon?: IconName;
  /**
   * 3–12 columns, the ones that matter first: 3 or 4 short ones fit a chat, the others scroll sideways there. Past 12, the card
   * says how many more there are.
   * @maxItems 12
   */
  columns: TableColumn[];
  /**
   * Every row (not one page), each keyed by column id. Best with 6–50. Past 200, the card says how many more there are.
   * Values that aren't a column are in no file and on no screen.
   * @maxItems 200
   */
  rows: Record<string, TableCell>[];
  /** Rows on a page, where the card has the room of one. A chat starts with 5 at most, and a button for all of them. Default: 5. */
  pageSize?: number;
  /** The column id the rows start sorted by. Default: as given. */
  sortBy?: string;
  /** Default: high to low for numbers, newest first for dates, A to Z for text. */
  sortDir?: "asc" | "desc";
  /** The column that names each row: it stays in view while the others scroll sideways. Default: the first text column. */
  titleColumn?: string;
  /** A button for a CSV file with every row and column, also past the maximums. `{}` is enough. Leave it out when the user doesn't need a file. */
  csv?: TableCsv;
  /** A link in the footer, e.g. to the full list in your app. */
  link?: TableLink;
}

export type DataTablePart = (typeof tableParts)[number] | "root" | "card";
export type DataTableLabel = keyof typeof tableLabels | keyof typeof STATE_LABELS;

export interface DataTableProps extends BaseProps<DataTableData> {
  labels?: Partial<Record<DataTableLabel, LabelValue>>;
  classNames?: Partial<Record<DataTablePart, string>>;
  /** The footer's link was clicked. Cancelable: return false (or preventDefault() on aui-link-click) to stay on the page. */
  onLinkClick?(detail: { label: string; href: string }): void | false;
}
