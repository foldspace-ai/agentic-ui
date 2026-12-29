// The logic of an upload, without any drawing (internal: FileUpload and the form field type "file"): which files can be
// used, three requests at a time, their real progress, cancel and retry. A file goes to the app's onUpload and nowhere else;
// what is left of it here is a reference, its name and its size.
import { DEV, warn } from "../core/dev.ts";
import { reasonOf } from "../core/fire.ts";
import { uid } from "../core/ids.ts";
import type { FileRow } from "./FileDrop.ts";
import { sizes } from "./size-text.ts";

/** Replaced by the app's bundler; see dev.ts. */
declare const process: { env: Record<string, string | undefined> };

/** What onUpload gives back: how the app finds the file again. */
export interface UploadRef { id: string; url?: string }
/** A file that is uploaded, as the app and the agent get it. Never its content. */
export interface UploadedFile extends UploadRef { name: string; size?: number }

/** Sends one file. progress: how much of it is sent, 0 to 1. signal: aborted when the user cancels; pass it to your request. field: the id of the form's field the file is for (not in FileUpload). */
export type OnUpload = (file: File, how: { progress(part: number): void; signal: AbortSignal; field?: string }) => Promise<UploadRef> | UploadRef;

export interface UploadRules {
  /** As on a file input: ".pdf,image/*". Default: everything. */
  accept?: string;
  /** The largest file, in bytes. */
  maxSize?: number;
  maxFiles?: number;
}
export interface UploadOptions extends UploadRules {
  onUpload?: OnUpload;
  /** The form field the files are for. */
  field?: string;
}

/** Why a file isn't there. "failed": the upload itself, which can be tried again. */
export type UploadProblem = "type" | "size" | "empty" | "duplicate" | "count" | "failed";

export interface UploadItem {
  /** The row's id, not the reference's. */
  id: string;
  name: string;
  size?: number;
  status: "waiting" | "uploading" | "done" | "failed";
  /** 0 to 1. Missing until the app reports some. */
  progress?: number;
  problem?: UploadProblem;
  /** Why the upload failed, in the app's words. */
  message?: string;
  /** The reference's id, once it is uploaded. */
  ref?: string;
  /** An image file's own picture: an object URL, given back when the row goes. */
  image?: string;
}

export interface Uploads {
  /** Takes the files that fit and starts them; each of the others gets a row with its reason. */
  add(files: readonly File[]): void;
  /** Takes a row away. On its way, its request is aborted. */
  remove(id: string): void;
  /** Stops everything that is waiting or on its way. What is uploaded stays. */
  cancelAll(): void;
  retry(id: string): void;
  /** Whether another try could help: it failed on the way, or there is room for it now. */
  canRetry(item: UploadItem): boolean;
  items(): UploadItem[];
  /** The ones that are uploaded. */
  files(): UploadedFile[];
  /** Some are waiting or on their way. */
  busy(): boolean;
  /** No more fit. */
  full(): boolean;
  /** The component is gone: aborts everything and reports nothing more. */
  stop(): void;
}

const PARALLEL = 3;

/** The types of endings that some computers don't know, or call something else. */
const TYPES: Record<string, string> = {
  csv: "text/csv", tsv: "text/tab-separated-values", txt: "text/plain", md: "text/markdown", json: "application/json", pdf: "application/pdf",
  heic: "image/heic", heif: "image/heif", webp: "image/webp", avif: "image/avif", svg: "image/svg+xml", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png",
  doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation", zip: "application/zip",
};
const tokens = (accept: unknown): string[] => (typeof accept === "string" ? accept.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean) : []);
const limit = (n: unknown): number => (typeof n === "number" && n >= 1 ? n : Infinity);

/** Whether a file is one of `accept`, by its ending or its type. The server has to check again: both are only what the computer says. */
export function fits(accept: string | undefined, { name, type }: { name: string; type: string }): boolean {
  const all = tokens(accept), low = name.toLowerCase();
  const types = [type.toLowerCase(), TYPES[low.slice(low.lastIndexOf(".") + 1)]].filter(Boolean) as string[];
  return !all.length || all.some((t) => {
    if (t === "*" || t === "*/*") return true;
    if (t.startsWith(".")) return low.endsWith(t);
    return t.endsWith("/*") ? types.some((x) => x.startsWith(t.slice(0, -1))) : types.includes(t);
  });
}

interface Entry { item: UploadItem; key: string; file?: File; request?: AbortController; ref?: UploadRef; image?: string }

/** A picture of an image file, from the browser itself. An SVG is a document, not a photo: it shows its kind. */
const pictureOf = ({ type }: File): boolean => /^image\/(?!svg)/i.test(type) && typeof URL.createObjectURL === "function";
const letGo = (e: Entry): void => {
  if (e.image) URL.revokeObjectURL(e.image);
  e.image = undefined;
};

/** options: read at every use, so the component's newest props count. onChange: something in items() is different. first: what is uploaded already. */
export function createUploads(options: () => UploadOptions, onChange: () => void, first?: readonly UploadedFile[]): Uploads {
  let stopped = false;
  let all: Entry[] = (Array.isArray(first) ? (first as UploadedFile[]) : [])
    .filter((f) => f && typeof f.id === "string" && f.id && typeof f.name === "string")
    .map((f) => ({
      key: "", ref: { id: f.id, ...(typeof f.url === "string" && { url: f.url }) },
      item: { id: uid("aui-up"), name: f.name, ...(Number.isFinite(f.size) && { size: f.size }), status: "done" },
    }));
  const changed = () => { if (!stopped) onChange(); };
  /** It has a place: not one that can't be used. */
  const counts = (e: Entry) => !e.item.problem || e.item.problem === "failed";
  const room = () => all.filter(counts).length < Math.floor(limit(options().maxFiles));
  const onWay = (e: Entry) => e.item.status === "waiting" || e.item.status === "uploading";

  const check = (f: File): UploadProblem | undefined => {
    const { accept, maxSize } = options();
    if (!fits(accept, f)) return "type";
    if (!f.size) return "empty";
    if (f.size > limit(maxSize)) return "size";
    return room() ? undefined : "count";
  };
  const set = (e: Entry, status: UploadItem["status"], more: Partial<UploadItem> = {}) => {
    const { id, name, size } = e.item;
    e.item = { id, name, size, status, ...more };
  };
  const next = () => {
    for (const e of all) {
      if (stopped || all.filter((x) => x.item.status === "uploading").length >= PARALLEL) return;
      if (e.item.status === "waiting") void send(e);
    }
  };

  async function send(e: Entry): Promise<void> {
    const request = (e.request = new AbortController()), { onUpload, field } = options();
    /** False once it was cancelled, or tried again: what this request still says doesn't count. */
    const mine = () => !stopped && e.request === request && all.includes(e);
    set(e, "uploading");
    let end: () => void;
    try {
      if (typeof onUpload !== "function") {
        if (DEV) if (process.env.NODE_ENV !== "production") warn("a file was added, but there is no onUpload(file, { progress, signal }) to send it.");
        throw new Error("");
      }
      const ref = (await onUpload(e.file!, {
        signal: request.signal,
        ...(field !== undefined && { field }),
        progress(part) {
          if (!mine() || e.item.status !== "uploading" || typeof part !== "number" || Number.isNaN(part)) return;
          e.item = { ...e.item, progress: Math.min(1, Math.max(0, part)) };
          changed();
        },
      })) as { id?: unknown; url?: unknown } | undefined;
      const id = typeof ref?.id === "number" ? String(ref.id) : ref?.id;
      if (typeof id !== "string" || !id) {
        if (DEV) if (process.env.NODE_ENV !== "production") warn("onUpload gave back no { id }, so the file counts as not uploaded.");
        throw new Error("");
      }
      end = () => {
        e.ref = { id, ...(typeof ref!.url === "string" && { url: ref!.url }) };
        e.file = undefined; // the bytes are the app's now
        set(e, "done");
      };
    } catch (error) {
      end = () => set(e, "failed", { problem: "failed", message: reasonOf(error, "") || undefined });
    }
    if (!mine()) return;
    end();
    next();
    changed();
  }

  const drop = (gone: (e: Entry) => boolean) => {
    const out = all.filter(gone);
    all = all.filter((e) => !gone(e));
    for (const e of out) {
      e.request?.abort();
      letGo(e);
    }
  };
  const canRetry = (item: UploadItem) => item.status === "failed" && (item.problem === "failed" || (item.problem === "count" && room()));
  const entry = (key: string, file: File): Entry => ({ key, item: { id: uid("aui-up"), name: file.name, size: file.size, status: "waiting" } });

  return {
    add(files) {
      if (stopped) return;
      for (const file of files) {
        const key = JSON.stringify([file.name, file.size, file.lastModified]), same = all.filter((e) => e.key === key);
        const known = same.find(counts);
        if (known) {
          // In again after it failed: the second try.
          if (known.item.problem === "failed") set(known, "waiting");
          else if (!same.some((e) => e.item.problem === "duplicate")) {
            const twice = entry(key, file);
            set(twice, "failed", { problem: "duplicate" });
            all.push(twice);
          }
          continue;
        }
        const problem = check(file), e = same[0] ?? entry(key, file);
        if (!same[0]) all.push(e);
        // One too many may get its turn later; the others never can.
        e.file = !problem || problem === "count" ? file : undefined;
        if (e.file && !e.image && pictureOf(file)) e.image = URL.createObjectURL(file);
        if (problem) set(e, "failed", { problem }); else set(e, "waiting");
      }
      next();
      changed();
    },
    remove(id) {
      if (!all.some((e) => e.item.id === id)) return;
      drop((e) => e.item.id === id);
      next();
      changed();
    },
    cancelAll() {
      drop(onWay);
      changed();
    },
    retry(id) {
      const e = all.find((x) => x.item.id === id);
      if (!e || !canRetry(e.item)) return;
      set(e, "waiting");
      next();
      changed();
    },
    canRetry,
    items: () => all.map((e) => ({ ...e.item, ...(e.ref && { ref: e.ref.id }), ...(e.image && { image: e.image }) })),
    files: () => all.flatMap((e) => (e.ref ? [{ ...e.ref, name: e.item.name, ...(e.item.size !== undefined && { size: e.item.size }) }] : [])),
    busy: () => all.some(onWay),
    full: () => !room(),
    stop() {
      stopped = true;
      for (const e of all) {
        e.request?.abort();
        letGo(e);
      }
    },
  };
}

export const UPLOAD_LABELS = {
  /** What may be added, from accept and maxSize. {accept} ("PDF, PNG or CSV", or "") {max} ("20 MB", or "") {single} */
  hint: ({ accept, max, single }: { accept: string; max: string; single: boolean }) =>
    [accept, max && `up to ${max}${single ? "" : " each"}`].filter(Boolean).join(", "),
  /** The kinds of files a whole type stands for. */
  image: "images",
  video: "videos",
  audio: "audio files",
  text: "text files",
  /** Why a file can't be used. {accept} */
  type: "This type can't be used. Add {accept}.",
  /** {size} {max} */
  size: "{size} is too large. The most is {max}.",
  empty: "This file is empty.",
  duplicate: "Already added.",
  /** {max} */
  count: ({ max }: { max: number }) => (max === 1 ? "Only one file can be added." : `Only ${max} files can be added.`),
  /** When the app gives no reason. */
  failed: "The upload stopped.",
};
/** One of UPLOAD_LABELS with its values: words(UPLOAD_LABELS, labels), or a component's label(). */
export type UploadWord = (key: keyof typeof UPLOAD_LABELS, values?: Record<string, unknown>) => string;

export const formatSize = (bytes: number, locale?: string): string => sizes(bytes, locale).size;

/** "PDF, PNG or images", from accept. "": everything, or nothing that has a name. */
export function acceptText(accept: string | undefined, word: UploadWord, locale?: string): string {
  const names = new Set<string>();
  for (const t of tokens(accept)) {
    const group = /^(image|video|audio|text)\/\*$/.exec(t)?.[1] as "image" | "video" | "audio" | "text" | undefined;
    const ending = t.startsWith(".") ? t.slice(1) : Object.keys(TYPES).find((k) => TYPES[k] === t);
    if (group) names.add(word(group)); else if (!t.startsWith("*")) names.add(ending?.toUpperCase() ?? t);
  }
  const list = (l?: string) => new Intl.ListFormat(l, { type: "disjunction" }).format(names);
  try { return list(locale); } catch { return list(); }
}

/** The line under the drop area: "PDF, PNG or CSV, up to 20 MB each". */
export function uploadHint({ accept, maxSize, maxFiles }: UploadRules, word: UploadWord, locale?: string): string {
  const max = limit(maxSize);
  const text = word("hint", { accept: acceptText(accept, word, locale), max: Number.isFinite(max) ? formatSize(max, locale) : "", single: maxFiles === 1 });
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** How far the files that can be used are together, by size: 0 to 1 of `bytes`. */
export function uploadTotal(items: readonly UploadItem[]): { bytes: number; part: number } {
  const good = items.filter((x) => x.status !== "failed"), bytes = good.reduce((n, x) => n + (x.size ?? 0), 0);
  const sent = good.reduce((n, x) => n + (x.size ?? 0) * (x.status === "done" ? 1 : x.progress ?? 0), 0);
  return { bytes, part: bytes ? sent / bytes : 0 };
}

/** The rows for FileDrop: each file, and what is wrong with it. */
export function uploadRows(up: Uploads, { accept, maxSize, maxFiles }: UploadRules, word: UploadWord, locale?: string): FileRow[] {
  return up.items().map((item) => {
    const { id, name, size, status, progress, problem, message, image } = item;
    const values = () => ({
      accept: acceptText(accept, word, locale), size: formatSize(size ?? 0, locale), max: problem === "count" ? maxFiles : formatSize(maxSize ?? 0, locale),
    });
    return { id, name, size, status, progress, image, retry: up.canRetry(item), note: problem && (message ?? word(problem, values())) };
  });
}
