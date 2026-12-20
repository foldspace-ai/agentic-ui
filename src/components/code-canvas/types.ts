import type { BaseProps, LabelValue } from "../../core/types.ts";
import type { STATE_LABELS } from "../../core/state.ts";
import type { codeLabels, codeParts } from "./labels.ts";
import type { OpensCanvas } from "../../primitives/CanvasCard.ts";

export type CodeLanguage = "sql" | "json" | "formula" | "text";

/** How the last run went, so the agent can fix what failed. */
export interface CodeCanvasRun {
  /** Whether it ran. */
  ok: boolean;
  /** When (ISO 8601). */
  at: string;
  /** How many rows it returned. */
  rows?: number;
  /** Why it didn't run, as your onRun threw it. */
  error?: string;
}

/** CodeCanvas data: the code the user and the agent write together. Keep the code small (about 2.5 KB): the agent reads and sends all of it. */
export interface CodeCanvasData {
  /** The canvas's title where you show it (up to 80 characters). Default: title. */
  canvasTitle?: string;
  /** What the code does, e.g. "Churned accounts last quarter". */
  title: string;
  /** One line under the title. */
  intro?: string;
  /** Colors the code and picks the built-in check: sql (one read-only query), json, formula (quotes and brackets) or text (no check). */
  language: CodeLanguage;
  /** The code. The user and the agent both write here; the agent sends it whole and keeps it valid. It is never run by the canvas. */
  code: string;
  /** The Run button. Default "Run". */
  runLabel?: string;
  /** Set by the canvas after each run, and shared: whether it worked, the row count or the error. */
  lastRun?: CodeCanvasRun;
}

/** What onRun gives back: rows for a table, or output text. */
export interface CodeCanvasResult {
  /** The column names. */
  columns?: string[];
  /** The rows, one value per column. The first 50 are shown. */
  rows?: (string | number | boolean | null)[][];
  /** Plain output instead of rows, e.g. a webhook's answer. */
  output?: string;
  /** A note beside the result, e.g. "First 50 of 1,204 rows". */
  note?: string;
}

/** A problem in the code: what is wrong, and on which line. */
export interface CodeCanvasProblem {
  /** What to fix, in plain words. */
  message: string;
  /** The line, from 1. */
  line?: number;
}

export type CodeCanvasPart = (typeof codeParts)[number] | "root" | "card";
export type CodeCanvasLabel = keyof typeof codeLabels | keyof typeof STATE_LABELS;

export interface CodeCanvasProps extends BaseProps<CodeCanvasData> {
  labels?: Partial<Record<CodeCanvasLabel, LabelValue>>;
  classNames?: Partial<Record<CodeCanvasPart, string>>;
  /**
   * The user pressed Run (or Ctrl/⌘ + Enter) and the code is valid: run a preview in your app and resolve with the rows or
   * the output. Throw (or reject) to show why it didn't run; "line 7" in the message points at the line. The canvas never
   * runs code itself. Without onRun the Run button is off. On the tag, set it with update({ onRun }).
   */
  onRun?(detail: { code: string; language: CodeLanguage }): void | CodeCanvasResult | Promise<void | CodeCanvasResult>;
  /**
   * The user pressed Save and the code is valid: save it in your app. Throw (or reject) to show why it wasn't saved.
   * Without onSave there is no Save button. On the tag, set it with update({ onSave }).
   */
  onSave?(detail: { code: string; language: CodeLanguage }): void | Promise<void>;
  /**
   * Your own check (a parser, a dry run), after the built-in one finds nothing: while the user types, and before a run or a
   * save. Return the problem, or null when the code is valid. On the tag, set it with update({ onValidate }).
   */
  onValidate?(detail: { code: string; language: CodeLanguage }): void | null | CodeCanvasProblem | Promise<void | null | CodeCanvasProblem>;
}

/** CodeCanvas.Card: an optional small box for a chat that has none of its own (title, one line of state, and Open with onOpen). */
export interface CodeCanvasCardProps extends CodeCanvasProps, OpensCanvas {}
