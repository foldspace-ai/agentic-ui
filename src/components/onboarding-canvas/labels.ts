/** Every word OnboardingCanvas (and its Card) shows or reads out (English defaults). "{0}" / "{name}" placeholders; a function works too. */
export const onboardingLabels = {
  /** The badge above the title (data.eyebrow wins). */
  eyebrow: "Setup guide",
  /** The progress line, also on the card: (done, total). */
  progress: "{0} of {1} done",
  /** The progress bar's accessible name. */
  progressBar: "Setup progress",
  /** Next to the progress line: (minutes). */
  minutesLeft: "About {0} min left",
  /** The current step's tag. */
  upNext: "Up next",
  /** A done step's tag. */
  stepDone: "Done",
  /** A step's time: (minutes). */
  minutes: "{0} min",
  /** The current step's button when the step has no cta label. */
  showMe: "Show me where",
  /** The user marks the current step done. */
  markDone: "I've done this",
  /** Under a step your app checks off itself (step.auto). */
  auto: "Checks off by itself when you finish it",
  /** The last screen's title (data.doneTitle wins). */
  doneTitle: "You're all set",
  /** The last screen's text (data.doneText wins). */
  doneText: "Every step is done. Ask me anything about what to do next.",
  /** The last screen's button (fires onFinish). */
  finish: "Close guide",
  /** Shown when there is no step to show. */
  noSteps: "Nothing to set up",
  /** Where the canvas has no room (under 520 px): the line under its title. */
  onComputer: "Open on a computer",
  /** After the last step when there are more than 20: {count} */
  notShown: "and {count} more",
  /** The card's button while the guide is closed (with onOpen). */
  open: "Open",
  /** The card's button while the guide is open. */
  opened: "Opened",
  /** The card's line while the guide is open. */
  openBeside: "Open beside the chat",
  /** The button's accessible name. {action}: open or opened; {title} */
  openName: "{action} {title}",
  /** Read while the steps load. */
  loading: "Loading your setup steps…",
};

export const onboardingParts = [
  "page", "eyebrow", "title", "intro", "progress", "progressLabel", "count", "left", "steps", "step", "dot", "toggle",
  "stepTitle", "meta", "body", "detail", "actions", "cta", "markDone", "auto", "finished", "finishedTitle", "finishedText", "finish",
] as const;
