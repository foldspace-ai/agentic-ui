import type { CancelledAnswer } from "../../core/settle.ts";
import type { BaseProps, IconName, LabelValue, Outcome, WebMcpTool } from "../../core/types.ts";
import type { SETTLE_LABELS, STATE_LABELS } from "../../core/state.ts";
import type { pickerLabels, pickerParts } from "./labels.ts";

export interface PickerOption {
  /** What onSubmit gets. An option without an id is skipped. */
  id: string;
  label: string;
  /** One line under the label. */
  description?: string;
  /** In front of the label. Not used when avatar is set. */
  icon?: IconName;
  /** For people, accounts and workspaces: an image URL, or 1–2 initials. */
  avatar?: string;
  /** At the end: a price, a time, a count, as it should read. */
  meta?: string;
  /** A small line under meta, e.g. "per month". */
  metaSub?: string;
  /** A short badge after the label, e.g. "Recommended". */
  badge?: string;
  /** Shown, but can't be chosen. */
  disabled?: boolean;
  /** With disabled: why it can't be chosen. Shown instead of the description. */
  disabledReason?: string;
}

/** The user's own answer, when none of the options suits. */
export interface PickerOther {
  /** The button. Default: None of these. */
  label?: string;
  /** Over the field it opens, e.g. "Name or email". Default: What would you like instead? */
  question?: string;
  /** In the empty field. */
  placeholder?: string;
}

/** Picker data: the options the user chooses from. The agent waits for the choice. */
export interface PickerData {
  /** The card's title, e.g. "Choose a plan". */
  title: string;
  /** One line under the title. */
  subtitle?: string;
  /** The title's icon, where the card has the room of a page. Default: check, or list with multiple. */
  icon?: IconName;
  /** The agent's one line above the options, e.g. why it recommends one, where the card has the room of a page. In a chat, say it in your message. */
  note?: string;
  /**
   * 2–100 options, the likely ones first: a chat starts with 4 or 5 and a button for the rest. From 8 there is a search above
   * them. Past 100, the card says how many more there are.
   * @maxItems 100
   */
  options: PickerOption[];
  /** The user can choose several. Default: false, one. */
  multiple?: boolean;
  /** With multiple: the most the user can choose. Default: all of them. */
  max?: number;
  /** The ids of the options chosen at first (the agent's suggestion). They are among the first rows. The user can change them. */
  selected?: string[];
  /** "grid": small tiles side by side, for short options such as time slots (label, description and badge show). Default: list. */
  layout?: "list" | "grid";
  /**
   * A button under the options for a user none of them suits: they write their own answer, and onSubmit gets it as `other`.
   * `{}` is enough. Leave it out when only the options are possible.
   */
  other?: PickerOther;
  /** The button. Default: Continue. */
  submitLabel?: string;
  /** The button while onSubmit runs, e.g. "Booking…". */
  busyLabel?: string;
  /** Default: Cancel. */
  cancelLabel?: string;
  /** In the empty search. Default: Search 8 options. */
  searchPlaceholder?: string;
  /** After the choice, before what was chosen. Default: You chose. */
  receiptLabel?: string;
  /** After a cancel. Default: Cancelled. Nothing was chosen. */
  cancelledText?: string;
}

/** What the user chose, in the options' order. One item unless data.multiple is on; none when they wrote their own answer. */
export interface PickerResult {
  /** The options' ids. */
  selected: string[];
  /** Their labels. */
  labels: string[];
  /** With data.other: what the user wrote instead of choosing. */
  other?: string;
  /** The second try of the options that didn't go through, and only those. */
  retry?: true;
}

export type PickerPart = (typeof pickerParts)[number] | "root" | "card";
export type PickerLabel = keyof typeof pickerLabels | keyof typeof STATE_LABELS | keyof typeof SETTLE_LABELS;

export interface PickerProps extends BaseProps<PickerData> {
  labels?: Partial<Record<PickerLabel, LabelValue>>;
  classNames?: Partial<Record<PickerPart, string>>;
  /**
   * The answer your app saved, for a card the user already answered (a chat opened again): what onSubmit got, or
   * { cancelled: true }. One line, no buttons, no callback and no event. It wins over state and over an answer on its way.
   */
  answer?: { selected: string[]; labels?: string[]; other?: string } | CancelledAnswer;
  /**
   * In a browser with WebMCP, an agent outside the page can fill this card in, and the user presses the button. On by
   * default. false: off; { name, description }: your words for the tool; { submit: true }: the agent also sends it.
   */
  webmcp?: boolean | WebMcpTool;
  /**
   * The user chose. Act on it here (reserve the slot, switch the plan). Return a Promise: the card is busy until it
   * settles. Rejects: the card stays open with the choice and the error's message. Resolves (or returns nothing): one line
   * says what was chosen.
   * An {@link Outcome} says more: partly done, not confirmed (also an error named "TimeoutError"), or failed, with a
   * message for the user's own answer in fields.other.
   */
  onSubmit?(result: PickerResult): void | Outcome | Promise<void | Outcome>;
  /**
   * The answer was sent and no reply came, and the user pressed "Check for me": look up whether it happened, and return
   * the outcome. Without this callback the card only says that it isn't known.
   */
  onCheck?(result: PickerResult): void | Outcome | Promise<void | Outcome>;
  /** The user cancelled. The same as onSubmit: a Promise keeps the card busy, a rejection keeps it open with the error. */
  onCancel?(): void | Promise<void>;
}
