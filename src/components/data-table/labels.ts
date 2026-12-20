import { NOT_SHOWN, SHOW_ALL, SHOW_LESS } from "../../primitives/ShowMore.ts";

/** Every word DataTable shows or reads out (English defaults). "{name}" placeholders; a function works too. */
export const tableLabels = {
  /** The two ways a column can be sorted, by its type. Read out. */
  highToLow: "high to low",
  lowToHigh: "low to high",
  newestFirst: "newest first",
  oldestFirst: "oldest first",
  aToZ: "A to Z",
  zToA: "Z to A",
  /** The table's name for a screen reader when it is sorted. {title}, {column}, {order} */
  caption: "{title}, sorted by {column}, {order}",
  /** Read out after sorting. {column}, {order} */
  sorted: "Sorted by {column}, {order}.",
  /** Read out after going back to the data's order. */
  unsorted: "Rows as listed.",
  /** Which rows are shown. {from}, {to}, {total} */
  range: "{from}–{to} of {total}",
  noRows: "No rows",
  /** An empty cell, for a screen reader (it shows a dash). */
  none: "None",
  /** The button under the first rows. {total} */
  showAll: SHOW_ALL,
  /** The same button while all rows show. */
  showLess: SHOW_LESS,
  /** Rows past the maximum. {count} */
  notShown: NOT_SHOWN,
  /** Columns past the maximum. {count} */
  moreColumns: ({ count }: { count: number }) => (count === 1 ? "and 1 more column" : `and ${count} more columns`),
  /** With data.csv: the button (data.csv.label wins), what is read out once the file is there, and what shows when it failed. {name} */
  csv: "Download CSV",
  csvDone: "{name} downloaded",
  csvFailed: "The file couldn't be made. Try again.",
  previous: "Previous page",
  next: "Next page",
};

export const tableParts = [
  "header", "icon", "title", "subtitle", "table", "headCell", "row", "cell", "status", "footer", "noRows", "pager", "csv", "link",
] as const;

/** A label's key. */
export type TableWord = keyof typeof tableLabels;
