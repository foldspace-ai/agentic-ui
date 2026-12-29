/** Every word ArticleCanvas (and its Card) shows or reads out (English defaults). "{0}" placeholders; a function works too. */
export const articleLabels = {
  /** The badge above the title (data.kind wins). */
  kind: "Draft",
  /** The title field's accessible name, and what shows while it is empty. */
  title: "Title",
  untitled: "Untitled",
  /** The summary field's accessible name, and what shows while it is empty. */
  subtitle: "Summary",
  subtitlePlaceholder: "Add a one-line summary",
  /** The toolbar's accessible name, and its controls. */
  toolbar: "Formatting",
  blockType: "Block type",
  bold: "Bold",
  italic: "Italic",
  link: "Link",
  /** The accessible name of the menu beside selected words: Bold, Italic and Link again. */
  selectionMenu: "Format the selected words",
  /** A button's tooltip: (its name, its keys). */
  withKeys: "{0} ({1})",
  /** The block types, in the toolbar and in each block's accessible name. */
  p: "Text",
  h2: "Heading",
  h3: "Subheading",
  ul: "Bulleted list",
  ol: "Numbered list",
  quote: "Quote",
  callout: "Callout",
  /** A block's accessible name: (its type, its place, how many). */
  block: "{0}, block {1} of {2}",
  /** In an empty block. */
  placeholderP: "Write, or type ## for a heading, - for a list",
  placeholderH2: "Heading",
  placeholderH3: "Subheading",
  placeholderQuote: "Quote",
  placeholderCallout: "Something readers shouldn't miss",
  /** The link box. */
  addLink: "Add link",
  editLink: "Edit link",
  linkAddress: "Link address",
  linkPlaceholder: "https://… or /help/…",
  linkAdd: "Add",
  linkSave: "Save",
  linkRemove: "Remove",
  linkError: "Use a full address (https://…) or a path in your app (/…).",
  /** The word count: (how many, the same as text). */
  words: (count: number, shown: string) => `${shown} ${count === 1 ? "word" : "words"}`,
  /** The reading time: (minutes). */
  readTime: "{0} min read",
  /** The toolbar while the user's writing waits to be shared, and once it is (the short one in a narrow canvas). */
  saving: "Saving…",
  saved: "Saved for the agent",
  savedShort: "Saved",
  /** Beside the badge: never published, published, or changed since. */
  draft: "Draft",
  published: "Published",
  unpublished: "Unpublished changes",
  /** The Publish button, the first time and after. */
  publish: "Publish",
  publishing: "Publishing…",
  update: "Update",
  updating: "Updating…",
  /** Publishing failed: (why). */
  publishFailed: "Couldn't publish: {0} Your draft is saved.",
  /** Why, when onPublish doesn't say. */
  publishError: "Something went wrong.",
  /** Read out once it is published. */
  publishDone: "Published.",
  /** On a block the agent changed, until the user changes it. */
  edited: "Edited by the agent",
  /** In the toolbar, and read out: (the title changed, the summary changed, how many blocks changed). */
  agentEdited: (title: boolean, subtitle: boolean, blocks: number) => {
    const what = [title && "the title", subtitle && "the summary", blocks > 0 && `${blocks} ${blocks === 1 ? "block" : "blocks"}`].filter(Boolean);
    return `The agent edited ${what.length > 1 ? `${what.slice(0, -1).join(", ")} and ` : ""}${what[what.length - 1]}`;
  },
  add: "Add a paragraph",
  /** Under the article: (the three shortcuts). */
  hint: "Type {0} for a heading, {1} for a list, {2} for a quote. I see your changes with your next message.",
  /** The list of headings beside a wide canvas. */
  outline: "On this page",
  /** The states. */
  loading: "Loading the article…",
  /** The card: (the kind, the reading time, published or draft). */
  cardSubtitle: "{0} · {1} · {2}",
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

export const articleParts = [
  "page", "bar", "toolbar", "type", "tool", "menu", "menuTool", "linkbox", "linkinput", "linkerror", "note", "words", "share", "publish", "alert",
  "doc", "eyebrow", "breadcrumb", "status", "title", "subtitle", "byline", "tags", "tag", "body", "block", "mark", "edit", "add", "hint", "outline",
] as const;
