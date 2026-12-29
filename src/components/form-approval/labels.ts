/** Every word FormApproval shows or reads out (English defaults). "{name}" placeholders; a function works too. */
export const formApprovalLabels = {
  /** The badge in the header when the agent filled fields in. */
  drafted: "Drafted",
  /** The badge's tooltip. */
  draftedTitle: "{count} fields filled in by the agent",
  /** The badge's tooltip for one field. */
  draftedTitleOne: "1 field filled in by the agent",
  /** The mark on a field the agent filled in. */
  suggested: "Suggested",
  /** That mark's tooltip. */
  suggestedTitle: "Filled in by the agent. Check it.",
  /** The mark once the user changed the field. */
  edited: "Edited",
  /** That mark's tooltip: the agent's value. */
  editedTitle: "The agent suggested: {value}",
  /** In place of an empty value in that tooltip. */
  emptyValue: "(empty)",
  /** The empty choice of a select without a placeholder. */
  choose: "Choose…",
  /** In a choice with more than 8 options, which the user can search: nothing matches {query}, more than it draws {count}, and read out {count}. */
  optionNone: "Nothing matches “{query}”.",
  optionMore: "{count} more. Type to find them.",
  optionCount: ({ count }: { count: number }) => (count === 1 ? "1 option" : `${count} options`),
  /** The list of the fields, read out where it scrolls. */
  fields: "Fields",
  /** A required field is empty. */
  required: "{field} is required",
  /** An email field holds something else. */
  email: "Enter a valid email",
  /** A number field holds something else. */
  number: "Enter a number",
  /** A date is only half typed. */
  date: "Enter a full date",
  /** Beside a required field that is still empty, in a chat. */
  needed: "Needed",
  /** Read before a value that opens for editing, in a chat. */
  edit: "Edit",
  /** Fields past the maximum. {count} */
  notShown: "and {count} more",
  /** Beside the buttons, where there is room. */
  approveHint: "Nothing is saved until you approve.",
  /** The submit button when data.submitLabel is not set. */
  save: "Save",
  /** The submit button while onSubmit runs (data.busyLabel wins). */
  busy: "Saving…",
  /** The cancel button (data.cancelLabel wins). */
  cancel: "Cancel",
  /** The cancel button while onCancel runs. */
  cancelling: "Cancelling…",
  /** Shown when onSubmit or onCancel failed without a message. */
  failed: "Couldn't save. Try again.",
  /** The receipt's title (data.receipt.title wins). */
  receiptTitle: "Saved",
  /** The receipt's line when there is no value to show. Not for a saved answer. */
  receiptSubtitle: "Just now",
  /** An empty value on the receipt. */
  notSet: "Not set",
  /** The receipt's link when data.receipt.link has no label. */
  open: "Open",
  /** The cancelled line (data.cancelledText wins). */
  cancelled: "Cancelled. Nothing was saved.",
  /** The same after a save that failed: it was sent, so the card doesn't say that nothing was saved. */
  cancelledAfter: "Cancelled.",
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

export const formApprovalParts = [
  "header", "icon", "title", "subtitle", "badge", "note", "fields", "row", "field", "label", "mark", "input", "fieldHint", "fieldError",
  "error", "actions", "hint", "cancel", "submit", "done", "receipt", "link", "cancelled",
] as const;
