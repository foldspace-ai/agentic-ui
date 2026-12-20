import type { BaseProps, IconName, LabelValue, NumberFormat, Outcome, WebMcpTool } from "../../core/types.ts";
import type { UploadedFile } from "../../primitives/upload.ts";
import type { SETTLE_LABELS, STATE_LABELS } from "../../core/state.ts";
import type { formApprovalLabels, formApprovalParts } from "./labels.ts";

/** One choice of a select field. */
export interface FormOption {
  /** What onSubmit gets. */
  value: string;
  /** What the user sees. */
  label: string;
}

/** One field of the form. A field without an id or a label, and one whose id was used before, is skipped. */
export interface FormField {
  /** The key of its value in onSubmit, e.g. "amount". One per field. */
  id: string;
  /** The field's name, e.g. "Close date". */
  label: string;
  /** Default: text. */
  type?: "text" | "email" | "number" | "date" | "select" | "textarea" | "file";
  /** The value now. A date as yyyy-mm-dd, a select as its option's value (or label), files as a list of { id, name }. */
  value?: string | number | UploadedFile[];
  /** The form can't be approved while it is empty. */
  required?: boolean;
  /** The agent filled this in: a dashed border and a "Suggested" mark until the user edits it. */
  aiFilled?: boolean;
  /** The full row in the two-column layout (a textarea and files always are). */
  wide?: boolean;
  /** select: the choices, as plain texts or { value, label }. The first 300 are shown. */
  options?: (string | FormOption)[];
  /** Shown while the field is empty. */
  placeholder?: string;
  /** A short line under the field, e.g. "Not mentioned on the call". */
  hint?: string;
  /** Shown inside the field, before the value, e.g. "$". Up to 8 characters. */
  prefix?: string;
  /** textarea: its lines while it is empty. Default 3. It grows with the text. */
  rows?: number;
  /** How a number shows on the receipt. */
  format?: NumberFormat;
  /** file: the files that can be used, as on a file input: ".pdf,.png" or "image/*". Default: every file. */
  accept?: string;
  /** file: the largest one, in bytes. Default: any size. */
  maxSize?: number;
  /** file: the most files. Default: any number. */
  maxFiles?: number;
  /** Personal or secret: the value goes to onSubmit, never into a flow event (onTrack) or what the form leaves in the chat. */
  sensitive?: boolean;
}

/** What the card shows after the form was saved. */
export interface FormReceipt {
  /** Default "Saved". */
  title?: string;
  /** The line under it. Default: the values of the first fields. */
  subtitle?: string;
  /** The ids of the fields whose values make that line, in place of the subtitle. */
  fields?: string[];
  /** A link to the saved record. A { url } from onSubmit wins. Unsafe URLs (javascript:, …) are dropped. */
  link?: {
    label: string;
    /** @format safe-url */
    href: string;
  };
}

/** FormApproval data: a create or edit form the agent drafted. Nothing is written until the user approves it. */
export interface FormApprovalData {
  /** Name the record, e.g. "New deal". */
  title: string;
  /** One line under the title, e.g. where the draft comes from. */
  subtitle?: string;
  /** The title's icon, where the card has a page's room (size "full"). Default: pencil. */
  icon?: IconName;
  /** The agent's one-line note above the fields. In a chat, where its message is right above the card, it shows only without a subtitle. */
  note?: string;
  /**
   * The fields, in order. In a chat each filled one is a line (its name and value) that opens where the user presses it;
   * the ones that still need a value are open.
   * @maxItems 12
   */
  fields: FormField[];
  /** Name the action, e.g. "Create deal". Default "Save". */
  submitLabel?: string;
  /** The submit button while the save runs, e.g. "Creating…". */
  busyLabel?: string;
  /** The cancel button. Default "Cancel". */
  cancelLabel?: string;
  /** The line the card shows after Cancel. Default "Cancelled. Nothing was saved." */
  cancelledText?: string;
  /** What the card shows after the form was saved. */
  receipt?: FormReceipt;
}

/** The values by field id: trimmed texts, a number field as a number, "" for an empty one. Files: their references, names and sizes; your server has what is in them. */
export type FormValues = Record<string, string | number | UploadedFile[]>;

/** What onSubmit receives: the user approved the form, with these values. */
export interface FormApprovalResult {
  approved: true;
  values: FormValues;
  /** A second try, after some of it failed: only these ids. */
  retry?: true;
  only?: string[];
}

export type FormApprovalPart = (typeof formApprovalParts)[number] | "root" | "card";
export type FormApprovalLabel = keyof typeof formApprovalLabels | keyof typeof STATE_LABELS | keyof typeof SETTLE_LABELS;

export interface FormApprovalProps extends BaseProps<FormApprovalData> {
  labels?: Partial<Record<FormApprovalLabel, LabelValue>>;
  classNames?: Partial<Record<FormApprovalPart, string>>;
  /**
   * The answer your app saved, for a form the user already answered (a chat opened again). approved true: the receipt,
   * with the values; false: the cancelled line. No buttons, no callback and no event, and it wins over state and over an
   * answer on its way.
   */
  answer?: { approved: boolean; values?: FormValues };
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
   * The user approved. Write the record here. Return a Promise: the card shows busy and everything in it is off until it
   * settles. Rejects: the form stays open with every answer and shows the error's message. Resolves (or returns
   * nothing): the card shows the receipt and never fires again. Resolve to { url } to link the receipt.
   * An {@link Outcome} says more: partly done, not confirmed (also an error named "TimeoutError"), or failed with a
   * message per field.
   */
  onSubmit?(result: FormApprovalResult): void | Outcome | Promise<void | Outcome>;
  /**
   * The answer was sent and no reply came, and the user pressed "Check for me": look up whether it happened, and return
   * the outcome. Without this callback the card only says that it isn't known.
   */
  onCheck?(result: FormApprovalResult): void | Outcome | Promise<void | Outcome>;
  /** The user cancelled. The same as onSubmit: a Promise keeps the card busy, a rejection keeps it open with the error. */
  onCancel?(): void | Promise<void>;
}
