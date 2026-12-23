/** Every word Checklist shows or reads out (English defaults). "{name}" placeholders; a function works too. */
export const checklistLabels = {
  /** The search, from 8 rows: its name and placeholder {count}, its button, and what is read out as the list gets shorter. */
  search: "Search {count} items",
  clear: "Clear the search",
  found: "{found} of {total}",
  /** No row matches. {query} */
  noMatch: "Nothing matches “{query}”.",
  /** The box over the rows: all of them, or the ones the search shows {count}. */
  selectAll: "Select all",
  selectFound: "Select the {count} shown",
  /** Beside it. {count} */
  count: "{count} selected",
  /** What pressing the count does, as its tooltip. */
  showSelected: "Show only the selected",
  /** Under the first rows, when there are more. {total} */
  showAll: "Show all {total}",
  showLess: "Show less",
  /** Rows past the maximum. {count} */
  notShown: "and {count} more",
  /** Beside the buttons: too few are ticked {min}; there is a limit {max}. */
  atLeast: "Select at least {min}",
  upTo: "Up to {max}",
  /** A row's field, named {label} with the row {item}; and in a select, before something is chosen. */
  valueName: "{label}, {item}",
  choose: "Choose",
  /** Under a ticked row: nothing is entered, or a number that is too small {min} or too large {max}. */
  needsValue: "Enter a value, or untick it.",
  needsNumber: "Enter a number, or untick it.",
  tooSmall: "At least {min}.",
  tooLarge: "At most {max}.",
  /** The button (data.submitLabel wins) {count}; while onSubmit runs (data.busyLabel wins). */
  submit: ({ count }: { count: number }) => (count === 0 ? "Use items" : count === 1 ? "Use 1 item" : `Use ${count} items`),
  busy: "Saving…",
  /** While onSubmit runs and tells how far it is. {done} {total}; {label} is the row it is on. */
  progress: "{done} of {total}",
  progressAt: "{done} of {total}: {label}",
  /** The cancel button (data.cancelLabel wins), and while onCancel runs. */
  cancel: "Cancel",
  cancelling: "Cancelling…",
  /** Shown when onSubmit or onCancel failed without a message. */
  failed: "That didn't go through. Your selection is still here. Try again.",
  /** The receipt's title (data.doneText wins) {count}, its text after the first two of more than three names {count}, and its link. */
  done: ({ count }: { count: number }) => (count === 1 ? "1 item chosen" : `${count} items chosen`),
  more: "{count} more",
  openRecord: "Open",
  /** After a cancel: the title, and the text (data.cancelledText wins). */
  cancelled: "Cancelled",
  nothing: "Nothing was chosen.",
};

export const checklistParts = [
  "header", "title", "subtitle", "note", "search", "all", "count", "rows", "list", "item", "label", "reason", "meta", "value", "none", "working", "error", "actions", "status",
  "cancel", "submit", "done", "cancelled",
] as const;
