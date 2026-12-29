/** Every word CustomCanvas (and its Card) shows or reads out (English defaults). "{0}" placeholders; a function works too. */
export const customLabels = {
  /** The badge above the title (data.eyebrow wins). */
  eyebrow: "Canvas",
  /** On a block the agent changed, until the user changes it. */
  updated: "Updated by the agent",
  /** On a checklist row the agent added. */
  newItem: "New",
  /** A value that is missing. */
  notSet: "Not set",
  /** A table's accessible name when no heading is above it, a cell's (its column, its row), and a column without a name. */
  table: "Table",
  cell: "{0}, row {1}",
  column: "Column {0}",
  /** An editable text's accessible name when no heading is above it. */
  text: "Text",
  /** In an empty editable text. */
  placeholder: "Write here, or ask the agent",
  /** Above a checklist: (done, total). */
  progress: "{0} of {1} done",
  /** A checklist bar's accessible name. */
  progressBar: "Checklist progress",
  /** Read before a callout's text. */
  info: "Note: ",
  success: "Success: ",
  warning: "Warning: ",
  error: "Error: ",
  /** The footer while the user's changes wait to be shared. */
  sharing: "Sharing…",
  /** The footer once they are. */
  shared: "The agent sees your changes",
  /** Read out when the user ticks a row: (label, done, total). */
  ticked: "{0}: done. {1} of {2} done.",
  unticked: "{0}: not done. {1} of {2} done.",
  /** Read out when the agent changed blocks: (how many). */
  agentUpdated: (count: number) => (count === 1 ? "The agent updated a section." : `The agent updated ${count} sections.`),
  /** Read out when a footer button's work is done: (the button's label). */
  actionDone: "{0}: done.",
  /** A footer button's work failed without a message: (the button's label). */
  actionFailed: "{0} didn't work. Nothing changed. Try again.",
  /** The card's line: the progress over every checklist: (done, total). */
  cardProgress: "{0} of {1} steps done",
  /** Where the canvas has no room (under 520 px): the line under its title. */
  onComputer: "Open on a computer",
  /** The card's button (with onOpen), and while the canvas is open. */
  open: "Open",
  opened: "Opened",
  /** Its line while the canvas is open. */
  openBeside: "Open beside the chat",
  /** The button's accessible name. {action}: open or opened; {title} */
  openName: "{action} {title}",
};

export const customParts = [
  "page", "main", "doc", "eyebrow", "status", "title", "subtitle", "blocks", "block", "mark", "heading", "text", "field",
  "values", "row", "input", "hint", "progress", "list", "item", "check", "new", "callout", "table", "cell",
  "footer", "footnote", "error", "share", "button",
] as const;
