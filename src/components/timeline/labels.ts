import { NOT_SHOWN, SHOW_ALL, SHOW_LESS } from "../../primitives/ShowMore.ts";

/** Every word Timeline shows or reads out (English defaults). "{name}" placeholders; a function works too. */
export const timelineLabels = {
  today: "Today",
  yesterday: "Yesterday",
  /** The button under the newest events; it is there for two or more. {total} */
  showAll: SHOW_ALL,
  /** The same button while all events show. */
  showLess: SHOW_LESS,
  /** Events past the maximum. {count} */
  notShown: NOT_SHOWN,
  /** No events. */
  none: "Nothing has happened here yet.",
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
  "header", "icon", "title", "subtitle", "day", "dayTitle", "event", "avatar", "what", "actor", "time", "changes", "quote", "email",
  "note", "open", "none", "footer", "footnote", "link",
] as const;
