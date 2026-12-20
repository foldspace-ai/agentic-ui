import type { CancelledAnswer } from "../../core/settle.ts";
import type { BaseProps, LabelValue, Outcome, WebMcpTool } from "../../core/types.ts";
import type { SETTLE_LABELS, STATE_LABELS } from "../../core/state.ts";
import type { checklistLabels, checklistParts } from "./labels.ts";

export interface ChecklistItem {
  /** What onSubmit gets. A row without an id is skipped. */
  id: string;
  label: string;
  /** At the end of the row: an amount, a date, a status, as it should read. */
  meta?: string;
  /** Ticked at first: the agent's suggestion. The user can change it. */
  checked?: boolean;
  /** With data.value: what its field holds at first. */
  value?: string | number;
  /** Shown, but can't be ticked. */
  disabled?: boolean;
  /** With disabled: why it can't be ticked. */
  reason?: string;
}

/** One value the user gives each ticked row. */
export interface ChecklistValue {
  type: "number" | "text" | "select";
  /** What it is, e.g. "Quantity": the field's accessible name, with the row's label. */
  label: string;
  /** For a number: the least and the most that can be entered. */
  min?: number;
  max?: number;
  /** For a select. */
  options?: { value: string; label: string }[];
}

/** Checklist data: the rows the user ticks. The agent waits for them. */
export interface ChecklistData {
  /** The card's title, e.g. "Add to the order". */
  title: string;
  /** One line under the title. */
  subtitle?: string;
  /** The agent's one line above the rows, e.g. why some are ticked. */
  note?: string;
  /**
   * The rows; more are cut, and the card says how many. 8 or more get a search.
   * @maxItems 200
   */
  items: ChecklistItem[];
  /** Each row has a field of its own, which the user fills for the rows they tick. */
  value?: ChecklistValue;
  /** The least the user has to tick. Default: 1. */
  min?: number;
  /** The most the user can tick. Default: all of them. */
  max?: number;
  /** The button, with {count} for how many are ticked, e.g. "Add {count} items". Default: Use 7 items. */
  submitLabel?: string;
  /** The button for exactly one, e.g. "Add 1 item". Default: submitLabel. */
  submitOneLabel?: string;
  /** While onSubmit runs, e.g. "Adding…". */
  busyLabel?: string;
  /** Default: Cancel. */
  cancelLabel?: string;
  /** The receipt's title, with {count}, e.g. "{count} items added". Default: 7 items chosen. */
  doneText?: string;
  /** The receipt's title for exactly one. Default: doneText. */
  doneOneText?: string;
  /** The receipt's text after a cancel. Default: Nothing was chosen. */
  cancelledText?: string;
}

/** The rows the user ticked, in the rows' order. */
export interface ChecklistResult {
  /** Their ids. */
  selected: string[];
  /** Their labels. */
  labels: string[];
  /** With data.value: what the user entered, by id. A number for a number field. */
  values?: Record<string, string | number>;
  /** The second try of the rows that didn't go through, and only those. */
  retry?: true;
}

export type ChecklistPart = (typeof checklistParts)[number] | "root" | "card";
export type ChecklistLabel = keyof typeof checklistLabels | keyof typeof STATE_LABELS | keyof typeof SETTLE_LABELS;

export interface ChecklistProps extends BaseProps<ChecklistData> {
  labels?: Partial<Record<ChecklistLabel, LabelValue>>;
  classNames?: Partial<Record<ChecklistPart, string>>;
  /**
   * The answer your app saved, for a card the user already answered (a chat opened again): what onSubmit got, or
   * { cancelled: true }. One line, no buttons, no callback and no event. It wins over state and over an answer on its way.
   */
  answer?: { selected: string[]; labels?: string[]; values?: Record<string, string | number> } | CancelledAnswer;
  /**
   * In a browser with WebMCP, an agent outside the page can fill this card in, and the user presses the button. On by
   * default. false: off; { name, description }: your words for the tool; { submit: true }: the agent also sends it.
   */
  webmcp?: boolean | WebMcpTool;
  /**
   * The user ticked the rows and pressed the button. Act on them here. Return a Promise: the card is busy until it settles, and
   * shows how far you are when you call `progress(done, label)` as you go (`label`: the row you are on). Rejects: the card stays
   * open with the ticks and the error's message. Resolves (or returns nothing): a receipt.
   * An {@link Outcome} says more: partly done (which rows, and why: the user can try only those again), not confirmed (also an
   * error named "TimeoutError"), or failed with a message per row id.
   */
  onSubmit?(result: ChecklistResult, how: { progress(done: number, label?: string): void }): void | Outcome | Promise<void | Outcome>;
  /**
   * The answer was sent and no reply came, and the user pressed "Check for me": look up whether it happened, and return
   * the outcome. Without this callback the card only says that it isn't known.
   */
  onCheck?(result: ChecklistResult): void | Outcome | Promise<void | Outcome>;
  /** The user cancelled. The same as onSubmit: a Promise keeps the card busy, a rejection keeps it open with the error. */
  onCancel?(): void | Promise<void>;
}
