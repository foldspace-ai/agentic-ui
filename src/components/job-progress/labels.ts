/** Every word JobProgress shows or reads out (English defaults). "{name}" placeholders; a function works too. */
export const jobProgressLabels = {
  /** The badge while the job runs. */
  running: "Running",
  /** The badge of a job that finished. */
  done: "Done",
  /** The badge of a job that finished with failed items. */
  partial: "Done with errors",
  /** The badge of a job that failed. */
  failed: "Failed",
  /** The badge of a job the user stopped. */
  cancelled: "Stopped",
  /** What is counted when data.unit is not set. */
  items: "items",
  /** The job's noun when data.jobNoun is not set. */
  job: "job",
  /** Beside the percent, and the bar's value as it is read out. {done}, {total}, {unit} */
  count: "{done} of {total} {unit}",
  /** The bar's value with failed items. {count}, {failed} */
  countFailed: "{count}, {failed} failed",
  /** The time since the start. {time} */
  elapsed: "{time} elapsed",
  /** The time a finished job took. {time} */
  took: "Took {time}",
  /** A time under a minute. {s} */
  seconds: "{s} s",
  /** A time in whole minutes. {m} */
  minutes: "{m} min",
  /** A time under an hour. {m}, {s} */
  minutesSeconds: "{m} min {s} s",
  /** A time in whole hours. {h} */
  hours: "{h} h",
  /** A time of an hour or more. {h}, {m} */
  hoursMinutes: "{h} h {m} min",
  /** The time left, when it is short. */
  underMinuteLeft: "Under a minute left",
  /** The time left in minutes. {n} */
  minutesLeft: "About {n} min left",
  /** The time left in hours. {n} */
  hoursLeft: "About {n} h left",
  /** Under the bar of a partly done job: its green part. {n} */
  keyDone: "{n} done",
  /** Under the bar of a partly done job: its striped part. {n} */
  keyFailed: "{n} failed",
  /** The steps' accessible name. */
  steps: "Steps",
  /** Read before a step's label. {n}, {status} */
  step: "Step {n}, {status}: ",
  /** A step that hasn't started, as it is read out. */
  stepPending: "Not started",
  /** The tag on the step that runs. */
  stepRunning: "Running",
  /** A finished step, as it is read out. */
  stepDone: "Done",
  /** The tag on a step that failed. */
  stepFailed: "Failed",
  /** The tag on a step that was skipped. */
  stepSkipped: "Skipped",
  /** A finished step with failed items, as it is read out. {n} */
  stepDoneFailed: "Done, {n} failed",
  /** Opens the steps of a job that is done. {n} */
  showSteps: "Show the {n} steps",
  /** In a chat: the step the job is at, or the one that failed. {n}, {total}, {label} */
  stepNow: "Step {n} of {total}: {label}",
  /** Beside it: opens all the steps. */
  openSteps: "Show steps",
  /** The same while they are open. */
  closeSteps: "Hide steps",
  /** The list of what failed, as it is read out. */
  failures: "What failed",
  /** Shows the rest of what failed. {total} */
  showAll: "Show all {total}",
  /** Puts it away again. */
  showLess: "Show less",
  /** Steps or failed items past the maximum. {count} */
  notShown: "and {count} more",
  /** Announced when a step starts. {n}, {total}, {label} */
  saidStep: "Step {n} of {total}: {label}.",
  /** Announced when a step fails; its detail follows. {label} */
  saidStepFailed: "{label} failed.",
  /** Announced when a step is skipped. {label} */
  saidStepSkipped: "{label} skipped.",
  /** Announced when a step ends with failed items. {label}, {n} */
  saidStepDoneFailed: "{label} done, {n} failed.",
  /** The result of a job that finished. {done}, {unit} */
  resultDone: "{done} {unit} done",
  /** The result of a job with failed items. {done}, {total}, {unit}, {failed} */
  resultPartial: "{done} of {total} {unit} done, {failed} failed",
  /** The result of a job that failed. {job} */
  resultFailed: "The {job} failed",
  /** The result of a job the user stopped. {done}, {total}, {unit} */
  resultCancelled: "Stopped at {done} of {total} {unit}",
  /** Beside Cancel while the job runs. */
  background: "Runs in the background. Keep chatting.",
  /** The button that asks to stop the job. {job} */
  cancel: "Cancel {job}",
  /** The question it asks. {job} */
  stopTitle: "Stop the {job}?",
  /** Under the question. {unit}, {Unit} (with a capital) */
  stopText: "{Unit} already done stay. The rest won't run.",
  /** Answers no: the job goes on. */
  keepGoing: "Keep going",
  /** Answers yes. {job} */
  stop: "Stop {job}",
  /** The same button while onCancel runs. */
  stopping: "Stopping…",
  /** Shown when onCancel failed without a message. {job} */
  stopError: "The {job} didn't stop. It's still running.",
  /** Runs the failed items of a partly done job again. {n}, {unit} */
  retryItems: "Retry {n} failed {unit}",
  /** Runs a failed job again. */
  retryJob: "Try again",
  /** Both while onRetryJob runs. */
  retryingJob: "Retrying…",
  /** Shown when onRetryJob failed without a message. */
  retryError: "That didn't start. Nothing changed. Try again in a minute.",
  /** The link to data.reportHref. */
  download: "Download error report",
};

export const jobProgressParts = [
  "header", "icon", "title", "subtitle", "badge", "meter", "percent", "count", "time", "bar", "key", "notice", "steps", "step", "stepLabel", "stepDetail", "stepTag",
  "toggle", "failure", "result", "resultTitle", "resultText", "link", "error", "actions", "hint", "question", "cancel", "keepGoing", "stop", "retry", "download",
] as const;
