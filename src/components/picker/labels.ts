import { NOT_SHOWN, SHOW_ALL, SHOW_LESS } from "../../primitives/ShowMore.ts";

/** Every word Picker shows or reads out (English defaults). "{name}" placeholders; a function works too. */
export const pickerLabels = {
  /** The button (data.submitLabel wins), and while onSubmit runs (data.busyLabel wins). */
  submit: "Continue",
  busy: "Saving…",
  /** The cancel button (data.cancelLabel wins), and while onCancel runs. */
  cancel: "Cancel",
  cancelling: "Cancelling…",
  /** Beside the buttons, before anything is chosen: one; as many as they like; up to a number. */
  chooseOne: "Choose one",
  chooseAny: "Choose one or more",
  chooseUpTo: "Choose up to {max}",
  /** Beside the buttons, with several: how many are chosen. */
  chosenCount: "{count} chosen",
  chosenOf: "{count} of {max} chosen",
  /** In the empty search (data.searchPlaceholder wins), and its accessible name. */
  search: "Search {count} options",
  searchName: "Filter the options",
  /** The button that empties the search. */
  clearSearch: "Clear the search",
  /** Read out while the search has something in it. */
  found: "{count} of {total} options",
  /** No option matches the search. */
  noMatch: "Nothing matches “{query}”.",
  /** The button under the first options. {total} */
  showAll: SHOW_ALL,
  /** The same button while all options show. */
  showLess: SHOW_LESS,
  /** Options past the maximum. {count} */
  notShown: NOT_SHOWN,
  /** With data.other: the button (data.other.label wins), and over the field it opens (data.other.question wins). */
  other: "None of these",
  otherQuestion: "What would you like instead?",
  /** From that field to the options again, and the button that sends it. */
  back: "Back",
  useThis: "Use this",
  /** Shown when onSubmit or onCancel failed without a message. */
  failed: "That didn't go through. Choose again or try once more.",
  /** After the choice, before what was chosen (data.receiptLabel wins). */
  chosen: "You chose",
  /** After the first two of more than three chosen options. */
  more: "{count} more",
  /** After a cancel (data.cancelledText wins). */
  cancelled: "Cancelled. Nothing was chosen.",
};

export const pickerParts = [
  "header", "icon", "title", "subtitle", "note", "search", "query", "list", "option", "lead", "name", "badge", "description", "meta",
  "mark", "none", "other", "own", "error", "actions", "status", "cancel", "back", "submit", "done", "cancelled",
] as const;
