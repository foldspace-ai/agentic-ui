import type { CancelledAnswer } from "../../core/settle.ts";
import type { BaseProps, IconName, LabelValue, NumberFormat, Outcome } from "../../core/types.ts";
import type { SETTLE_LABELS, STATE_LABELS } from "../../core/state.ts";
import type { compareLabels, compareParts } from "./labels.ts";

/** One value: a text, a number, true / false, or null when the item doesn't offer it. */
export type CompareValue = string | number | boolean | null;

export interface ComparisonItem {
  /** The key of this item's value in every row, and what onSubmit gets. An item without an id is skipped. */
  id: string;
  /** The column's heading: the plan, vendor, version or offer. */
  name: string;
  /** The headline figure under the name, as it should read, e.g. "$29". */
  price?: string;
  /** A small line under the price, e.g. "per seat / mo". */
  priceSub?: string;
  /** A few words under the price: columns are narrow in a chat. */
  description?: string;
  /** With selectable: why it can't be chosen, shown under its name, e.g. "Up to 5 seats". */
  disabledReason?: string;
}

export interface ComparisonRow {
  /** The attribute, e.g. "Storage". */
  label: string;
  /** One value per item id. A missing one, or null, shows as not included. */
  values: Record<string, CompareValue>;
  /** How the values draw. Default: from the value itself. "rating": stars, out of max. */
  kind?: "text" | "number" | "boolean" | "rating";
  /** How a number shows (currency, percent, compact). Default: as it is, with all its decimals. */
  format?: NumberFormat;
  /** After a number, e.g. "GB" or "days". */
  unit?: string;
  /** The rating's scale, 10 at most. Default: 5. */
  max?: number;
  /** Which value is best in the row: it gets a star, read out as "best". Leave it out when neither is better. */
  better?: "higher" | "lower";
  /** A few words under the label, e.g. "per month". */
  hint?: string;
  /** Starts a section above this row, e.g. "Security". */
  group?: string;
}

/** Comparison data: 2–4 options side by side. With selectable, the user chooses one and the agent waits for it. */
export interface ComparisonData {
  /** The card's title, e.g. "Compare plans". */
  title: string;
  /** One line under the title, e.g. "Billed monthly · prices per seat". */
  subtitle?: string;
  /** The title's icon, where the card has the room of a page. Default: table. */
  icon?: IconName;
  /**
   * 2–4 options, one column each, in this order. Past the fourth, the card says how many more there are.
   * @maxItems 4
   */
  items: ComparisonItem[];
  /**
   * The attributes, top to bottom, the ones that decide first: a chat shows 5 on a page, the ones that differ first, with arrows. Best with 4–12.
   * Past 40, the card says how many more there are.
   * @maxItems 40
   */
  rows: ComparisonRow[];
  /**
   * The option the agent recommends, by id, and why in one sentence. Its name is beside the title, its column is highlighted,
   * and with selectable it is marked already. The reason shows with all the rows: in a chat, say it in your message too.
   */
  recommended?: { id: string; reason: string };
  /** Beside the title, before the recommended option's name, e.g. "Best fit". Default: Recommended. */
  recommendedLabel?: string;
  /** Start with the rows that are the same everywhere hidden. The user can show them. */
  onlyDifferences?: boolean;
  /** The user marks a column and presses the button: the card waits for the choice (onSubmit or onCancel). Default: false, read-only. */
  selectable?: boolean;
  /** The button, before the marked option's name: "Switch to" reads "Switch to Team". Default: Choose. */
  chooseLabel?: string;
  /** The button while onSubmit runs, e.g. "Switching…". */
  busyLabel?: string;
  /** With selectable: the way out. Default: None of these. */
  cancelLabel?: string;
  /** After the choice, before the option's name. Default: You chose. */
  receiptLabel?: string;
  /** After the way out. Default: Nothing chosen. Nothing changed. */
  cancelledText?: string;
  /** A short note under the table, e.g. "Prices include fuel surcharge". */
  footnote?: string;
  /** A link under the table, e.g. to the full offer in your app. Not shown with selectable: the way out takes its place. */
  link?: {
    label: string;
    /**
     * Unsafe URLs (javascript:, …) are dropped.
     * @format safe-url
     */
    href: string;
  };
}

/** What the user chose. */
export interface ComparisonResult {
  /** The option's id. */
  chosen: string;
  /** The option's name. */
  label: string;
  /** A second try, after it went through only partly. */
  retry?: true;
}

export type ComparisonPart = (typeof compareParts)[number] | "root" | "card";
export type ComparisonLabel = keyof typeof compareLabels | keyof typeof STATE_LABELS | keyof typeof SETTLE_LABELS;

export interface ComparisonProps extends BaseProps<ComparisonData> {
  labels?: Partial<Record<ComparisonLabel, LabelValue>>;
  classNames?: Partial<Record<ComparisonPart, string>>;
  /**
   * The answer your app saved, for a card the user already answered (a chat opened again): what onSubmit got, or
   * { cancelled: true }. One line, no buttons, no callback and no event. It wins over state and over an answer on its way.
   */
  answer?: { chosen: string; label?: string } | CancelledAnswer;
  /**
   * With data.selectable: the user chose an option. Make the change here. Return a Promise: the card is busy until it
   * settles. Rejects: the card stays open with the error's message. Resolves (or returns nothing): one line says what was chosen.
   * An {@link Outcome} says more: partly done, not confirmed (also an error named "TimeoutError"), or failed with a
   * message per field.
   */
  onSubmit?(result: ComparisonResult): void | Outcome | Promise<void | Outcome>;
  /**
   * The answer was sent and no reply came, and the user pressed "Check for me": look up whether it happened, and return
   * the outcome. Without this callback the card only says that it isn't known.
   */
  onCheck?(result: ComparisonResult): void | Outcome | Promise<void | Outcome>;
  /** With data.selectable: the user chose none. The same as onSubmit: a Promise keeps the card busy, a rejection keeps it open with the error. */
  onCancel?(): void | Promise<void>;
  /** The footer's link was clicked. Cancelable: return false (or preventDefault() on aui-link-click) to stay on the page. */
  onLinkClick?(detail: { label: string; href: string }): void | false;
}
