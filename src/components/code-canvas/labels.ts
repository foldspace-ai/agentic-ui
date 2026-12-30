const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** Every word CodeCanvas (and its Card) shows or reads out (English defaults). "{0}" placeholders; a function works too. */
export const codeLabels = {
  /** The badge above the title. */
  eyebrow: "Code",
  /** The languages. */
  sql: "SQL",
  json: "JSON",
  formula: "Formula",
  text: "Text",
  /** The editor's accessible name: (the language). */
  editor: "{0} code",
  /** In an empty editor. */
  placeholderSql: "SELECT …",
  placeholderJson: "{ }",
  /** The status bar: where the caret is (line, column), and how to leave the editor with the keyboard. */
  position: "Ln {0}, Col {1}",
  keys: "Tab indents. Esc, then Tab, leaves the editor.",
  /** The check. */
  valid: "Valid",
  checking: "Checking…",
  /** A problem with its line: (line, what to fix). */
  atLine: "Line {0}: {1}",
  checkFailed: "Couldn't check the code",
  /** What the built-in check says to fix. */
  needQuery: "Write a query, starting with SELECT or WITH",
  readOnly: "Start with SELECT or WITH: this editor runs read-only queries",
  needJson: "Write a JSON value, like {}",
  needFormula: "Write a formula",
  openQuote: "Close the quote that starts here",
  openComment: "Close the comment with */",
  openParenthesis: "Close the parenthesis opened here",
  openBracket: "Close the bracket opened here",
  /** (the extra character) */
  extraClose: "Remove the extra {0}, or open it first",
  /** (expected, the line that opened it, found) */
  wrongClose: "Expected {0} to close line {1}, found {2}",
  /** (the word after it) */
  extraComma: "Remove the comma before {0}",
  oneStatement: "Run one statement at a time: remove what follows the ;",
  /** (the word) */
  twice: "{0} is written twice",
  jsonEnds: "The JSON ends too early: close every { and [",
  /** What the browser's JSON parser says (in English): (its message). */
  jsonError: "{0}",
  /** The note over the code after the agent changed it: (the lines, how many). */
  agentChanged: (lines: string, count: number) => `The agent changed ${plural(count, "line", "lines")} ${lines}.`,
  /** (how many, as a number and as text) */
  agentRemoved: (count: number, text: string) => `The agent removed ${plural(count, "a line", `${text} lines`)}.`,
  agentEdited: "The agent edited the code.",
  /** The start of those three, in bold. */
  agent: "The agent",
  /** Two or more places in the list of lines: (all but the last, the last). */
  lines: "{0} and {1}",
  /** After it, when the agent's version took the place of what the user was typing. */
  replaced: "Your unsent edit was replaced; Undo brings it back.",
  showChanges: "Show changes",
  backToEditing: "Back to editing",
  undo: "Undo",
  undone: "Undid the agent's edit.",
  dismiss: "Dismiss",
  /** The changes: the region's name, and read before a line. */
  changes: "What the agent changed",
  added: "Added: ",
  removed: "Removed: ",
  /** The status bar while the user's changes wait to be shared, and once they are. */
  sharing: "Sharing…",
  shared: "The agent sees this",
  /** The Run button (data.runLabel wins), and while it works. */
  run: "Run",
  running: "Running…",
  /** The Run button's tooltip: (its label, the key: Command's sign or Ctrl). */
  runKeys: "{0} ({1}+Enter)",
  enter: "Enter",
  /** Read out when the code isn't valid: (what to fix). */
  notRun: "Not run: {0}",
  save: "Save",
  saving: "Saving…",
  saved: "Saved",
  saveFailed: "Couldn't save. Your code is kept.",
  /** The button that copies the code, and what it says afterwards. */
  copy: "Copy the code",
  copied: "Copied",
  copyFailed: "Couldn't copy",
  /** The result. */
  preview: "Preview",
  stale: "The code changed since this run",
  runToSee: "The result shows here when you run it:",
  cannotRun: "Your app shows a preview here once it can run the code.",
  failed: "Didn't run",
  failedHelp: "Nothing changed. Fix the code, or ask the agent to, then run it again.",
  /** A failed run with no message of its own. */
  runFailed: "It didn't run. Nothing changed.",
  lastRunFailed: "The last run failed.",
  /** (how many, as a number and as text) */
  rows: (count: number, text: string) => `${text} ${plural(count, "row", "rows")}`,
  done: "Done",
  /** How long it took: (milliseconds). */
  took: "{0} ms",
  /** Read out after a run: (the rows). */
  ran: "Ran: {0}.",
  /** A value that is missing. */
  null: "null",
  /** The card's line: (the language, the lines). */
  cardSubtitle: "{0} · {1}",
  lineCount: (count: number, text: string) => `${text} ${plural(count, "line", "lines")}`,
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

export const codeParts = [
  "page", "top", "eyebrow", "language", "title", "intro", "actions", "copy", "save", "run", "editor", "note", "code", "gutter", "field",
  "diff", "status", "position", "keys", "problem", "share", "results", "resultsMeta", "stale", "table", "output", "failure",
] as const;
