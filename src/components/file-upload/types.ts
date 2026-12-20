import type { CancelledAnswer } from "../../core/settle.ts";
import type { BaseProps, LabelValue, Outcome } from "../../core/types.ts";
import type { SETTLE_LABELS, STATE_LABELS } from "../../core/state.ts";
import type { UploadedFile } from "../../primitives/upload.ts";
import type { fileUploadLabels, fileUploadParts } from "./labels.ts";

/** FileUpload data: what the files are for, and which ones can be used. The agent waits for them. */
export interface FileUploadData {
  /** What the files are for, e.g. "Files for the report". */
  title: string;
  /** One line under the title. */
  subtitle?: string;
  /** The agent's one line above the drop area, e.g. what a good photo shows. */
  note?: string;
  /** The files that can be used, as on a file input: ".pdf,.png" or "image/*". Default: every file. */
  accept?: string;
  /** The largest file, in bytes. Default: any size. */
  maxSize?: number;
  /** The most files. Default: any number. */
  maxFiles?: number;
  /** A file the user fills in first, e.g. "Download the template". Unsafe URLs (javascript:, …) are dropped. */
  template?: {
    label: string;
    /** @format safe-url */
    href: string;
  };
  /** The button. Default: Use 3 files. */
  submitLabel?: string;
  /** The button while onSubmit runs, e.g. "Reading…". */
  busyLabel?: string;
  /** Default: Cancel. */
  cancelLabel?: string;
  /** The receipt's title. Default: 3 files added. */
  doneText?: string;
  /** The receipt's text after a cancel. Default: No file was added. */
  cancelledText?: string;
}

/** The files the user added: references, names and sizes. Never what is in them. */
export interface FileUploadResult {
  files: UploadedFile[];
  /** The second try of the files that didn't go through, and only those. */
  retry?: true;
}

export type FileUploadPart = (typeof fileUploadParts)[number] | "root" | "card";
export type FileUploadLabel = keyof typeof fileUploadLabels | keyof typeof STATE_LABELS | keyof typeof SETTLE_LABELS;

export interface FileUploadProps extends BaseProps<FileUploadData> {
  labels?: Partial<Record<FileUploadLabel, LabelValue>>;
  classNames?: Partial<Record<FileUploadPart, string>>;
  /**
   * The answer your app saved, for a card the user already answered (a chat opened again): what onSubmit got, or
   * { cancelled: true }. One line, no buttons, no callback and no event. It wins over state and over an answer on its way.
   */
  answer?: { files: UploadedFile[] } | CancelledAnswer;
  /**
   * Sends one file to your server as soon as the user adds it, and gives back how to find it again: `{ id, url? }`. Needed:
   * without it no file can be added. Call `progress` with how much is sent (0 to 1), and pass `signal` to your request: it is
   * aborted when the user cancels. Rejects: the file says why, and can be tried again. Check the type and the size on your
   * server too.
   * @example
   * async (file, { signal }) => {
   *   const body = new FormData();
   *   body.append("file", file);
   *   const response = await fetch("/api/files", { method: "POST", body, signal }); // your server
   *   if (!response.ok) throw new Error("The server didn't take it.");
   *   return response.json(); // { id: "file_81" }
   * }
   */
  onUpload?(file: File, how: { progress(part: number): void; signal: AbortSignal }): Promise<{ id: string; url?: string }> | { id: string; url?: string };
  /**
   * The user is done: use the files here (read them, attach them to the record). Return a Promise: the card is busy until it
   * settles. Rejects: the card stays open with the files and the error's message. Resolves (or returns nothing): a receipt.
   * An {@link Outcome} says more: partly done (by the files' ids), not confirmed (also an error named "TimeoutError"), or
   * failed with a message per file id.
   */
  onSubmit?(result: FileUploadResult): void | Outcome | Promise<void | Outcome>;
  /**
   * The answer was sent and no reply came, and the user pressed "Check for me": look up whether it happened, and return
   * the outcome. Without this callback the card only says that it isn't known.
   */
  onCheck?(result: FileUploadResult): void | Outcome | Promise<void | Outcome>;
  /**
   * The user cancelled: what was on its way is aborted. What is uploaded already is yours to delete. The same as onSubmit: a
   * Promise keeps the card busy, a rejection keeps it open with the error.
   */
  onCancel?(): void | Promise<void>;
}
