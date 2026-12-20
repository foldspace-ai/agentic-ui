import { NOT_SHOWN, SHOW_ALL, SHOW_LESS } from "../../primitives/ShowMore.ts";

/** Every word RecordsList shows or reads out (English defaults). "{name}" placeholders; a function works too. */
export const recordsLabels = {
  /** The link to all of them in your app. {total}, {noun} */
  showAll: "Show all {total} {noun}",
  /** The button under the first rows. {total} */
  showRows: SHOW_ALL,
  /** The same button when the footer has a link to all of them. {count} */
  showRest: "Show {count} more",
  /** The same button while all rows show. */
  showLess: SHOW_LESS,
  /** Records that aren't in the card and have no link to them. {count} */
  notShown: NOT_SHOWN,
  /** What the rows are, when the data has no noun. */
  noun: "records",
  /** The footer's note, when the data has none and there are more. {shown}, {total} */
  count: "{shown} of {total}",
  /** No records, when the data has no emptyText. {noun} */
  none: "No {noun} to show.",
};

export const recordsParts = [
  "header", "icon", "title", "subtitle", "list", "row", "avatar", "recordTitle", "meta", "value", "status", "chevron", "none",
  "footer", "footnote", "showAll",
] as const;
