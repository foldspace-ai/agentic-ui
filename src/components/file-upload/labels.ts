/** Every word FileUpload shows or reads out (English defaults). "{name}" placeholders; a function works too. */
export const fileUploadLabels = {
  /** The drop area: several files, or one. The second half is what a press does. */
  drop: "Drop files here",
  dropOne: "Drop a file here",
  browse: "or browse",
  /** Under it, from accept and maxSize. {accept} ("PDF, PNG or CSV", or "") {max} ("20 MB", or "") {single} */
  hint: ({ accept, max, single }: { accept: string; max: string; single: boolean }) =>
    [accept, max && `up to ${max}${single ? "" : " each"}`].filter(Boolean).join(", "),
  /** The kinds of files a whole type in accept stands for. */
  image: "images",
  video: "videos",
  audio: "audio files",
  text: "text files",
  /** Why a file can't be used: its type {accept}, its size {size} {max}, nothing in it, added before, one too many {max}. */
  fileType: "This type can't be used. Add {accept}.",
  fileSize: "{size} is too large. The most is {max}.",
  fileEmpty: "This file is empty.",
  fileDuplicate: "Already added.",
  fileCount: ({ max }: { max: number }) => (max === 1 ? "Only one file can be added." : `Only ${max} files can be added.`),
  /** The upload failed, and the app gave no reason. */
  fileFailed: "The upload stopped.",
  /** The user dropped a folder. */
  folder: "A folder can't be added. Open it and add the files in it.",
  /** Beside a file that is uploading: {done}, {size} ("5.4 of 8.4 MB"); without a size, {percent}. */
  uploading: "{done} of {size}",
  percent: "{percent}",
  /** Read out beside a file that is uploaded. */
  ready: "Ready",
  /** A file's buttons. {name} */
  remove: "Remove {name}",
  cancelFile: "Cancel {name}",
  retryFile: "Try {name} again",
  /** Beside the buttons: uploaded so far {count} {total}; all of them {count}; and how many can't be used {count}. */
  readyOf: "{count} of {total} ready",
  readyCount: "{count} ready",
  unusable: "{count} can't be used",
  /** Beside it while several files are on their way: how much of them all is uploaded {done}, {size} ("12 of 30 MB"), and the name of its bar. */
  total: "{done} of {size}",
  totalName: "All files",
  /** Beside it while several are on their way: stops them all. */
  stopAll: "Stop all",
  /** The button (data.submitLabel wins) {count}: 0 before there is a file; and while onSubmit runs (data.busyLabel wins). */
  submit: ({ count }: { count: number }) => (count === 0 ? "Use files" : count === 1 ? "Use 1 file" : `Use ${count} files`),
  busy: "Sending…",
  /** The cancel button (data.cancelLabel wins), and while onCancel runs. */
  cancel: "Cancel",
  cancelling: "Cancelling…",
  /** Shown when onSubmit or onCancel failed without a message. */
  failed: "That didn't go through. Your files are still here. Try again.",
  /** The receipt's title (data.doneText wins) {count}, its text after the first two of more than three names {count}, and its link. */
  done: ({ count }: { count: number }) => (count === 1 ? "1 file added" : `${count} files added`),
  more: "{count} more",
  open: "Open",
  /** After a cancel: the title, and the text (data.cancelledText wins). */
  cancelled: "Cancelled",
  nothing: "No file was added.",
};

export const fileUploadParts = ["header", "title", "subtitle", "note", "steps", "template", "drop", "files", "error", "state", "actions", "status", "total", "progress", "stop", "cancel", "submit", "done", "cancelled"] as const;
