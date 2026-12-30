import type { BaseProps, IconName, LabelValue, Outcome, WebMcpTool } from "../../core/types.ts";
import type { UploadedFile } from "../../primitives/upload.ts";
import type { SETTLE_LABELS, STATE_LABELS } from "../../core/state.ts";
import type { wizardLabels, wizardParts } from "./labels.ts";

/** One choice of a select, choice or checks field. */
export interface WizardOption {
  /** What onSubmit gets. */
  value: string;
  /** What the user sees. */
  label: string;
  /** A second line, on the option's card (choice and checks). */
  description?: string;
}

/** One field of a step. A field without an id or a label, and one whose id was used before (in any step), is skipped. */
export interface WizardField {
  /** The key of its value in onSubmit, e.g. "url". One per field, over all steps. */
  id: string;
  /** The field's name, e.g. "Endpoint URL". */
  label: string;
  /**
   * Default: text. "choice": one option (a row of buttons, or cards when an option has a description). "checks": several
   * options. "toggle": an on/off switch.
   */
  type?: "text" | "email" | "url" | "number" | "select" | "textarea" | "choice" | "checks" | "toggle" | "file";
  /** The starting value: an option's value for select and choice, a list of them for checks, true or false for toggle, a list of { id, name } for file. */
  value?: string | number | boolean | string[] | UploadedFile[];
  /** Has to be filled in. checks: at least one. */
  required?: boolean;
  /** select, choice, checks: the options. The first 300 are shown. */
  options?: WizardOption[];
  /** Shown while the field is empty. */
  placeholder?: string;
  /** A short line under the field. */
  hint?: string;
  /** A regular expression the whole value has to match, e.g. "[a-z0-9-]+". One that isn't valid is ignored. */
  pattern?: string;
  /** Shown when the value doesn't match the pattern. Default "Check the format". */
  patternMessage?: string;
  /** textarea: its lines while it is empty. Default 3. It grows with the text. */
  rows?: number;
  /** Monospace text: ids, URLs, event names. */
  mono?: boolean;
  /** file: the files that can be used, as on a file input: ".pdf,.png" or "image/*". Default: every file. */
  accept?: string;
  /** file: the largest one, in bytes. Default: any size. */
  maxSize?: number;
  /** file: the most files. Default: any number. */
  maxFiles?: number;
  /** Personal or secret: the value goes to onSubmit, never into a flow event (onTrack) or what the form leaves in the chat. */
  sensitive?: boolean;
}

/** One step: 2 to 4 fields that belong together. */
export interface WizardStep {
  /** Names the step in the flow events. One per step. */
  id: string;
  /** A short name: the step's heading, and its group on the review. */
  title: string;
  /** One line under the heading. */
  description?: string;
  /** The user can skip it: a Skip button beside Next. A skipped step's fields aren't in the submitted values. */
  optional?: boolean;
  /**
   * The step's fields, in order.
   * @maxItems 12
   */
  fields: WizardField[];
}

/** What the card shows after the setup was saved. */
export interface WizardReceipt {
  /** Default "Done". */
  title?: string;
  /** The line under it. Default: the values of the first fields. */
  subtitle?: string;
  /** The ids of the fields whose values make that line, in place of the subtitle. */
  fields?: string[];
  /** A link to what was created. A { url } from onSubmit wins. Unsafe URLs (javascript:, …) are dropped. */
  link?: {
    label: string;
    /** @format safe-url */
    href: string;
  };
}

/** Wizard data: a short setup in one card. A few small steps, a review of every answer, then one submit. */
export interface WizardData {
  /** Name what is set up, e.g. "New webhook". */
  title: string;
  /** One line under the title. */
  subtitle?: string;
  /** The title's icon, where the card has a page's room (size "full"). Default: sparkle. */
  icon?: IconName;
  /**
   * The steps, in order. The review comes after them by itself.
   * @minItems 1
   * @maxItems 8
   */
  steps: WizardStep[];
  /** The review's heading. Default "Review". */
  reviewTitle?: string;
  /** The line under it. Default "Check your answers. Nothing is created until you confirm." */
  reviewDescription?: string;
  /** Name the action, e.g. "Create webhook". Default "Create". */
  submitLabel?: string;
  /** The submit button while the save runs, e.g. "Creating…". */
  busyLabel?: string;
  /** What the close button is called (it cancels the setup). Default "Cancel setup". */
  cancelLabel?: string;
  /** The line the card shows after that. Default "Cancelled. Nothing was created." */
  cancelledText?: string;
  /** What the card shows after the setup was saved. */
  receipt?: WizardReceipt;
}

/** The values by field id: trimmed texts ("" for an empty one), a number as a number, a list for checks, true or false for toggle. */
export type WizardValues = Record<string, string | number | boolean | string[] | UploadedFile[]>;

/** What onSubmit receives: the user confirmed the review, with these values. */
export interface WizardResult {
  approved: true;
  values: WizardValues;
  /** A second try, after some of it failed: only these ids. */
  retry?: true;
  only?: string[];
}

export type WizardPart = (typeof wizardParts)[number] | "root" | "card";
export type WizardLabel = keyof typeof wizardLabels | keyof typeof STATE_LABELS | keyof typeof SETTLE_LABELS;

export interface WizardProps extends BaseProps<WizardData> {
  labels?: Partial<Record<WizardLabel, LabelValue>>;
  classNames?: Partial<Record<WizardPart, string>>;
  /**
   * The answer your app saved, for a setup the user already answered (a chat opened again). approved true: the receipt,
   * with the values; false: the cancelled line. No buttons, no callback and no event, and it wins over state and over an
   * answer on its way.
   */
  answer?: { approved: boolean; values?: WizardValues };
  /**
   * "tallest": every step is as high as the tallest one, so the buttons stay in the same place. "own": each step is as high
   * as what is in it, so a short step has no empty space and the buttons move.
   * @default "tallest"
   */
  stepHeight?: "tallest" | "own";
  /**
   * In a browser with WebMCP, an agent outside the page can fill this card in, and the user presses the button. On by
   * default. false: off; { name, description }: your words for the tool; { submit: true }: the agent also sends it.
   */
  webmcp?: boolean | WebMcpTool;
  /**
   * For fields of type "file": sends one file to your server as soon as the user adds it, and gives back how to find it
   * again: `{ id, url? }`. Needed: without it no file can be added. Call `progress` with how much is sent (0 to 1), and pass
   * `signal` to your request: it is aborted when the user takes the file away, or cancels. Rejects: the file says why, and
   * can be tried again; the form waits for it. Check the type and the size on your
   * server too. `field` is the id of the field the file is for.
   * @example
   * async (file, { signal }) => {
   *   const body = new FormData();
   *   body.append("file", file);
   *   const response = await fetch("/api/files", { method: "POST", body, signal }); // your server, for a field of type "file"
   *   if (!response.ok) throw new Error("The server didn't take it.");
   *   return response.json(); // { id: "file_81" }
   * }
   */
  onUpload?(file: File, how: { progress(part: number): void; signal: AbortSignal; field: string }): Promise<{ id: string; url?: string }> | { id: string; url?: string };
  /**
   * The user checked the review and confirmed. Save everything here. Return a Promise: the card shows busy and
   * everything in it is off until it settles. Rejects: the review stays with every answer and shows the error's message.
   * Resolves (or returns nothing): the card shows the receipt and never fires again. Resolve to { url } to link it.
   * An {@link Outcome} says more: partly done, not confirmed (also an error named "TimeoutError"), or failed with a
   * message per field.
   */
  onSubmit?(result: WizardResult): void | Outcome | Promise<void | Outcome>;
  /**
   * The answer was sent and no reply came, and the user pressed "Check for me": look up whether it happened, and return
   * the outcome. Without this callback the card only says that it isn't known.
   */
  onCheck?(result: WizardResult): void | Outcome | Promise<void | Outcome>;
  /** The user closed the setup. The same as onSubmit: a Promise keeps the card busy, a rejection keeps it open with the error. */
  onCancel?(): void | Promise<void>;
}
