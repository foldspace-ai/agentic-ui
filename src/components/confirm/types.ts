import type { BaseProps, FailedItem, IconName, LabelValue, NumberFormat, Outcome, WebMcpTool } from "../../core/types.ts";
import type { SETTLE_LABELS, STATE_LABELS } from "../../core/state.ts";
import type { confirmLabels, confirmParts } from "./labels.ts";

/** One before/after row. A row without `to` shows as removed, one without `from` as new. */
export interface ConfirmChange {
  /** What changes, e.g. "Seats". For an added or removed item: the item's name. A row without a field is skipped. */
  field: string;
  /** The value now. Omit it for something new. */
  from?: string | number;
  /** The value after. Omit it for something removed. */
  to?: string | number;
  /** How a number value shows. */
  format?: NumberFormat;
}

/** Confirm data: before a consequential change, the user sees exactly what changes and confirms or cancels. */
export interface ConfirmData {
  /** Name the change, e.g. "Add 5 seats". */
  title: string;
  /** One line under the title, e.g. "Team plan · billed monthly". */
  subtitle?: string;
  /** The title's icon, where the card has a page's room (size "full") and in its empty and error states. Default: shield (alert when destructive). */
  icon?: IconName;
  /** One sentence: what happens when the user confirms. */
  summary: string;
  /** Before and after rows. In a chat they show 5 on a page (10 when there are more than 15), with arrows, and the button waits until every page was seen; 100 at most. */
  changes?: ConfirmChange[];
  /** One line on how far the change reaches, e.g. "Affects 42 contacts". */
  impact?: string;
  /** The impact line's icon. Default: info. */
  impactIcon?: IconName;
  /** "destructive": an alert note, an error-colored confirm button with a trash icon, optional type-to-confirm. */
  tone?: "default" | "destructive";
  /** Destructive: the alert note. Default "This can't be undone." */
  warning?: string;
  /** Destructive: the user types this word before the confirm button unlocks. */
  confirmWord?: string;
  /** Name the action, e.g. "Delete 3 automations", not "OK". */
  confirmLabel?: string;
  /** The confirm button while the change runs, e.g. "Deleting…". */
  busyLabel?: string;
  /** The cancel button. Default "Cancel". */
  cancelLabel?: string;
  /** The tag on a removed row. Default "Removed". */
  removedLabel?: string;
  /** What the card shows after the change went through. */
  done?: {
    title?: string;
    text?: string;
    /** A link on the done line. Unsafe URLs (javascript:, …) are dropped. */
    link?: {
      label: string;
      /** @format safe-url */
      href: string;
    };
  };
  /** The line the card shows after Cancel, e.g. "Cancelled. Your plan stays at 20 seats." */
  cancelledText?: string;
}

/** What onSubmit receives: the user confirmed. */
export interface ConfirmResult {
  confirmed: true;
  /** A second try, after some of it failed: only these ids. */
  retry?: true;
  only?: string[];
}

export type ConfirmPart = (typeof confirmParts)[number] | "root" | "card";
export type ConfirmLabel = keyof typeof confirmLabels | keyof typeof STATE_LABELS | keyof typeof SETTLE_LABELS;

export interface ConfirmProps extends BaseProps<ConfirmData> {
  labels?: Partial<Record<ConfirmLabel, LabelValue>>;
  classNames?: Partial<Record<ConfirmPart, string>>;
  /**
   * The answer your app saved, for a card the user already answered (a chat opened again). true: the done line; false:
   * the cancelled line. No buttons, no callback and no event, and it wins over state and over an answer on its way.
   * message: a line on the receipt. status "unknown" or "partial" (with done, total and failed, as in an Outcome): it
   * wasn't settled when you saved it, and the card goes on from there.
   */
  answer?: { confirmed: boolean; message?: string; status?: "done" | "unknown" | "partial"; done?: number; total?: number; failed?: FailedItem[] };
  /**
   * In a browser with WebMCP, an agent outside the page can ask this, and the user answers: always the user. On by default.
   * false: off; { name, description }: your words for the tool.
   */
  webmcp?: boolean | Omit<WebMcpTool, "submit">;
  /**
   * The user confirmed. Make the change here. Return a Promise: the card shows busy and disables both buttons until it
   * settles. Rejects: the card stays open and shows the error's message. Resolves (or returns nothing): the card shows
   * the done line and never fires again. Resolve to { url } to link the done line.
   * An {@link Outcome} says more: partly done, not confirmed (also an error named "TimeoutError"), or failed.
   */
  onSubmit?(result: ConfirmResult): void | Outcome | Promise<void | Outcome>;
  /**
   * The answer was sent and no reply came, and the user pressed "Check for me": look up whether it happened, and return
   * the outcome. Without this callback the card only says that it isn't known.
   */
  onCheck?(result: ConfirmResult): void | Outcome | Promise<void | Outcome>;
  /** The user cancelled. The same as onSubmit: a Promise keeps the card busy, a rejection keeps it open with the error. */
  onCancel?(): void | Promise<void>;
}
