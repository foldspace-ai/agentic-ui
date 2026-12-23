/** Every word Confirm shows or reads out (English defaults). "{name}" placeholders; a function works too. */
export const confirmLabels = {
  /** The confirm button when data.confirmLabel is not set. */
  confirm: "Confirm",
  /** The confirm button of a destructive change when data.confirmLabel is not set. */
  delete: "Delete",
  /** The confirm button while onSubmit runs (data.busyLabel wins). */
  busy: "Working…",
  /** The cancel button (data.cancelLabel wins). */
  cancel: "Cancel",
  /** The cancel button while onCancel runs. */
  cancelling: "Cancelling…",
  /** The destructive alert note (data.warning wins). */
  warning: "This can't be undone.",
  /** The before/after list's accessible name. */
  changes: "What changes",
  /** Under a list of changes with pages, until every page was on the screen. */
  seeAll: "See every page to confirm",
  /** The same line once they were. {total} */
  sawAll: "You saw all {total}",
  /** Under a long list of changes. {total} */
  showAll: "Show all {total}",
  /** The same button while the whole list shows. */
  showLess: "Show less",
  /** Changes past the maximum. {count} */
  notShown: "and {count} more",
  /** The tag on a removed row (data.removedLabel wins). */
  removed: "Removed",
  /** The tag on a new row. */
  added: "New",
  /** A side of a change that has no value. */
  notSet: "Not set",
  /** Read before a removed value. */
  was: "was ",
  /** Read before the old value. */
  from: "from ",
  /** Read before the new value. */
  to: "to ",
  /** Above the type-to-confirm field. {word} is shown as code. */
  typeToConfirm: "Type {word} to confirm",
  /** Under the type-to-confirm field. */
  typeHint: "The button unlocks when the word matches.",
  /** Shown when onSubmit or onCancel failed without a message. */
  failed: "That didn't go through. Try again.",
  /** The done line's title (data.done.title wins). */
  doneTitle: "Done",
  /** The done line's link when data.done.link has no label. */
  open: "Open",
  /** The cancelled line (data.cancelledText wins). */
  cancelled: "Cancelled. Nothing changed.",
  /** The same after a try that failed: it was sent, so the card doesn't say that nothing changed. */
  cancelledAfter: "Cancelled.",
};

export const confirmParts = [
  "header", "icon", "title", "subtitle", "summary", "alert", "changes", "row", "field", "values", "tag", "impact",
  "type", "input", "hint", "error", "seen", "actions", "cancel", "confirm", "done", "doneTitle", "doneText", "link", "cancelled",
] as const;
