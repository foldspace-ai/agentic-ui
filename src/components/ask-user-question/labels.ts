/** Every word AskUserQuestion shows or reads out (English defaults). "{name}" placeholders; a function works too. */
export const askUserQuestionLabels = {
  /** The name of a question without a header. {number} */
  unnamed: "Question {number}",
  /** Under a question with several choices. */
  chooseAny: "Choose all that apply",
  /** The user's own answer, and in its empty field. */
  other: "Other",
  otherPlaceholder: "Type your own answer here",
  /** Beside the buttons, with more than one question. {number} {total} */
  progress: "{number} of {total}",
  /** The buttons. */
  skip: "Skip",
  back: "Back",
  next: "Next",
  submit: "Submit",
  /** The button while onSubmit runs, and the one while onCancel runs. */
  busy: "Sending…",
  cancelling: "Skipping…",
  /** The cross: it skips this question and the ones after it. */
  close: "Close",
  /** Shown when onSubmit or onCancel failed without a message. */
  failed: "That didn't go through. Try once more.",
  /** After the answer, in place of one. */
  skipped: "Skipped",
};

export const askUserQuestionParts = [
  "steps", "step", "close", "title", "index", "question", "hint", "list", "option", "name", "description", "number", "own", "error",
  "actions", "progress", "skip", "back", "next", "done", "cancelled", "item",
] as const;
