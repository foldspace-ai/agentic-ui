import { control } from "../core/control.ts";
import { h, patch, type Child } from "../core/dom.ts";
import { Button, type ButtonProps } from "./Button.ts";
import { Spinner } from "./Spinner.ts";
import { words, type Words } from "./words.ts";

export const DOWNLOAD_LABELS = {
  /** Read out once the browser has the file. {name} */
  done: "{name} downloaded",
  /** Under the button. */
  failed: "The file couldn't be made. Try again.",
};

export interface CsvColumn {
  /** The row's property. */
  key: string;
  /** The heading. Default: the key. */
  label?: string;
}

/** One cell. A text that starts like a formula gets a "'" in front, so no spreadsheet runs what came from data. A number is safe as it is. */
function cell(value: unknown): string {
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  let s = value == null ? "" : value instanceof Date ? (Number.isNaN(value.getTime()) ? "" : value.toISOString())
    : Array.isArray(value) ? value.map((v) => (v != null && typeof v === "object" ? JSON.stringify(v) : String(v ?? ""))).join(", ")
    : typeof value === "object" ? JSON.stringify(value) : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",;\t\r\n]|^\s|\s$/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

/** Rows as the text of a CSV file, for DownloadButton's `content`: a heading, then a line per row. */
export function toCsv(rows: readonly object[], columns: readonly CsvColumn[]): string {
  const cols = (Array.isArray(columns) ? columns : []).filter((c) => c && typeof c.key === "string") as CsvColumn[];
  if (!cols.length) return "";
  const lines = [cols.map((c) => cell(c.label ?? c.key))];
  for (const row of (Array.isArray(rows) ? rows : []) as Record<string, unknown>[]) {
    if (row && typeof row === "object") lines.push(cols.map((c) => cell(Object.hasOwn(row, c.key) ? row[c.key] : null)));
  }
  return lines.map((l) => `${l.join(",")}\r\n`).join("");
}

type Content = string | Blob;

export interface DownloadButtonProps extends Pick<ButtonProps, "variant" | "size" | "disabled" | "className"> {
  label: string;
  /** The file's name, with its ending: "invoices.csv". */
  filename: string;
  /** What is in the file, or a function that makes it on the press (also a promise: the button waits). */
  content: Content | (() => Content | Promise<Content>);
  /** The kind of a text file. Default: CSV for a name that ends in .csv, else plain text. A Blob has its own. */
  type?: string;
  /** The browser has the file. */
  onDownload?(): void;
  /** The file couldn't be made. The button says so without the reason. */
  onError?(error: unknown): void;
  labels?: Words<typeof DOWNLOAD_LABELS>;
}

/** A name from data: no folders, nothing a system refuses, and nothing that shows another ending than it has. */
const safeName = (name: unknown) => (typeof name === "string" ? name : "").replace(/[\\/:*?"<>|\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, "_").trim() || "download";

/** The buttons whose file is being made. Outside the DOM, so that a redraw around one doesn't let a second press through. */
const making = new WeakSet<Element>();

/** Saves a file that the page makes itself: nothing is sent anywhere. */
export function DownloadButton(props: DownloadButtonProps): HTMLElement {
  const { label, content, variant, size, disabled, className, onDownload, onError } = props;
  const word = words(DOWNLOAD_LABELS, props.labels), name = safeName(props.filename);
  const csv = /\.csv$/i.test(name);

  const inside = (state: "idle" | "busy" | "done" | "failed"): Child[] => [
    Button({
      label: [state === "busy" && Spinner(), label], icon: state === "busy" ? undefined : "download", variant, size, disabled, onClick: (e) => void press(e),
      // Not disabled while busy: that would take the focus away.
      attrs: { ...control("input", "download"), "aria-busy": state === "busy" ? "true" : null, "aria-disabled": state === "busy" ? "true" : null },
    }),
    h("span", { class: "aui-sr", role: "status" }, state === "done" && word("done", { name })),
    h("span", { class: "aui-download__error", role: "alert" }, state === "failed" && word("failed")),
  ];

  async function press(e: MouseEvent): Promise<void> {
    const root = (e.currentTarget as HTMLElement).closest(".aui-download")!;
    if (making.has(root)) return;
    making.add(root);
    patch(root, inside("busy"));
    let failure: { error: unknown } | null = null;
    try {
      const made = await (typeof content === "function" ? content() : content);
      // A spreadsheet takes a CSV without this mark for an old encoding: "é" turns into "Ã©".
      const file = typeof made === "string" ? new Blob([csv && !made.startsWith("\ufeff") ? `\ufeff${made}` : made], { type: props.type ?? (csv ? "text/csv;charset=utf-8" : "text/plain;charset=utf-8") }) : made;
      const url = URL.createObjectURL(file);
      const link = h("a", { download: name }) as HTMLAnchorElement;
      link.href = url; // h() lets no blob: address through from data; this one is ours
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 40_000); // the browser may still be reading it, or asking where to save it
    } catch (error) {
      failure = { error };
    }
    making.delete(root);
    patch(root, inside(failure ? "failed" : "done"));
    if (failure) onError?.(failure.error); else onDownload?.();
  }

  return h("span", { class: ["aui-download", className] }, inside("idle"));
}
