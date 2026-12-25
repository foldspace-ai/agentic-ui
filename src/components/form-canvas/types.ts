import type { OpensCanvas } from "../../primitives/CanvasCard.ts";
import type { BaseProps, IconName, LabelValue, NumberFormat, Outcome } from "../../core/types.ts";
import type { UploadedFile } from "../../primitives/upload.ts";
import type { SETTLE_LABELS, STATE_LABELS } from "../../core/state.ts";
import type { formCanvasLabels, formCanvasParts } from "./labels.ts";

/** One choice of a select field. */
export interface FormCanvasOption {
  /** What onSubmit gets. */
  value: string;
  /** What the user sees. */
  label: string;
}

/** One field. A field without an id or a label, and one whose id was used before (in any section), is skipped. */
export interface FormCanvasField {
  /** The key of its value, e.g. "taxId". One per field, over all sections. */
  id: string;
  /** The field's name, e.g. "Tax ID". */
  label: string;
  /** Default: text. */
  type?: "text" | "email" | "tel" | "url" | "number" | "date" | "select" | "textarea" | "file";
  /** The form can't be submitted while it is empty. */
  required?: boolean;
  /** The full row in the two-column layout (a textarea and files always are). */
  wide?: boolean;
  /** select: the choices, as plain texts or { value, label }. The first 300 are shown. */
  options?: (string | FormCanvasOption)[];
  /** Shown while the field is empty. */
  placeholder?: string;
  /** A short line under the field, e.g. "EIN, VAT or company number". */
  hint?: string;
  /** Shown inside the field, before the value, e.g. "$". Up to 8 characters. */
  prefix?: string;
  /** textarea: its lines while it is empty. Default 3. It grows with the text. */
  rows?: number;
  /** How a number shows on the last screen. */
  format?: NumberFormat;
  /** file: the files that can be used, as on a file input: ".pdf,.png" or "image/*". Default: every file. */
  accept?: string;
  /** file: the largest one, in bytes. Default: any size. */
  maxSize?: number;
  /** file: the most files. Default: any number. */
  maxFiles?: number;
  /** Personal or secret: the value goes to onDataChange and onSubmit, never into a flow event (onTrack) or what the form leaves in the chat. */
  sensitive?: boolean;
}

/** One section of the form: fields that belong together. */
export interface FormCanvasSection {
  /** Names the section in the flow events. One per section. */
  id: string;
  /** A short name: the section's heading, and its button in the navigation. */
  title: string;
  /** One line under the heading. */
  description?: string;
  /** The section's icon. Default: doc. */
  icon?: IconName;
  /**
   * The section's fields, in order, as many as there are.
   */
  fields: FormCanvasField[];
}

/** What the form keeps after it was submitted. */
export interface FormCanvasReceipt {
  /**
   * The record's page, from onSubmit: the last screen links to it. Unsafe URLs (javascript:, …) are dropped.
   * @format safe-url
   */
  url?: string;
  /** When it was sent (ISO 8601). */
  at: string;
}

/** FormCanvas data: a long form the user and the agent fill in together. The user submits it. */
export interface FormCanvasData {
  /** Name what is filled in, e.g. "New vendor onboarding". */
  title: string;
  /** One or two sentences under the title. */
  intro?: string;
  /** The canvas's own title (up to 80 characters), for the app that shows it. */
  canvasTitle?: string;
  /** The badge above the title. Default "Form". */
  eyebrow?: string;
  /**
   * The sections, in order, as many as there are.
   * @minItems 1
   */
  sections: FormCanvasSection[];
  /**
   * The values by field id, as text: a date as yyyy-mm-dd, a select as its option's value (or label), files as a list of
   * { id, name }. The user and the agent both write here. A key that is left out keeps its value.
   */
  values?: Record<string, string | UploadedFile[]>;
  /** Ids of the fields the agent filled in and the user hasn't changed yet. Owner: app. The form keeps this list. */
  suggested?: string[];
  /** Name the action, e.g. "Submit vendor". Default "Submit". */
  submitLabel?: string;
  /** The submit button while onSubmit runs. Default "Submitting…". */
  busyLabel?: string;
  /** The last screen's title. Default "Submitted". */
  doneTitle?: string;
  /** The last screen's text. */
  doneText?: string;
  /** Ids of the fields on the last screen. Default: the first three required ones. */
  receiptFields?: string[];
  /** Set by the form after a successful submit. Owner: user. A form opened again with it shows its last screen. */
  submitted?: FormCanvasReceipt;
}

/** What onSubmit receives: every value by field id. Trimmed texts ("" for an empty one), a number as a number, files as references. */
export interface FormCanvasResult {
  values: Record<string, string | number | UploadedFile[]>;
  /** A second try, after some of it failed: only these ids. */
  retry?: true;
  only?: string[];
}

export type FormCanvasPart = (typeof formCanvasParts)[number] | "root" | "card";
export type FormCanvasLabel = keyof typeof formCanvasLabels | keyof typeof STATE_LABELS | keyof typeof SETTLE_LABELS;

export interface FormCanvasProps extends BaseProps<FormCanvasData> {
  labels?: Partial<Record<FormCanvasLabel, LabelValue>>;
  classNames?: Partial<Record<FormCanvasPart, string>>;
  /**
   * For fields of type "file": sends one file to your server as soon as the user adds it, and gives back how to find it
   * again: `{ id, url? }`. Needed: without it no file can be added. Call `progress` with how much is sent (0 to 1), and pass
   * `signal` to your request: it is aborted when the user takes the file away or the form is removed. Rejects: the file says why, and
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
   * The user pressed submit and everything in the form is right. Save it here. Return a Promise: the form is busy until
   * it settles. Rejects: the form stays with every answer and shows the error's message. Resolves (or returns nothing):
   * the last screen, and data.submitted is set. Resolve to { url } to link the record.
   * An {@link Outcome} says more: partly done, not confirmed (also an error named "TimeoutError"), or failed with a
   * message per field.
   */
  onSubmit?(result: FormCanvasResult): void | Outcome | Promise<void | Outcome>;
  /**
   * The answer was sent and no reply came, and the user pressed "Check for me": look up whether it happened, and return
   * the outcome. Without this callback the canvas only says that it isn't known.
   */
  onCheck?(result: FormCanvasResult): void | Outcome | Promise<void | Outcome>;
  /** The user pressed the last screen's button. Close or remove the form. */
  onFinish?(): void;
}

/** FormCanvas.Card: an optional small box for a chat that has none of its own (title, one line of state, and Open with onOpen). */
export interface FormCanvasCardProps extends FormCanvasProps, OpensCanvas {}
