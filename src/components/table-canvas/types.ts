import type { OpensCanvas } from "../../primitives/CanvasCard.ts";
import type { BaseProps, IconName, LabelValue, Outcome } from "../../core/types.ts";
import type { SETTLE_LABELS, STATE_LABELS } from "../../core/state.ts";
import type { tableCanvasLabels, tableCanvasParts } from "./labels.ts";

/** One column. One without an id or a label, and one whose id was used before, is skipped. */
export interface TableCanvasColumn {
  /** The key of this column in each row. Not "id": that is the row's own. */
  id: string;
  /** Header text. */
  label: string;
  /** How a cell is edited and checked. Default: text. */
  type?: "text" | "email" | "tel" | "url" | "number" | "select";
  /** An empty cell needs a fix. */
  required?: boolean;
  /** Two rows with the same value (case ignored) both need a fix, as for an email. */
  unique?: boolean;
  /** select: the choices. Any other value needs a fix. */
  options?: string[];
  /** Width in px, 60 to 600. Default: by type, 110 to 230. The columns grow together to fill a wider canvas. */
  width?: number;
  /** The header's icon. Default: by type. */
  icon?: IconName;
  /** Personal or secret. No cell ever goes into a flow event (onTrack), marked or not. */
  sensitive?: boolean;
}

/** One row: { id, <column id>: text }. */
export interface TableCanvasRow {
  /** Stable and unique: the table marks what the agent changed by it. */
  id: string;
  /** The cells by column id, as text. A cell that is left out is empty. */
  [column: string]: string;
}

/** What the table keeps after its rows were sent. */
export interface TableCanvasReceipt {
  /** How many rows were sent. */
  count: number;
  /** When (ISO 8601). */
  at: string;
  /**
   * The rows' page in your app, from onSubmit: the last screen links to it. Unsafe URLs (javascript:, …) are dropped.
   * @format safe-url
   */
  url?: string;
}

/** TableCanvas data: rows the user and the agent clean up together. 24 rows of 4 short columns are about 3 KB. */
export interface TableCanvasData {
  /** Above the table, e.g. "Review imported contacts". */
  title: string;
  /** One line under the title: where the rows came from. */
  intro?: string;
  /** The canvas's own title (up to 80 characters), for the app that shows it. */
  canvasTitle?: string;
  /** The badge above the title. Default "Table". */
  eyebrow?: string;
  /**
   * The columns, in order. The first one stays in sight when the table scrolls sideways.
   * @minItems 1
   * @maxItems 12
   */
  columns: TableCanvasColumn[];
  /**
   * The rows, in order, as many as there are. The user and the agent both change the cells. The table shows 50 on a
   * page; the filters, the order, the checks, "select all" and the submit take the rows of every page.
   */
  rows: TableCanvasRow[];
  /** Ids of the rows the user selected: "these rows" in the chat. Owner: user. */
  selected?: string[];
  /** Ids of the rows the user excluded: they aren't sent and need no fix. Owner: user. */
  skipped?: string[];
  /**
   * What a row is, one and many, e.g. ["contact", "contacts"]. Default: ["row", "rows"].
   * @minItems 2
   * @maxItems 2
   */
  noun?: string[];
  /** Name the action; {n} is the number of rows that go, e.g. "Import {n} contacts". Default "Import {n} rows". */
  submitLabel?: string;
  /** Set by the table after a successful submit. Owner: user. A table opened again with it shows its last screen. */
  submitted?: TableCanvasReceipt;
}

/** What onSubmit receives: every row but the excluded ones, all of them right. The cells by column id, trimmed texts. */
export interface TableCanvasResult {
  rows: TableCanvasRow[];
  /** A second try, after some rows failed: `rows` holds only those, as they are now, and `only` their ids. */
  retry?: true;
  only?: string[];
}

export type TableCanvasPart = (typeof tableCanvasParts)[number] | "root" | "card";
export type TableCanvasLabel = keyof typeof tableCanvasLabels | keyof typeof STATE_LABELS | keyof typeof SETTLE_LABELS;

export interface TableCanvasProps extends BaseProps<TableCanvasData> {
  labels?: Partial<Record<TableCanvasLabel, LabelValue>>;
  classNames?: Partial<Record<TableCanvasPart, string>>;
  /**
   * The user pressed the button and no row needs a fix. Save the rows here. Return a Promise: the table is busy until it
   * settles. Rejects: the table stays with every edit and shows the error's message. Resolves (or returns nothing): the
   * last screen, and data.submitted is set. Resolve to { url } to link the rows.
   * An {@link Outcome} says more. Partly done: give the failed rows' ids and why; they stay in the table with the
   * reason, the user can put them right, and the second try sends only those. Or not confirmed (also an error named
   * "TimeoutError").
   */
  onSubmit?(result: TableCanvasResult): void | Outcome | Promise<void | Outcome>;
  /**
   * The answer was sent and no reply came, and the user pressed "Check for me": look up whether it happened, and return
   * the outcome. Without this callback the canvas only says that it isn't known.
   */
  onCheck?(result: TableCanvasResult): void | Outcome | Promise<void | Outcome>;
  /** The user pressed the last screen's button. Close or remove the table. */
  onFinish?(): void;
}

/** TableCanvas.Card: an optional small box for a chat that has none of its own (title, one line of state, and Open with onOpen). */
export interface TableCanvasCardProps extends TableCanvasProps, OpensCanvas {}
