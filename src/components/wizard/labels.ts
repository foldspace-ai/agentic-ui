/** Every word Wizard shows or reads out (English defaults). "{name}" placeholders; a function works too. */
export const wizardLabels = {
  /** Where the user is. */
  step: "Step {step} of {steps}",
  /** The button to the next step. */
  next: "Next",
  /** The same button when the user came from the review to change something. */
  toReview: "Back to review",
  /** The button to the step before. */
  back: "Back",
  /** On a step the user can skip: the mark beside its name, the button, and on the review what stands in place of its values. */
  optional: "Optional",
  skip: "Skip",
  skipped: "Skipped",
  /** Read out when a step has one problem. */
  attentionOne: "1 field needs attention.",
  /** Read out when a step has more. */
  attention: "{count} fields need attention.",
  /** The empty choice of a select without a placeholder. */
  choose: "Choose…",
  /** In a choice with more than 8 options, which the user can search: nothing matches {query}, more than it draws {count}, and read out {count}. */
  optionNone: "Nothing matches “{query}”.",
  optionMore: "{count} more. Type to find them.",
  optionCount: ({ count }: { count: number }) => (count === 1 ? "1 option" : `${count} options`),
  /** A required field is empty. */
  required: "{field} is required",
  /** Nothing is chosen in a required checks field. */
  chooseOne: "Choose at least one",
  /** An email field holds something else. */
  email: "Enter a valid email",
  /** A url field holds something else. */
  url: "Enter a full URL, starting with https://",
  /** A number field holds something else. */
  number: "Enter a number",
  /** The value doesn't match the field's pattern (field.patternMessage wins). */
  pattern: "Check the format",
  /** The review's heading (data.reviewTitle wins). */
  review: "Review",
  /** The line under it (data.reviewDescription wins). */
  reviewText: "Check your answers. Nothing is created until you confirm.",
  /** The button of a group on the review. */
  edit: "Edit",
  /** What it is called for a screen reader. */
  editStep: "Edit {step}",
  /** A switch that is on, on the review. */
  on: "On",
  /** A switch that is off. */
  off: "Off",
  /** A checks field with nothing chosen. */
  none: "None",
  /** Steps or fields past the maximum. {count} */
  notShown: "and {count} more",
  /** An empty value. */
  notSet: "Not set",
  /** The submit button (data.submitLabel wins). */
  submit: "Create",
  /** The submit button while onSubmit runs (data.busyLabel wins). */
  busy: "Saving…",
  /** The close button, which cancels (data.cancelLabel wins). */
  cancel: "Cancel setup",
  /** The same while onCancel runs. */
  cancelling: "Cancelling…",
  /** Shown when onSubmit or onCancel failed without a message. */
  failed: "Couldn't save. Try again.",
  /** The receipt's title (data.receipt.title wins). */
  receiptTitle: "Done",
  /** The receipt's line when there is no value to show. Not for a saved answer. */
  receiptSubtitle: "Created now",
  /** The receipt's link when data.receipt.link has no label. */
  open: "Open",
  /** The cancelled line (data.cancelledText wins). */
  cancelled: "Cancelled. Nothing was created.",
  /** The same after a save that failed: it was sent, so the card doesn't say that nothing was created. */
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
  /** On the review, while a file is on its way. */
  fileOnWay: "Still uploading",
  /** The user wants to send it, and a file is on its way or its upload failed. */
  fileWait: "Not every file is uploaded. Wait for it, try it again or remove it.",
};

export const wizardParts = [
  "header", "icon", "title", "subtitle", "close", "progress", "count", "bar", "seg", "stage", "step", "stepTitle", "optional", "stepDescription", "fields", "field", "label",
  "input", "cards", "segments", "option", "toggle", "fieldHint", "fieldError", "live", "review", "group", "groupTitle", "edit", "values", "skipped", "error", "actions", "back", "skip", "next", "submit",
  "cancel", "done", "receipt", "link", "cancelled",
] as const;
