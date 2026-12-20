import { SETTLE_LABELS } from "../../core/state.ts";
import { NOT_SHOWN, SHOW_ALL, SHOW_LESS } from "../../primitives/ShowMore.ts";

/** Every word Comparison shows or reads out (English defaults). "{name}" placeholders; a function works too. */
export const compareLabels = /* @__PURE__ */ (() => ({
  // A read-only card gets no words for an unsure or partly done answer; with selectable this one needs them.
  ...SETTLE_LABELS,
  /** The first column, for screen readers. */
  attribute: "Attribute",
  /** Beside the title, before the recommended option's name (data.recommendedLabel wins). */
  recommended: "Recommended",
  /** The switch that hides the rows that are the same everywhere. */
  onlyDifferences: "Only differences",
  /** Beside the switch. */
  differ: "{count} of {total} rows differ",
  /** Beside the switch while it hides rows. */
  differHidden: "{count} of {total} rows differ · {hidden} hidden",
  /** The button under the first rows. {total} */
  showAll: SHOW_ALL,
  /** The same button while all rows show. */
  showLess: SHOW_LESS,
  /** Rows past the maximum. {count} */
  notShown: NOT_SHOWN,
  /** Options past the fourth. {count} */
  moreItems: ({ count }: { count: number }) => (count === 1 ? "and 1 more option" : `and ${count} more options`),
  /** Values drawn as an icon, read out. */
  yes: "Yes",
  no: "No",
  none: "Not included",
  /** Read out after a rating. */
  outOf: "out of {max}",
  /** Read out after the best value of a row. */
  best: "best",
  /** What the star means, under the table. */
  bestInRow: "Best in its row",
  /** The button (data.chooseLabel wins), alone while no option is marked. */
  choose: "Choose",
  /** The button with the marked option. {choose} {name} */
  chooseItem: "{choose} {name}",
  /** The button while onSubmit runs (data.busyLabel wins). */
  busy: "Saving…",
  /** The way out (data.cancelLabel wins), and while onCancel runs. */
  cancel: "None of these",
  cancelling: "Cancelling…",
  /** Shown when onSubmit or onCancel failed without a message. */
  failed: "That didn't go through. Nothing changed. Try again.",
  /** After the choice, before the option's name (data.receiptLabel wins). */
  chosen: "You chose",
  /** After the way out (data.cancelledText wins). */
  cancelled: "Nothing chosen. Nothing changed.",
}))();

export const compareParts = [
  "header", "icon", "title", "subtitle", "note", "switch", "count", "table", "badge", "item", "name", "price", "description",
  "group", "row", "label", "hint", "cell", "choose", "off", "error", "footer", "legend", "footnote", "link", "cancel", "done", "cancelled",
] as const;
