import type { CancelledAnswer } from "../../core/settle.ts";
import type { BaseProps, LabelValue, Outcome, WebMcpTool } from "../../core/types.ts";
import type { SETTLE_LABELS, STATE_LABELS } from "../../core/state.ts";
import type { askUserQuestionLabels, askUserQuestionParts } from "./labels.ts";

export interface AskOption {
  /** What the user reads, and what onSubmit gets. */
  label: string;
  /** One line under the label. */
  description?: string;
}

export interface AskQuestion {
  /** The question, as the agent would ask it. */
  question: string;
  /** One or two words: the question's name in the steps, and in the answer. Default: Question 1, Question 2, … */
  header?: string;
  /**
   * 1–4 options, the likely ones first. Under them the user can always write an answer of their own.
   * @maxItems 4
   */
  options: AskOption[];
  /** The user can choose several. Default: false, one. */
  multiSelect?: boolean;
}

/** AskUserQuestion data: what the agent needs to know before it goes on. */
export interface AskUserQuestionData {
  /**
   * 1–4 questions, one on a page.
   * @maxItems 4
   */
  questions: AskQuestion[];
}

/** One question's answer. Skipped, or what was chosen and written. */
export interface AskAnswer {
  /** The question's header. */
  header: string;
  /** The labels of the chosen options, in the options' order. Empty when the user only wrote their own answer. */
  selected?: string[];
  /** What the user wrote. */
  otherText?: string;
  /** The user skipped this question. */
  skipped?: true;
}

/** One answer per question, in the questions' order. At least one of them isn't skipped. */
export interface AskUserQuestionResult {
  answers: AskAnswer[];
}

export type AskUserQuestionPart = (typeof askUserQuestionParts)[number] | "root" | "card";
export type AskUserQuestionLabel = keyof typeof askUserQuestionLabels | keyof typeof STATE_LABELS | keyof typeof SETTLE_LABELS;

export interface AskUserQuestionProps extends BaseProps<AskUserQuestionData> {
  labels?: Partial<Record<AskUserQuestionLabel, LabelValue>>;
  classNames?: Partial<Record<AskUserQuestionPart, string>>;
  /**
   * The answer your app saved, for a card the user already answered (a chat opened again): what onSubmit got, or
   * { cancelled: true }. The questions with their answers, no buttons, no callback and no event. It wins over state and
   * over an answer on its way.
   */
  answer?: AskUserQuestionResult | CancelledAnswer;
  /**
   * In a browser with WebMCP, an agent outside the page can fill this card in, and the user presses the button. On by
   * default. false: off; { name, description }: your words for the tool; { submit: true }: the agent also sends it.
   */
  webmcp?: boolean | WebMcpTool;
  /**
   * The user went through the questions and answered at least one. Pass the answers to the agent that waits. Return a
   * Promise: the card is busy until it settles. Rejects: the card stays open with the answers and the error's message.
   * An {@link Outcome} says more: not confirmed (also an error named "TimeoutError"), or failed.
   */
  onSubmit?(result: AskUserQuestionResult): void | Outcome | Promise<void | Outcome>;
  /**
   * The answers were sent and no reply came, and the user pressed "Check for me": look up whether they arrived, and
   * return the outcome. Without this callback the card only says that it isn't known.
   */
  onCheck?(result: AskUserQuestionResult): void | Outcome | Promise<void | Outcome>;
  /** The user skipped every question. The same as onSubmit: a Promise keeps the card busy, a rejection keeps it open with the error. */
  onCancel?(): void | Promise<void>;
}
