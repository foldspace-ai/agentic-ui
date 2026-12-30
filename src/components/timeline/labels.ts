
/** Every word Timeline shows or reads out (English defaults). "{name}" placeholders; a function works too. */
export const timelineLabels = {
  today: "Today",
  yesterday: "Yesterday",
  /** Events past the maximum. {count} */
  notShown: "and {count} more",
  /** No events. */
  none: "Nothing has happened here yet.",
  /** With more than one kind of event: the name of the choice between them, everything, and one kind. {count}, {kind} */
  show: "Show",
  allKinds: "All events ({count})",
  oneKind: "{kind} ({count})",
  /** What kind of event it is, read out before it. */
  created: "Created",
  updated: "Updated",
  comment: "Comment",
  status: "Status change",
  email: "Email",
  call: "Call",
  system: "Automatic",
  /** Read out before a field's old and new value. */
  from: "from",
  to: "to",
  /** On a value the field didn't have. */
  added: "New",
  /** The name of an event's list of changes, read out. */
  changes: "What changed",
};

export const timelineParts = [
  "header", "icon", "title", "subtitle", "filter", "day", "dayTitle", "event", "avatar", "what", "actor", "time", "changes", "quote", "email",
  "note", "open", "none", "footer", "footnote", "link",
] as const;
