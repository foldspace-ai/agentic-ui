/** Every word FormCanvas (and its Card) shows or reads out (English defaults). "{name}" placeholders; a function works too. */
export const formCanvasLabels = {
  /** The badge above the title (data.eyebrow wins). */
  eyebrow: "Form",
  /** The note above the sections: how many fields the agent filled in. */
  filledIn: "{count} fields were filled in by the agent. Check them before you submit.",
  /** The same for one field. */
  filledInOne: "1 field was filled in by the agent. Check it before you submit.",
  /** The note's button: goes to the next of those fields. */
  review: "Review",
  /** Read out when the agent filled in fields while the form is open. */
  agentFilled: "The agent filled in {fields}.",
  /** The name of the section buttons. */
  sections: "Form sections",
  /** In a form with more than 8 fields: the search in their names ({count}), its button, and what is read out ({found}, {total}). */
  find: "Find one of {count} fields",
  clearFind: "Clear the search",
  found: "{found} of {total}",
  /** The switch beside it: only the required fields that are empty, and what is wrong. */
  onlyMissing: "Only what is missing",
  /** When no field is left: by the search ({term}), by the switch, and the button back. */
  noField: "No field is called “{term}”.",
  nothingMissing: "Nothing is missing.",
  everyField: "Show every field",
  /** A section's required fields that are filled in. */
  countRequired: "{done} of {total} required",
  /** The same, shorter (in the navigation and the footer). */
  count: "{done} of {total}",
  /** Every required field of a section is filled in. */
  complete: "Complete",
  /** A section without a required field. */
  optional: "Optional",
  /** After a submit: what is wrong in a section. */
  toFix: "{count} to fix",
  /** What a section's button is called for a screen reader. */
  sectionProgress: "{section}: {done} of {total} required fields filled in",
  /** The same once it is complete, has something to fix, or needs nothing: with the words the button shows. */
  sectionStatus: "{section}: {status}",
  /** The mark on a field the agent filled in. */
  suggested: "Suggested",
  /** That mark's tooltip. */
  suggestedTitle: "Filled in by the agent. Check it.",
  /** The mark once the user changed the field. */
  edited: "Edited",
  /** That mark's tooltip: the agent's value. */
  editedTitle: "The agent suggested: {value}",
  /** The empty choice of a select without a placeholder. */
  choose: "Choose…",
  /** In a choice with more than 8 options, which the user can search: nothing matches {query}, more than it draws {count}, and read out {count}. */
  optionNone: "Nothing matches “{query}”.",
  optionMore: "{count} more. Type to find them.",
  optionCount: ({ count }: { count: number }) => (count === 1 ? "1 option" : `${count} options`),
  /** A required field is empty. */
  required: "{field} is required",
  /** An email field holds something else. */
  email: "Enter an email, like name@company.com",
  /** A url field holds something else. */
  url: "Enter a web address, like company.com",
  /** A tel field holds something else. */
  tel: "Enter a phone number",
  /** A number field holds something else. */
  number: "Enter a number",
  /** A date is only half typed. */
  date: "Enter a full date",
  /** Beside the count in the footer. */
  requiredFields: "required fields filled in",
  /** The same on a narrow canvas. */
  requiredShort: "required",
  /** The progress bar's name. */
  progressBar: "Required fields filled in",
  /** In the footer after a submit: one field is wrong. */
  attentionOne: "1 field needs attention",
  /** The same when more are. */
  attention: "{count} fields need attention",
  /** In the footer: what the user types is handed over. */
  shared: "The agent sees what you fill in",
  /** The submit button (data.submitLabel wins). */
  submit: "Submit",
  /** The submit button while onSubmit runs (data.busyLabel wins). */
  busy: "Submitting…",
  /** Shown when onSubmit failed without a message. */
  failed: "Couldn't submit the form. Your answers are kept. Try again.",
  /** The last screen's title (data.doneTitle wins); also the card's line then. */
  submitted: "Submitted",
  /** The last screen's text (data.doneText wins). */
  submittedText: "You sent it. The agent can still read it, but can't change it.",
  /** An empty value on the last screen. */
  notSet: "Not set",
  /** The last screen's link to the record. */
  openRecord: "Open record",
  /** The last screen's button (fires onFinish). */
  finish: "Close",
  /** The card's line. */
  cardProgress: "{done} of {total} required fields filled in",
  /** The card's button while the form is closed. */
  open: "Open",
  /** The same while it is open. */
  opened: "Opened",
  /** Its line while it is open. */
  openBeside: "Open beside the chat",
  /** The button's accessible name. {action}: open or opened; {title} */
  openName: "{action} {title}",
  /** Where the canvas has no room (under 520 px): the line under its title. */
  onComputer: "Open on a computer",
  /** Shown when there is no section to show. */
  noSections: "Nothing to fill in",
  /** Read while the form loads. */
  loading: "Loading the form…",
  /** A file field's drop area: several files, or one. The second half is what a press does. */
  fileDrop: "Drop files here",
  fileDropOne: "Drop a file here",
  fileBrowse: "or browse",
  /** In it, what can be added, from accept and maxSize. {accept} ("PDF, PNG or CSV", or "") {max} ("20 MB", or "") {single} */
  fileHint: ({ accept, max, single }: { accept: string; max: string; single: boolean }) => [accept, max && `up to ${max}${single ? "" : " each"}`].filter(Boolean).join(", "),
  /** The kinds of files a whole type in accept stands for. */
  fileImage: "images",
  fileVideo: "videos",
  fileAudio: "audio files",
  fileText: "text files",
  /** Why a file can't be used: its type {accept}, its size {size} {max}, nothing in it, added before, one too many {max}, a folder. */
  fileType: "This type can't be used. Add {accept}.",
  fileSize: "{size} is too large. The most is {max}.",
  fileEmpty: "This file is empty.",
  fileDuplicate: "Already added.",
  fileCount: ({ max }: { max: number }) => (max === 1 ? "Only one file can be added." : `Only ${max} files can be added.`),
  fileFolder: "A folder can't be added. Open it and add the files in it.",
  /** The upload failed, and the app gave no reason. */
  fileFailed: "The upload stopped.",
  /** Beside a file that is uploading: {done}, {size} ("5.4 of 8.4 MB"); without a size, {percent}. */
  fileUploading: "{done} of {size}",
  filePercent: "{percent}",
  /** Read out beside a file that is uploaded. */
  fileReady: "Ready",
  /** A file's buttons. {name} */
  fileRemove: "Remove {name}",
  fileCancel: "Cancel {name}",
  fileRetry: "Try {name} again",
  /** The user wants to go on, and a file is on its way or its upload failed. */
  fileWait: "Not every file is uploaded. Wait for it, try it again or remove it.",
};

export const formCanvasParts = [
  "page", "eyebrow", "title", "intro", "note", "review", "layout", "find", "search", "onlyMissing", "noMatch", "nav", "navItem", "ring", "navTitle", "navMeta", "main",
  "section", "sectionHead", "sectionIcon", "sectionTitle", "sectionDescription", "count", "fields", "field", "label", "mark", "input", "fieldHint", "fieldError",
  "footer", "error", "progressText", "attention", "shared", "progress", "submit", "live",
  "finished", "finishedTitle", "finishedText", "receipt", "actions", "link", "finish",
] as const;
