/**
 * Every word TableCanvas (and its Card) shows or reads out (English defaults). "{name}" placeholders; a function works too.
 * {noun} is what a row is, in the number that fits {count} (data.noun, else the labels row and rows).
 */
export const tableCanvasLabels = {
  /** The badge above the title (data.eyebrow wins). */
  eyebrow: "Table",
  /** One row (data.noun wins). */
  row: "row",
  /** Many rows (data.noun wins). */
  rows: "rows",
  /** The name of the filter buttons. */
  show: "Show",
  /** The search box, beside the title: its name, and what shows while it is empty. {count}, {noun} */
  search: "Search {count} {noun}",
  /** Beside the search, and read out: how many rows it left. {found}, {total} */
  found: "{found} of {total}",
  /** In place of the rows when none has the text. {noun}, {term} */
  noMatch: "No {noun} match “{term}”",
  /** The button that empties the search. */
  clearSearch: "Clear the search",
  /** Takes back the user's last change of a cell. */
  undo: "Undo",
  /** Makes it again. */
  redo: "Redo",
  /** The tooltip of those two. {action}, {keys} */
  withKeys: "{action} ({keys})",
  /** Read out after them; the cell itself is read next. {column}, {row} */
  undone: "Undone: {column}, row {row}",
  redone: "Redone: {column}, row {row}",
  /** The filter: every row. */
  all: "All",
  /** The filter: rows with a wrong cell. */
  needsFix: "Needs a fix",
  /** The filter: rows the agent changed. */
  agentEdits: "Agent edits",
  /** Goes to the next cell the agent changed. */
  review: "Review",
  /** What that button is called for a screen reader: one cell. */
  reviewNameOne: "Review the agent's edit: go to it",
  /** The same for more. */
  reviewName: "Review the agent's {count} edits: go to the next one",
  /** The name of the selection's bar. */
  selection: "Selected rows",
  /** How many rows are selected. */
  selected: "{count} selected",
  /** Read out when none is any more. */
  selectionCleared: "Selection cleared",
  /** The selected rows aren't sent. */
  exclude: "Exclude",
  /** The selected rows are sent after all. */
  include: "Include",
  /** The button that takes the selection away. */
  clear: "Clear selection",
  /** The header's checkbox. */
  selectAll: "Select every row shown",
  /** A row's checkbox. */
  selectRow: "Select row {row}",
  /** The name of the first column. */
  selectColumn: "Select and status",
  /** Read after the name of a required column. */
  requiredColumn: ", required",
  /** A row's name; also in the bar above the table. */
  rowName: "Row {row}",
  /** A row's status. */
  rowReady: "Row {row}: ready",
  /** The same when one cell is wrong. */
  rowToFixOne: "Row {row}: 1 cell needs a fix",
  /** The same when more are. */
  rowToFix: "Row {row}: {count} cells need a fix",
  /** The same once it was saved, while others weren't. */
  rowDone: "Row {row}: done",
  /** The same in the bar above the table. */
  done: "Done",
  /** A row that wasn't saved, when the app gives no reason. */
  rowFailed: "Didn't go through",
  /** The same for an excluded row. */
  rowExcluded: "Row {row}: excluded",
  /** The name of a cell's editor. */
  cellName: "{column}, row {row}",
  /** A required cell is empty. */
  missing: "Missing",
  /** An empty cell, in the bar above the table and where the agent's edit says what was there. */
  empty: "Empty",
  /** Read after a wrong cell. */
  cellToFix: "needs a fix: {problem}",
  /** Read after a cell the agent changed. */
  cellEdited: "edited by the agent",
  /** That cell's tooltip. */
  editedTitle: "Edited by the agent. Was: {value}",
  /** The bar above the table: the same cell. */
  changedFrom: "The agent changed it from “{value}”",
  /** Puts back what was there. */
  revert: "Revert",
  /** What that button is called for a screen reader. */
  revertName: "Revert {column}, row {row}",
  /** Read out after it. */
  reverted: "Reverted the agent's edit.",
  /** The bar above the table, on a column's header. */
  sortBy: "Sort by {column}",
  /** The bar, on an excluded row. */
  excludedRow: "Excluded",
  /** The bar, on a row with nothing to fix. */
  ready: "Ready",
  /** The keys in the bar, and what they do. */
  keyEnter: "Enter",
  keyEscape: "Esc",
  keySpace: "Space",
  keySorts: "sorts",
  keySelects: "selects",
  keyEdits: "edits",
  keySaves: "saves",
  keyCancels: "cancels",
  keyRows: "rows",
  /** A required cell is empty. */
  required: "{field} is required",
  /** An email cell holds something else. */
  email: "Enter an email, like name@company.com",
  /** A url cell holds something else. */
  url: "Enter a web address, like company.com",
  /** A tel cell holds something else. */
  tel: "Enter a full phone number",
  /** A number cell holds something else. */
  number: "Enter a number",
  /** A select cell holds something that isn't offered. */
  option: "Choose one of: {options}",
  /** Another row has the same value in a unique column. */
  duplicate: "Same {column} as row {rows}",
  /** In a select cell: what it holds isn't offered. */
  notAnOption: "{value} (not an option)",
  /** The empty choice of a select cell. */
  choose: "Choose…",
  /** Beside the number of rows with nothing to fix. */
  rowsReady: "ready",
  /** Beside the number of rows with a wrong cell: one. */
  rowsToFixOne: "{noun} needs a fix",
  /** The same for none or more. */
  rowsToFix: "{noun} need a fix",
  /** Beside the number of excluded rows. */
  rowsExcluded: "excluded",
  /** The name of the bar in those colors. */
  meter: "{ready} ready, {fix} need a fix, {excluded} excluded",
  /** The user's edits are handed over. */
  shared: "The agent sees your edits",
  /** They are about to be. */
  sharing: "Sharing…",
  /** The button (data.submitLabel wins). */
  submit: "Import {count} {noun}",
  /** The button while onSubmit runs. */
  busy: "Sending…",
  /** After the button was pressed with one row wrong. */
  blockedOne: "1 {noun} needs a fix. Fix it, ask the agent to, or exclude it.",
  /** The same with more. */
  blocked: "{count} {noun} need a fix. Fix them, ask the agent to, or exclude them.",
  /** Shown when onSubmit failed without a message. */
  failed: "That didn't go through. Your edits are kept. Try again.",
  /** A filter with nothing to show. */
  noneToFix: "No {noun} need a fix",
  /** The same for the agent's edits. */
  noneEdited: "No cells edited by the agent",
  /** A table without rows. */
  noRows: "No {noun}",
  /** More than a page of rows: which ones show. {from} {to} {total} */
  range: "{from}–{to} of {total}",
  previous: "Previous page",
  next: "Next page",
  /** The pager's name, for a screen reader. {noun} */
  pages: "Pages of {noun}",
  /** Columns past the maximum. */
  notShownColumn: "1 more column isn't shown.",
  notShownColumns: "{count} more columns aren't shown.",
  /** A table without columns. */
  noColumns: "Nothing to review",
  /** Read out after a filter. */
  shown: "{count} {noun} shown",
  /** Read out after rows were excluded. */
  excluded: "{count} {noun} excluded.",
  /** Read out after rows were included again. */
  included: "{count} {noun} included.",
  /** Read out when the agent changed the table. */
  agentChangedOne: "The agent changed 1 cell.",
  agentChanged: "The agent changed {count} cells.",
  agentAdded: "The agent added {count} {noun}.",
  agentRemoved: "The agent removed {count} {noun}.",
  stillToFixOne: "1 {noun} still needs a fix.",
  stillToFix: "{count} {noun} still need a fix.",
  nothingToFix: "Nothing needs a fix.",
  /** The last screen's title; also the card's line then. */
  submitted: "{count} {noun} done",
  /** The last screen: one row was excluded. */
  rowsLeftOutOne: "1 {noun} was excluded.",
  /** The same for more. */
  rowsLeftOut: "{count} {noun} were excluded.",
  /** The last screen's text. */
  submittedText: "The agent can still read the table, but can't change it.",
  /** The last screen's link to the rows ({noun}: many). */
  openRows: "Open {noun}",
  /** The last screen's button (fires onFinish). */
  finish: "Close",
  /** The card's line: what needs a fix, or that everything is ready. */
  cardLineOne: "1 {noun} needs a fix",
  cardLine: "{count} {noun} need a fix",
  cardReady: "{count} {noun} ready",
  /** The card's button while the table is closed. */
  open: "Open",
  /** The same while it is open. */
  opened: "Opened",
  /** Its line while it is open. */
  openBeside: "Open beside the chat",
  /** The button's accessible name. {action}: open or opened; {title} */
  openName: "{action} {title}",
  /** Where the canvas has no room (under 520 px): the line under its title. */
  onComputer: "Open on a computer",
  /** Read while the table loads. */
  loading: "Loading the table…",
};

export const tableCanvasParts = [
  "page", "top", "eyebrow", "title", "intro", "search", "found", "undo", "redo", "toolbar", "filters", "filter", "filterCount", "review", "selection", "exclude", "include", "clear",
  "cellbar", "revert", "scroll", "grid", "pages", "pager", "sort", "check", "status", "cell", "value", "editor", "tip", "none",
  "footer", "error", "summary", "shared", "meter", "submit", "live",
  "finished", "finishedTitle", "finishedText", "actions", "link", "finish",
] as const;
