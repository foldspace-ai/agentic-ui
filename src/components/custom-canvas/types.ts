import type { BaseProps, LabelValue } from "../../core/types.ts";
import type { STATE_LABELS } from "../../core/state.ts";
import type { customLabels, customParts } from "./labels.ts";
import type { OpensCanvas } from "../../primitives/CanvasCard.ts";

/** One row of a keyValue or checklist block. */
export interface CustomCanvasItem {
  /** Unique within the block. Keep it when you change the row, so the canvas can mark what changed. */
  id: string;
  /** The row's name ("Window") or the thing to do ("Export the audit log"). A row without a label is skipped. */
  label: string;
  /** keyValue: the value, as text. Empty or missing: "Not set". */
  value?: string;
  /** checklist: ticked. */
  done?: boolean;
  /** A muted line under the label or the value. */
  hint?: string;
}

/** One piece of the canvas's body. */
export interface CustomCanvasBlock {
  /** Unique within the canvas. Keep it when you change the block, so the canvas can mark what changed. */
  id: string;
  /** heading, text (paragraphs), keyValue (label and value rows), checklist (things the user ticks), callout (a note with a tone) or table. */
  type: "heading" | "text" | "keyValue" | "checklist" | "callout" | "table";
  /** heading, text and callout: the text. Line breaks are kept. */
  text?: string;
  /**
   * keyValue and checklist: the rows, up to 50; more are cut.
   * @maxItems 50
   */
  items?: CustomCanvasItem[];
  /**
   * table: its rows, each a list of cells as text, up to 100; more are not shown (and stay in the data).
   * @maxItems 100
   */
  rows?: string[][];
  /** table: the first row names the columns. Default true. */
  header?: boolean;
  /** callout: info (default), success, warning or error. */
  tone?: "info" | "success" | "warning" | "error";
  /** text, keyValue and table (not its header row): the user can edit it in place. A checklist can always be ticked. */
  editable?: boolean;
}

/** The status badge beside the eyebrow. */
export interface CustomCanvasStatus {
  label: string;
  /** Default: neutral. */
  tone?: "neutral" | "primary" | "success" | "warning" | "error";
}

/** A button in the footer. */
export interface CustomCanvasButton {
  /** What onAction receives. */
  id: string;
  label: string;
  /** The filled button. Default: outlined. */
  primary?: boolean;
}

/** CustomCanvas data: a title and the blocks the user and the agent shape together. Keep it small (about 3 KB): the agent reads all of it. */
export interface CustomCanvasData {
  /** The canvas's title where you show it (up to 80 characters). Default: title. */
  canvasTitle?: string;
  /** The badge above the title, e.g. "Migration plan". Default "Canvas". */
  eyebrow?: string;
  /** What this is, e.g. "Move the EU workspace to Frankfurt". */
  title: string;
  /** One or two lines under the title. */
  subtitle?: string;
  /** A status badge beside the eyebrow, e.g. Draft. */
  status?: CustomCanvasStatus;
  /**
   * The body, top to bottom, up to 50 blocks; more are cut.
   * @maxItems 50
   */
  blocks: CustomCanvasBlock[];
  /**
   * Up to 4 footer buttons; more are cut. Pressing one fires onAction with its id. The last primary one is the main action.
   * @maxItems 4
   */
  buttons?: CustomCanvasButton[];
  /** A line in the footer, e.g. who decides what. */
  footnote?: string;
}

export type CustomCanvasPart = (typeof customParts)[number] | "root" | "card";
export type CustomCanvasLabel = keyof typeof customLabels | keyof typeof STATE_LABELS;

export interface CustomCanvasProps extends BaseProps<CustomCanvasData> {
  labels?: Partial<Record<CustomCanvasLabel, LabelValue>>;
  classNames?: Partial<Record<CustomCanvasPart, string>>;
  /**
   * The user pressed a footer button. data is the canvas as they see it, with everything they wrote. Return a Promise to
   * keep the button busy; resolve with the fields to change (a new status, say) and they are drawn and reported through
   * onDataChange; throw (or reject) to show why it didn't work.
   */
  onAction?(detail: { id: string; data: CustomCanvasData }): void | Partial<CustomCanvasData> | Promise<void | Partial<CustomCanvasData>>;
}

/** CustomCanvas.Card: an optional small box for a chat that has none of its own (title, one line of state, and Open with onOpen). */
export interface CustomCanvasCardProps extends CustomCanvasProps, OpensCanvas {}
