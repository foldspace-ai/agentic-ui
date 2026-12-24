import type { BaseProps, IconName, LabelValue, NumberFormat } from "../../core/types.ts";
import type { STATE_LABELS } from "../../core/state.ts";
import type { Tone } from "../../primitives/Badge.ts";
import type { recordsLabels, recordsParts } from "./labels.ts";

/** One row: a record of your app. */
export interface ListRecord {
  /** Your record's id. onRecordClick gets the record back. */
  id: string;
  /** The record's name. A record without a title is skipped. */
  title: string;
  /** One line under the title, e.g. "Acme Logistics · closes Nov 28". */
  meta?: string;
  /** The person or company whose initials lead the row. Default: the title, or an icon when the title has a number by itself ("Order 5531", not "3M"). */
  avatar?: string;
  /**
   * A logo or a photo in place of the initials. They stay when it doesn't load.
   * @format safe-url
   */
  avatarUrl?: string;
  /** An icon in place of the initials. */
  icon?: IconName;
  /** The value at the end of the row: a number (formatted with `format` in the reader's locale), or text shown as given. */
  value?: string | number;
  /** How a number value shows. */
  format?: NumberFormat;
  /** Where the record stands, under the value. */
  status?: {
    label: string;
    /** Default: neutral. */
    tone?: Tone;
  };
  /**
   * Opens the record. Unsafe URLs (javascript:, …) are dropped. Without one the row is a button when the app passes
   * onRecordClick, and only text otherwise.
   * @format safe-url
   */
  href?: string;
}

/** RecordsList data: a list of records of one type. */
export interface RecordsListData {
  /** The card's title, e.g. "Deals closing this month". */
  title: string;
  /** One line under the title. */
  subtitle?: string;
  /** The title's icon, where the card has the room of a page. Default: list. */
  icon?: IconName;
  /**
   * 3–50 rows, the ones that matter first: a chat starts with 5, and a button brings the others in place. Past 50, the card says
   * how many more there are.
   * @maxItems 50
   */
  records: ListRecord[];
  /**
   * How many there are in all. When it is more than `records`, the footer links to the rest, or the card says how many more
   * there are.
   */
  total?: number;
  /** What the rows are, in the plural, for "Open all 12 deals". Default: "records". */
  noun?: string;
  /**
   * Where "Open all" goes. Without it, it is a button when the app passes onShowAll, and not there otherwise.
   * @format safe-url
   */
  allHref?: string;
  /** "square" (default) for companies and things, "circle" for people. */
  avatarShape?: "square" | "circle";
  /** A short note in the footer, e.g. "Sorted by close date". Default: how many of the total are shown. */
  footnote?: string;
  /** What the card says when there are no records. */
  emptyText?: string;
}

export type RecordsListPart = (typeof recordsParts)[number] | "root" | "card";
export type RecordsListLabel = keyof typeof recordsLabels | keyof typeof STATE_LABELS;

export interface RecordsListProps extends BaseProps<RecordsListData> {
  labels?: Partial<Record<RecordsListLabel, LabelValue>>;
  classNames?: Partial<Record<RecordsListPart, string>>;
  /** A row was clicked, with its record. Cancelable: return false (or preventDefault() on aui-record-click) to open it yourself. */
  onRecordClick?(detail: { record: ListRecord }): void | false;
  /** "Open all" was clicked. Cancelable: return false (or preventDefault() on aui-show-all) to stay on the page. */
  onShowAll?(detail: { href?: string }): void | false;
}
