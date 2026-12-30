import { control } from "../../core/control.ts";
import { asking, cancelButton, checkAnswer, drawOutcome, errorBox, isCancelled, settle, unsettled, type Asking } from "../../core/settle.ts";
import { CHECK_EVENT, defineComponent, PARTIAL_TRACK, READY_EVENT, RETRY_EVENT, SCREEN_EVENT, TRACK_EVENT, UNCONFIRMED_TRACK } from "../../core/define.ts";
import { keepHeight } from "../../core/keep-height.ts";
import { h, patch, type Child } from "../../core/dom.ts";
import { focusIn, focusOn } from "../../core/focus.ts";
import { uid } from "../../core/ids.ts";
import { hrefOf, list, num, obj, str } from "../../core/records.ts";
import { renderState } from "../../core/state.ts";
import type { RenderContext, ScreenState } from "../../core/types.ts";
import { Card } from "../../primitives/Card.ts";
import { drawReceipt } from "../../primitives/draw-receipt.ts";
import { FileDrop, type FileRow } from "../../primitives/FileDrop.ts";
import { Icon } from "../../primitives/Icon.ts";
import { Pages, keepPageHeight, pagesOf } from "../../primitives/Pages.ts";
import { ProgressBar } from "../../primitives/ProgressBar.ts";
import { sizes } from "../../primitives/size-text.ts";
import { bone } from "../../primitives/Skeleton.ts";
import { Spinner } from "../../primitives/Spinner.ts";
import { createUploads, uploadHint, uploadRows, uploadTotal, type UploadedFile, type Uploads, type UploadWord } from "../../primitives/upload.ts";
import { schema } from "./schema.gen.ts";
import { fileUploadLabels, fileUploadParts } from "./labels.ts";
import type { FileUploadData, FileUploadProps, FileUploadResult } from "./types.ts";

export type { FileUploadData, FileUploadLabel, FileUploadPart, FileUploadProps, FileUploadResult } from "./types.ts";

type Ctx = RenderContext<FileUploadData, FileUploadResult, FileUploadProps>;

/** In the chat, files on a page: with the arrows and the line that says how far they are, three keep the card under 450 px. */
const FIRST = 3;

/** The answer, and the files. Both stay when the data changes. */
interface View extends Asking<Ctx, FileUploadResult> {
  up: Uploads;
  /** The page of files that shows in a chat, from 1. */
  page: number;
  /** The height of a full page of files. */
  hold: { height?: number };
  /** The last thing dropped was a folder. */
  folder: boolean;
  /** What the app said about files it got, by their id: they aren't sent again. */
  refused: Record<string, string>;
  /** All that was sent, when only some of it is tried again. */
  whole?: FileUploadResult;
}
const views = new WeakMap<HTMLElement, View>();

/** What can be used, from the data. */
const rulesOf = (data: unknown) => {
  const d = obj<FileUploadData>(data);
  return { accept: str(d.accept), maxSize: num(d.maxSize), maxFiles: num(d.maxFiles) };
};
const filesOf = (v: unknown): UploadedFile[] => list<UploadedFile>(v).filter((f): f is UploadedFile => !!str(f.id)).map((f) => ({ ...f, name: str(f.name) ?? f.id }));

/** What the saved answer says: the files, a cancel, or nothing it can draw. */
function saved({ answer }: Readonly<FileUploadProps>): { files?: UploadedFile[]; cancelled?: boolean } | null {
  if (unsettled(answer)) return null;
  if (isCancelled(answer)) return { cancelled: true };
  const files = filesOf(obj<FileUploadResult>(answer).files);
  return files.length ? { files } : null;
}

/** "a.pdf, b.png and 3 more", in the reader's language. */
function listed(ctx: Ctx, files: UploadedFile[]): string {
  const names = files.map((f) => f.name), options = { type: "conjunction" } as const;
  const said = names.length > 3 ? [...names.slice(0, 2), ctx.label("more", { count: ctx.format.number(names.length - 2) })] : names;
  try { return new Intl.ListFormat(ctx.locale, options).format(said); } catch { return new Intl.ListFormat(undefined, options).format(said); }
}

/** The uploaded files the app can use. */
const usable = (v: View): UploadedFile[] => v.up.files().filter((f) => !v.refused[f.id]);

const PROBLEMS = { type: "fileType", size: "fileSize", empty: "fileEmpty", duplicate: "fileDuplicate", count: "fileCount", failed: "fileFailed" } as const;

const skeleton = (): Child => [
  h("div", { class: "aui-file-upload__sk-drop" }, bone("34px", "34px", { cls: "aui-bone--round" }), bone("46%", "11px", { i: 1 }), bone("60%", "9px", { i: 2 })),
  h("div", { class: "aui-file-upload__actions" }, bone("72px", "32px", { cls: "aui-bone--box", i: 3 }), bone("96px", "32px", { cls: "aui-bone--box", i: 4 })),
];

function paint(v: View): void {
  const { ctx, phase, up } = v;
  const { root, label, part, format, locale } = ctx;
  const d = obj<FileUploadData>(ctx.data), rules = rulesOf(d);
  const title = str(d.title) ?? "", subtitle = str(d.subtitle);
  const redraw = () => paint(v);

  // The app may only know the ids of the ones that failed: the user knows the names.
  for (const f of v.partial?.failed ?? []) f.label ??= v.result?.files?.find((x) => x.id === f.id)?.name;
  const again = (ids: string[]): FileUploadResult => {
    v.whole ??= v.result;
    return { files: (v.result?.files ?? []).filter((f) => ids.includes(f.id)), retry: true };
  };
  if (drawOutcome(v, redraw, again)) return;

  const answer = saved(ctx.props);
  if (answer?.cancelled || (!answer && phase === "cancelled")) return drawReceipt(v, { status: "cancelled", title: label("cancelled"), text: str(d.cancelledText) ?? label("nothing"), className: part("cancelled") });
  if (answer || phase === "done") {
    const files = answer?.files ?? filesOf((v.whole ?? v.result)?.files);
    return drawReceipt(v, {
      title: str(d.doneText) ?? label("done", { count: files.length }), text: v.message ?? listed(ctx, files), className: part("done"),
      link: { label: label("open"), href: (!answer && v.url) || undefined },
    });
  }

  const cancel = cancelButton(v, str(d.cancelLabel) ?? label("cancel"), () => {
    up.cancelAll();
    ctx.track("cancelled");
    settle(v, "cancel", redraw);
  });
  if (ctx.view !== "ready") {
    return renderState(ctx, { title, subtitle, skeleton, footer: ctx.view !== "loading" && [errorBox(v), h("footer", { class: part("actions") }, cancel)] });
  }

  const word: UploadWord = (key, values) => label(key in PROBLEMS ? PROBLEMS[key as keyof typeof PROBLEMS] : key, values);
  Object.assign(v.refused, v.fields);
  const items = up.items(), off = phase !== "idle", busy = up.busy();
  const rows = uploadRows(up, rules, word, locale).map((row, i): FileRow => {
    const said = v.refused[items[i]!.ref ?? ""];
    return said ? { ...row, status: "failed", note: said, retry: false } : row;
  });
  const ready = usable(v), total = rows.filter((x) => x.status !== "failed").length, unusable = items.length - total;
  const onWay = total - ready.length;
  const far = onWay > 0 && total > 1 ? uploadTotal(items.filter((x) => !v.refused[x.ref ?? ""])) : null;
  const all = ctx.size === "full";

  const submit = () => {
    if (v.phase !== "idle" || up.busy() || !usable(v).length) return;
    ctx.track("submitted");
    v.whole = undefined;
    settle(v, "submit", redraw, { files: usable(v) });
  };
  const remove = (id: string) => {
    v.error = null;
    up.remove(id);
  };

  const draw = (from: number, to: number) => FileDrop({
    className: part("drop"), label: title || label("drop"), hint: uploadHint(rules, word, locale), accept: rules.accept, multiple: rules.maxFiles !== 1,
    files: rows.slice(from, to), full: up.full(), disabled: off, locale, error: v.folder ? label("folder") : undefined,
    labels: {
      drop: label("drop"), dropOne: label("dropOne"), browse: label("browse"), ready: label("ready"),
      uploading: (x: unknown) => label("uploading", x), percent: (x: unknown) => label("percent", x),
      remove: (x: unknown) => label("remove", x), cancel: (x: unknown) => label("cancelFile", x), retry: (x: unknown) => label("retryFile", x),
    },
    onFiles: (files, { folders, folderFiles = 0 }) => {
      // A folder that gave its files is fine. One the browser couldn't open says what to do instead.
      v.folder = folders > 0 && !folderFiles;
      v.error = null;
      v.page = Infinity; // to the files that were added: the last page
      up.add(files);
    },
    onRemove: off ? undefined : remove, onRetry: off ? undefined : up.retry,
  });

  const n = format.number, href = hrefOf(obj<{ href: string }>(d.template).href), template = str(obj<{ label: string }>(d.template).label);
  const count = total > 0 && (onWay ? label("readyOf", { count: n(ready.length), total: n(total) }) : label("readyCount", { count: n(ready.length) }));
  const status = [count, unusable > 0 && label("unusable", { count: n(unusable) })].filter(Boolean).join(", ");
  const sending = phase === "busy";
  // "Stop all" goes when it is pressed, and by itself when one file is left.
  const stopping = focusIn(root)?.closest(".aui-file-upload__stop");

  const pages = all ? 1 : pagesOf(Math.max(1, rows.length), FIRST), page = Math.min(v.page, pages);
  v.page = page;
  const files = () => Pages({
    className: part("files"), label: title || label("drop"), total: Math.max(1, rows.length), size: FIRST, all, page, hold: v.hold, locale, rows: draw,
    onPage: (to) => { v.page = to; redraw(); },
    labels: { range: (x) => label("range", x), previous: () => label("previous"), next: () => label("next") },
  });

  patch(root, Card({
    title, subtitle,
    parts: { head: part("header"), title: part("title"), subtitle: part("subtitle") },
    className: part("card"),
    attrs: { "aria-label": title || null, "aria-busy": off && "true", "data-phase": phase },
    body: [
      str(d.note) && h("p", { class: part("note") }, d.note),
      // A file the user fills in first is step 1, in front of them, and the upload is step 2.
      href && template
        ? h("ol", { class: part("steps") },
          h("li", {}, h("span", { class: "aui-file-upload__n", "aria-hidden": "true" }, n(1)),
            h("a", { ...control("leave", "template"), class: `aui-btn aui-btn--ghost ${part("template")}`, href, target: "_top", download: "" }, Icon("download", 14), template)),
          h("li", {}, h("span", { class: "aui-file-upload__n", "aria-hidden": "true" }, n(2)), files()))
        : files(),
      errorBox(v),
      // How far the files are, on its own line from the start: the two buttons under it never move.
      h("div", { class: part("state") },
        h("span", { class: part("status"), role: "status" }, status),
        // One file says it on its own row. Not in the status, which would read out every step.
        far && [
          h("span", { key: "total", class: `aui-num ${part("total")}` }, label("total", sizes(far.bytes, locale, far.part))),
          ProgressBar({ className: part("progress"), label: label("totalName"), value: Math.round(far.part * 100), valueText: `${Math.round(far.part * 100)}%` }),
        ],
        onWay > 1 && !off && h("button", {
          ...control("input", "stop-all"),
          class: `aui-btn aui-btn--link ${part("stop")}`, type: "button",
          onclick: () => up.cancelAll(),
        }, label("stopAll"))),
    ],
    footer: h("footer", { class: part("actions") },
      cancel,
      h("button", {
        ...control("commit", "submit"), class: `aui-btn aui-btn--primary ${part("submit")}`, type: "button", disabled: off || busy || !ready.length, "aria-busy": sending && "true", onclick: submit,
      }, sending ? [Spinner(), str(d.busyLabel) ?? label("busy")] : str(d.submitLabel) ?? label("submit", { count: total }))),
  }));
  keepPageHeight(root, v.hold);
  keepHeight(root, ctx.size !== "full");
  if (stopping && !focusIn(root)) {
    const to = [".aui-drop__area", ".aui-drop__file:is([data-status=uploading], [data-status=waiting])", ".aui-drop__file"];
    focusOn(to.map((x) => root.querySelector<HTMLElement>(x)).find(Boolean));
  }
}

// ---------- for the agent ----------

/** The files as they are now. Their names are the user's words: in `selected`, never in the sentence. */
function describe(ctx: Ctx): Partial<ScreenState> {
  const v = views.get(ctx.root);
  if (ctx.view !== "ready" || !v) return {};
  const answer = saved(ctx.props), name = str(obj<FileUploadData>(ctx.data).title);
  if (answer) return { selected: { files: answer.files } };
  const { accept, maxSize, maxFiles } = rulesOf(ctx.data), files = usable(v);
  const items = v.up.items().map((x) => (v.refused[x.ref ?? ""] ? { ...x, status: "failed", problem: "refused" } : x));
  const shown = {
    accept, maxSize, maxFiles,
    files: items.map(({ name, status, problem, progress }) => ({ name, status, problem, percent: progress === undefined ? undefined : Math.round(progress * 100) })),
  };
  if (v.phase !== "idle" || v.error) return { shown, selected: { files: (v.whole ?? v.result)?.files ?? files } };
  const onWay = items.filter((x) => x.status === "waiting" || x.status === "uploading").length, failed = items.filter((x) => x.status === "failed").length;
  const said = [files.length && `${files.length} uploaded`, onWay && `${onWay} on the way`, failed && `${failed} that can't be used`].filter(Boolean).join(", ");
  return {
    text: `${name ? `"${name}"` : "The card"} asks the user for files. ${said ? `So far: ${said}. They haven't sent them yet.` : "They haven't added one yet."}`,
    shown, selected: { files },
  };
}

export const FileUpload = /* @__PURE__ */ defineComponent<FileUploadData, FileUploadResult, FileUploadProps>({
  name: "FileUpload",
  tag: "aui-file-upload",
  kind: "input",
  meta: {
    title: "File upload",
    whenToUse: "The agent needs one or more files from the user to go on: photos, a PDF, a spreadsheet to import. Each file goes to your server with real progress, and the agent gets references, names and sizes.",
    whenNotToUse: "A file is one of several answers in a form (a field of type file in FormApproval, Wizard or FormCanvas). Showing the files a record already has (RecordsList). Watching the import that follows (JobProgress). Text the user can paste in the chat.",
    mobile: "same",
  },
  parts: fileUploadParts,
  labels: fileUploadLabels,
  events: {
    ready: READY_EVENT,
    retry: RETRY_EVENT,
    submit: { detail: "{ files: { id: string; url?: string; name: string; size?: number }[]; retry?: true }", doc: "The user pressed the button with every file uploaded. Use the files in the callback; return a Promise to keep the card busy until it settles (a rejection keeps the card open with its message). Again with retry for the ones that didn't go through, if the user tries those again." },
    check: CHECK_EVENT,
    cancel: { detail: "undefined", doc: "The user cancelled (also from the empty and error states); what was on its way is aborted. A returned Promise keeps the card busy the same way. Fires once." },
    screenChange: SCREEN_EVENT,
    track: TRACK_EVENT,
  },
  tracks: {
    shown: { doc: "The card was first shown." },
    submitted: { doc: "The user sent the files. msSinceShown is the time they took. Which files is never sent.", perAttempt: true, ends: true },
    failed: { doc: "The answer didn't go through (onSubmit threw or was rejected); the card stays open. The reason is never sent.", perAttempt: true },
    unconfirmed: UNCONFIRMED_TRACK,
    partial: PARTIAL_TRACK,
    cancelled: { doc: "The user cancelled (also from the empty and error states). msSinceShown is the time they took to decide.", ends: true },
  },
  reports: [
    { from: "onSubmit", means: "submitted", result: "The user added files: pass on { files }, the references, names and sizes the agent waits for. Your server has what is in them; the agent reads that with an action of its own." },
    { from: "onCancel", means: "cancelled", result: "The user cancelled: tell the waiting agent that there are no files." },
  ],
  props: ["answer"],
  answered: (props) => !!saved(props),
  describe,
  render(ctx) {
    const { root } = ctx;
    let v = views.get(root);
    if (!v) {
      const made: View = {
        ...asking<Ctx, FileUploadResult>(ctx, uid("aui-file-upload")), page: 1, hold: {}, folder: false, refused: {},
        up: createUploads(() => ({ ...rulesOf(made.ctx.data), onUpload: made.ctx.props.onUpload }), () => paint(made)),
      };
      views.set(root, (v = made));
    }
    const view = v;
    v.ctx = ctx;
    checkAnswer(v, !!saved(ctx.props), "FileUpload", "{ files: { id, name }[] } or { cancelled: true }");
    if (v.answered && v.up.busy()) v.up.cancelAll(); // answered somewhere else: nothing more is sent from here
    paint(v);
    return (removed) => {
      if (!removed) return;
      view.up.stop();
      views.delete(root);
    };
  },
}, schema);
