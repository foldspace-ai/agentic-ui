import { control } from "../core/control.ts";
import { h, type Child } from "../core/dom.ts";
import { focusOn } from "../core/focus.ts";
import { uid } from "../core/ids.ts";
import { Icon } from "./Icon.ts";
import { ProgressBar } from "./ProgressBar.ts";
import { sizes } from "./size-text.ts";
import { words, type Words } from "./words.ts";

export const FILE_DROP_LABELS = {
  /** The area: several files, or one. The second half is what a press does. */
  drop: "Drop files here",
  dropOne: "Drop a file here",
  browse: "or browse",
  /** Beside a file that is uploading: {done}, {size} ("5.4 of 8.4 MB"); without a size, {percent}. */
  uploading: "{done} of {size}",
  percent: "{percent}",
  /** Read out beside a file that is ready. */
  ready: "Ready",
  /** The buttons of a file. {name} */
  remove: "Remove {name}",
  cancel: "Cancel {name}",
  retry: "Try {name} again",
};

export interface FileRow {
  id: string;
  name: string;
  /** In bytes. */
  size?: number;
  /** Default "waiting". */
  status?: "waiting" | "uploading" | "done" | "failed";
  /** 0 to 1, while it is uploading. */
  progress?: number;
  /** A small picture in place of the file's kind: an object URL of the file (revoke it when the row goes), or an address of your app. */
  image?: string;
  /** In place of the size: what is wrong with a failed one, in the user's words. */
  note?: string;
  /** false: trying it again wouldn't help (its type, its size), so there is no button for it. */
  retry?: boolean;
}

/** How the files came, and how many folders were dropped with them: a browser can't read those as files. */
/** `folders`: how many folders were dropped. `folderFiles`: how many of the files came out of them (not there when none could be read). */
export interface FilesFrom { from: "drop" | "browse" | "paste"; folders: number; folderFiles?: number }

/** The most files taken out of dropped folders at once. */
const MAX_FOLDER_FILES = 500;
/** A dropped file or folder, as the browser gives it. */
interface Entry { isFile?: boolean; isDirectory?: boolean; name?: string; file?(ok: (f: File) => void, no?: (e: unknown) => void): void; createReader?(): { readEntries(ok: (e: Entry[]) => void, no?: (e: unknown) => void): void } }
/** The files in a folder and in its folders, without hidden ones (.DS_Store). One that can't be read is skipped. */
async function filesIn(entry: Entry, out: File[]): Promise<void> {
  if (out.length >= MAX_FOLDER_FILES) return;
  if (entry.isFile && entry.file) {
    if (!entry.name?.startsWith(".")) await new Promise<void>((done) => entry.file!((f) => { out.push(f); done(); }, () => done()));
    return;
  }
  const reader = entry.createReader?.();
  if (!reader) return;
  for (;;) {
    // A folder is read in parts, until a part comes back empty.
    const part = await new Promise<Entry[]>((done) => reader.readEntries(done, () => done([])));
    if (!part.length) return;
    for (const e of part) if (!e.name?.startsWith(".")) await filesIn(e, out);
  }
}

export interface FileDropProps {
  /** What the files are for: "Files for the report". */
  label: string;
  /** What may be added: "PDF, PNG or CSV, up to 20 MB each". */
  hint?: string;
  /** What the file picker offers (".pdf,image/*"). Dropped and pasted files are not filtered by it: check them. */
  accept?: string;
  /** Default true. */
  multiple?: boolean;
  /** Every time files come in. They are not checked, and not kept: pass the ones you take as `files`. */
  onFiles(files: File[], how: FilesFrom): void;
  /** The rows under the area. */
  files?: FileRow[];
  /** The button on a row: remove, or cancel while it is uploading. */
  onRemove?(id: string): void;
  onRetry?(id: string): void;
  /** No more fit: the area goes, the rows stay. */
  full?: boolean;
  /** Shown under the area in the error color. */
  error?: string;
  disabled?: boolean;
  /** For the sizes. Default: the browser's. */
  locale?: string;
  labels?: Words<typeof FILE_DROP_LABELS>;
  /** Its name for tests, `data-fs-control`: of the file input, and what its buttons' names start with. Default "files". */
  control?: string;
  className?: string;
}

const between = (n: number | undefined) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n!)) : 0);
/** The end of a file's name: "PDF". */
const kind = (name: string) => /[^.\s]\.([a-z\d]{1,5})$/i.exec(name)?.[1]!.toUpperCase() ?? "";

/**
 * Does what the user asked for. What had the focus may go with it (the area when no more fit, "Try again", a row): the focus
 * then goes to `next`, in the area as it is now, which is a new one when the app drew one in its place.
 */
function keepFocus(box: HTMLElement, run: () => void, next: (now: Element) => Element | null | undefined): void {
  const page = box.getRootNode() as Document | ShadowRoot, host = box.parentElement;
  if (!host || !box.contains(page.activeElement)) return run();
  const at = [...host.children].indexOf(box);
  run();
  const has = page.activeElement;
  if (has && has !== has.ownerDocument.body) return;
  const now = box.isConnected ? box : host.children[at];
  if (now?.matches(".aui-drop")) focusOn(next(now) as HTMLElement | null);
}
/** Pictures the browser couldn't show: not tried again at each redraw. */
const broken = new Set<string>();
/** The file's picture over its kind, which stays when there is none, or it doesn't load. */
function picture(src: string): Child {
  if (broken.has(src)) return null;
  const own = src.startsWith("blob:");
  const img = h<HTMLImageElement>("img", {
    alt: "", loading: "lazy", decoding: "async", src: own ? null : src,
    onerror: (e: Event) => { broken.add(src); (e.currentTarget as Element).remove(); },
  });
  if (own) img.src = src; // h() lets no blob: address through from data; this one is the page's own
  return img;
}
const AREA = ".aui-drop__area", ROW = ".aui-drop__file", REMOVE = ".aui-drop__btn--remove";
const rowOf = (box: Element, id: string) => [...box.querySelectorAll<HTMLElement>(ROW)].find((x) => x.dataset.file === id);

/** Where files are dropped, browsed or pasted, and a row for each one the component took. It never reads or sends them. */
export function FileDrop(props: FileDropProps): HTMLElement {
  const { label, hint, accept, multiple = true, onFiles, files = [], onRemove, onRetry, full, error, disabled, locale, control: own = "files", className } = props;
  const word = words(FILE_DROP_LABELS, props.labels);
  const id = uid("aui-drop");
  const root = (e: Event) => (e.currentTarget as HTMLElement).closest<HTMLElement>(".aui-drop")!;
  /** With no area left, the focus goes to the first file that is new. A long list may not show it: then to the last it shows. */
  const given = (box: HTMLElement, got: File[], how: FilesFrom) => {
    const known = [...box.querySelectorAll<HTMLElement>(ROW)].map((x) => x.dataset.file);
    keepFocus(box, () => onFiles(got, how), (now) => {
      const rows = [...now.querySelectorAll<HTMLElement>(ROW)];
      return now.querySelector(AREA) ?? rows.find((x) => !known.includes(x.dataset.file)) ?? rows.at(-1);
    });
  };
  /** To the file itself, not to its other button: a second Enter would cancel it. */
  const retry = (box: HTMLElement, file: string) => keepFocus(box, () => onRetry!(file), (now) => rowOf(now, file) ?? now.querySelector(AREA));
  /** To the row that takes its place, else to the area. */
  const remove = (box: HTMLElement, file: string) => {
    const place = [...box.querySelectorAll(ROW)].indexOf(rowOf(box, file)!);
    keepFocus(box, () => onRemove!(file), (now) => {
      const left = now.querySelectorAll(REMOVE);
      return left[Math.min(place, left.length - 1)] ?? now.querySelector(AREA);
    });
  };

  /** The files of a drop or a paste. null: it carries something else, which is not ours. */
  const carried = (data: DataTransfer | null): { files: File[]; folders: Entry[] } | null => {
    if (!data || ![...data.types].includes("Files")) return null;
    const items = [...data.items].filter((i) => i.kind === "file");
    // Read now: after this event the browser gives the entries no more.
    const entries = items.map((i) => (i.webkitGetAsEntry?.() ?? null) as Entry | null);
    const found = items.length ? items.filter((_, at) => !entries[at]?.isDirectory).map((i) => i.getAsFile()).filter((f): f is File => !!f) : [...data.files];
    return { files: found, folders: entries.filter((x): x is Entry => !!x?.isDirectory) };
  };
  const take = (e: Event, data: DataTransfer | null, from: "drop" | "paste") => {
    const got = carried(data);
    if (!got) return;
    // Also while it is off or full: the browser would open the file in place of the page.
    e.preventDefault();
    root(e).removeAttribute("data-over");
    if (disabled || !(got.files.length || got.folders.length)) return;
    const box = root(e), folders = got.folders.length;
    // A folder the browser can open gives its files, a moment later; one it can't is only counted.
    if (!got.folders.some((x) => x.createReader)) return given(box, got.files, { from, folders });
    const inside: File[] = [];
    void (async () => {
      for (const x of got.folders) await filesIn(x, inside);
      if (box.isConnected) given(box, [...got.files, ...inside], { from, folders, folderFiles: inside.length });
    })();
  };

  const row = (f: FileRow) => {
    const busy = f.status === "uploading", failed = f.status === "failed", at = between(f.progress);
    const known = Number.isFinite(f.size) && f.size! >= 0 ? sizes(f.size!, locale, at) : null;
    const percent = `${Math.round(at * 100)}%`;
    const button = (name: "remove" | "cancel" | "retry", icon: "x" | "refresh", run: (box: HTMLElement, id: string) => void) => h("button", {
      ...(name === "retry" ? control("commit", own, f.id, "retry") : control("input", own, f.id, "remove")),
      key: name === "retry" ? "retry" : "remove",
      class: `aui-drop__btn aui-drop__btn--${name === "retry" ? "retry" : "remove"}`, type: "button",
      "aria-label": word(name, { name: f.name }), title: word(name, { name: f.name }), onclick: (e: Event) => run(root(e), f.id),
    }, Icon(icon, 14));
    return h("li", { key: f.id, tabindex: "-1", class: "aui-drop__file", "data-file": f.id, "data-status": f.status ?? "waiting" },
      h("span", { class: "aui-drop__kind", "aria-hidden": "true" }, kind(f.name) || Icon("doc", 16), typeof f.image === "string" && f.image !== "" && picture(f.image)),
      h("div", { class: "aui-drop__what" },
        h("span", { class: "aui-drop__name", title: f.name }, f.name),
        h("small", { class: "aui-drop__note" }, f.note ?? (busy ? (known ? word("uploading", known) : word("percent", { percent })) : known?.size)),
        busy && ProgressBar({ value: Math.round(at * 100), label: f.name, valueText: percent, className: "aui-drop__bar" })),
      f.status === "done" && h("span", { class: "aui-drop__ready" }, Icon("check", 14), h("span", { class: "aui-sr" }, word("ready"))),
      failed && onRetry && f.retry !== false && button("retry", "refresh", retry),
      onRemove && button(busy ? "cancel" : "remove", "x", remove));
  };

  return h("div", {
    class: ["aui-drop", className], role: "group", "aria-label": label,
    ondragover: (e: DragEvent) => {
      if (!e.dataTransfer || ![...e.dataTransfer.types].includes("Files")) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = disabled || full ? "none" : "copy";
      root(e).toggleAttribute("data-over", !disabled && !full);
    },
    ondragleave: (e: DragEvent) => { if (!root(e).contains(e.relatedTarget as Node | null)) root(e).removeAttribute("data-over"); },
    ondrop: (e: DragEvent) => take(e, e.dataTransfer, "drop"),
    onpaste: (e: ClipboardEvent) => take(e, e.clipboardData, "paste"),
  },
  !full && h("button", {
    ...control("input", own, "browse"),
    class: "aui-drop__area", type: "button", disabled, "data-small": files.length > 0,
    "aria-describedby": error ? `${id}-error` : null,
    onclick: (e: Event) => root(e).querySelector<HTMLInputElement>("input[type=file]")!.click(),
  },
  h("span", { class: "aui-drop__icon", "aria-hidden": "true" }, Icon("upload", files.length ? 14 : 18)),
  h("span", { class: "aui-drop__text" }, h("b", {}, word(multiple ? "drop" : "dropOne")), " ", word("browse")),
  hint && h("small", { class: "aui-drop__hint" }, hint)),
  h("input", {
    ...control("input", own), type: "file", hidden: true, accept, multiple, disabled, "aria-label": label, "aria-invalid": error ? "true" : null,
    onchange: (e: Event) => {
      const input = e.currentTarget as HTMLInputElement, picked = [...(input.files ?? [])];
      // So that picking the same file again is a change too.
      input.value = "";
      if (picked.length) given(root(e), picked, { from: "browse", folders: 0 });
    },
  }),
  error && h("p", { class: "aui-field__error aui-drop__error", id: `${id}-error` }, error),
  files.length > 0 && h("ul", { class: "aui-drop__files" }, files.map(row)));
}
