// CodeCanvas: an editor where the user and the agent write a query, a formula or a payload together, and
// CodeCanvas.Card, an optional box about it for the chat. It colors and checks the code and never runs it: the app does (onRun), and it shows the result.
import { control } from "../../core/control.ts";
import { setFieldValue, shift } from "../../core/caret.ts";
import { defineComponent, READY_EVENT, RETRY_EVENT, SCREEN_EVENT, TRACK_EVENT } from "../../core/define.ts";
import { h, patch, type Child } from "../../core/dom.ts";
import { createDraft, type Draft } from "../../core/draft.ts";
import { fire, reasonOf } from "../../core/fire.ts";
import { focusIn, focusOn, unfocused } from "../../core/focus.ts";
import { uid } from "../../core/ids.ts";
import { stateBlock } from "../../core/state.ts";
import { motionOff } from "../../core/theme.ts";
import type { Component, ComponentDef, RenderContext, ScreenState, TrackDoc } from "../../core/types.ts";
import { copyButton } from "../../primitives/copy-button.ts";
import { Icon } from "../../primitives/Icon.ts";
import { bone } from "../../primitives/Skeleton.ts";
import { check, diffLines, lineAt, toLines, tokenize, type Problem } from "./code.ts";
import { CARD_TRACKS, cardScreen, drawCard, drawNarrow, narrowScreen, OPEN_EVENT } from "../../primitives/CanvasCard.ts";
import { schema } from "./schema.gen.ts";
import { codeLabels, codeParts } from "./labels.ts";
import type { CodeCanvasCardProps, CodeCanvasData, CodeCanvasProps, CodeCanvasRun, CodeLanguage } from "./types.ts";

export type {
  CodeCanvasCardProps, CodeCanvasData, CodeCanvasLabel, CodeCanvasPart, CodeCanvasProblem, CodeCanvasProps, CodeCanvasResult, CodeCanvasRun, CodeLanguage,
} from "./types.ts";

type Ctx = RenderContext<CodeCanvasData, never, CodeCanvasProps>;

/** Milliseconds after the last key before the code is checked, and that "Saved" stays. */
const CHECK = 250;
const SAVED = 2000;
/** The rows of a result that are drawn. */
const MAX_ROWS = 50;
/** Longer code (a pasted dump) has no colors: they are drawn anew with every key. */
const MAX_COLORED = 40_000;

// ---------- the data, with everything wrong dropped ----------

interface Model { canvasTitle?: string; title: string; intro?: string; language: CodeLanguage; code: string; runLabel?: string; lastRun?: CodeCanvasRun }

/** Text, or a number the agent sent as one; its line breaks as a field has them. */
const text = (v: unknown): string | undefined =>
  typeof v === "string" ? v.replace(/\r\n?/g, "\n") : typeof v === "number" && Number.isFinite(v) ? String(v) : undefined;
const object = (v: unknown) => (v && typeof v === "object" ? v : {}) as Record<string, unknown>;

function clean(raw: unknown): Model {
  const d = object(raw), run = object(d.lastRun);
  return {
    canvasTitle: text(d.canvasTitle),
    title: text(d.title) ?? "",
    intro: text(d.intro),
    language: (["json", "formula", "text"] as const).find((x) => x === d.language) ?? "sql",
    code: text(d.code) ?? "",
    runLabel: text(d.runLabel),
    lastRun: typeof run.ok === "boolean" ? { ok: run.ok, at: text(run.at) ?? "", rows: typeof run.rows === "number" ? run.rows : undefined, error: text(run.error) } : undefined,
  };
}

/** A result as drawn: a table, or plain output. count: all its rows, drawn or not. */
interface Result { columns: string[]; rows?: unknown[][]; count: number; output: string; note?: string }
function cleanResult(raw: unknown): Result {
  const r = object(raw);
  const rows = Array.isArray(r.rows) ? r.rows.filter(Array.isArray) as unknown[][] : undefined;
  return { columns: Array.isArray(r.columns) ? r.columns.map((c) => text(c) ?? "") : [], rows: rows?.slice(0, MAX_ROWS), count: rows?.length ?? 0, output: text(r.output) ?? "", note: text(r.note) };
}

/** What the app's own check found. */
function cleanProblem(raw: unknown): Problem | null {
  if (!raw || typeof raw !== "object") return null;
  const { message, line } = raw as { message?: unknown; line?: unknown };
  const at = Number.isInteger(line) && (line as number) > 0 ? (line as number) : undefined;
  const says = text(message);
  return says ? { message: says, line: at } : { key: "checkFailed", line: at };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// ---------- the canvas's own state ----------

type Run = { ok: true; result: Result; ms: number; code: string } | { ok: false; message: string; code: string };

interface View {
  ctx: Ctx;
  id: string;
  draft: Draft<Model>;
  /** What the app last gave: what differs from it is the user's. */
  given: Model;
  /** The app's data the draft's base was read from (or what was last sent). */
  raw: unknown;
  /** The field's text in the HTML. What the user sees is its value, which follows the draft. */
  first: string;
  caret: number;
  /** The user has written since they entered the field: Tab indents. Until then, and after Esc, it moves on. */
  wrote: boolean;
  /** The code before the agent's last change, its lines (from 0) until the user changes them, and how many it removed. */
  before: string | null;
  agent: Set<number>;
  removed: number;
  /** It took the place of what the user was typing. */
  replaced: boolean;
  /** Counts the agent's changes: each flashes once. 0: nothing to flash. */
  flash: number;
  flashes: number;
  /** A line to bring into view after the next draw. */
  show: number | null;
  diff: boolean;
  problem: Problem | null;
  checking: boolean;
  /** The code last checked, and which check is the latest one. */
  checked: string | null;
  turn: number;
  /** The app's own check has seen it too (or had nothing to add). */
  asked: boolean;
  timer: ReturnType<typeof setTimeout> | undefined;
  running: boolean;
  run: Run | null;
  saving: "saving" | "saved" | null;
  savedTimer: ReturnType<typeof setTimeout> | undefined;
  /** Why the next share happens. */
  reason: "edit" | "run" | undefined;
  /** What the live region says. */
  say: string;
  /** The last draw showed the canvas: what comes in next is a change. */
  ready: boolean;
  sending: boolean;
  painting: boolean;
  gone: boolean;
}
const views = new WeakMap<HTMLElement, View>();

function view(ctx: Ctx): View {
  let v = views.get(ctx.root);
  if (!v) {
    const made: View = {
      ctx, id: uid("aui-cod"), draft: createDraft(clean(ctx.data), same, () => send(made)), given: clean(ctx.data), raw: ctx.data, first: "", caret: 0, wrote: false,
      before: null, agent: new Set(), removed: 0, replaced: false, flash: 0, flashes: 0, show: null, diff: false, problem: null, checking: false, checked: null, asked: false, turn: 0, timer: undefined,
      running: false, run: null, saving: null, savedTimer: undefined, reason: undefined, say: "", ready: false, sending: false, painting: false, gone: false,
    };
    views.set(ctx.root, (v = made));
  }
  v.ctx = ctx;
  return v;
}

/** The app's data with the user's code and the last run written in; everything else goes back as it came. */
function outgoing(v: View): CodeCanvasData {
  const was = clean(v.raw), { code, lastRun } = v.draft.model;
  return { ...(v.raw as CodeCanvasData), ...(code !== was.code && { code }), ...(!same(lastRun, was.lastRun) && { lastRun }) };
}

function send(v: View): void {
  const data = (v.raw = outgoing(v));
  const reason = v.reason ?? "edit";
  v.reason = undefined;
  v.sending = true;
  try {
    // Removed: there is nothing left to draw, only the app to tell.
    if (v.gone) v.ctx.emit("dataChange", { data, reason });
    else v.ctx.setData(data, reason);
  } finally { v.sending = false; }
  if (!v.gone) paint(v);
}

/** The agent's marks, on the lines that are still as it wrote them. */
function keepMarks(v: View, old: string, now: string): void {
  if (!v.agent.size) return;
  v.agent = new Set(diffLines(old.split("\n"), now.split("\n")).flatMap((d) => (d.op === " " && v.agent.has(d.a!) ? [d.b!] : [])));
  if (!v.agent.size) settle(v);
}

/** Nothing of the agent's is marked any more. */
function settle(v: View): void {
  v.before = null;
  v.agent = new Set();
  v.replaced = v.diff = false;
}

/** The app's data, when it says something new. */
function receive(v: View): void {
  const { ctx, draft } = v;
  const next = clean(ctx.data);
  const { base, model: mine } = draft;
  if (draft.news(next)) {
    if (!v.sending) v.given = next;
    const changed = next.code !== base.code && next.code !== mine.code;
    // Not the agent's change: the first data after loading, the app's answer to the user's own, or no code any more.
    if (changed && typeof object(ctx.data).code === "string" && v.ready && !v.sending && ctx.view === "ready") {
      const lines = diffLines(mine.code.split("\n"), next.code.split("\n"));
      v.before = mine.code;
      v.agent = new Set(lines.flatMap((d) => (d.op === "+" ? [d.b!] : [])));
      v.removed = lines.filter((d) => d.op === "-").length;
      v.replaced = mine.code !== base.code;
      v.diff = false;
      v.flash = ++v.flashes;
      v.show = v.agent.size ? Math.min(...v.agent) : null;
      v.say = agentSays(v);
    } else if (changed) keepMarks(v, mine.code, next.code);
    if (changed) v.caret = shift(mine.code, next.code, v.caret, v.caret)[0];
    v.raw = ctx.data;
    draft.take(next, { ...next, code: changed ? next.code : mine.code, lastRun: same(next.lastRun, base.lastRun) ? mine.lastRun : next.lastRun });
  } else if (same(next, base)) v.raw = ctx.data;
  // The last run failed before the canvas was shown: the user sees why.
  if (!v.ready && !v.run && draft.model.lastRun?.ok === false) v.run = { ok: false, message: draft.model.lastRun.error || ctx.label("lastRunFailed"), code: draft.model.code };
  v.ready = ctx.view === "ready";
}

// ---------- checking ----------

const checkKey = ({ language, code }: Model) => `${language} ${code}`;

/** The app has its own check, and the canvas is shown (it has room). */
const asks = ({ ctx }: View) => typeof ctx.props.onValidate === "function" && ctx.view === "ready" && ctx.size !== "compact";

/** Checks the code: at once, or a Promise while the app's own check works. */
function verify(v: View, own = asks(v)): Promise<void> | undefined {
  const { ctx, draft: { model } } = v;
  clearTimeout(v.timer);
  const turn = ++v.turn;
  const { code, language } = model;
  v.checked = checkKey(model);
  v.checking = false;
  v.problem = check(code, language);
  v.asked = own || !!v.problem;
  if (!own || v.problem) return;
  const failed = (err: unknown): Problem => ({ message: reasonOf(err, v.ctx.label("checkFailed")) });
  try {
    const answer = fire(ctx, "validate", { code, language });
    if (typeof (answer as Promise<unknown> | undefined)?.then === "function") {
      v.checking = true;
      const done = (p: Problem | null) => {
        if (turn !== v.turn || v.gone) return; // the code changed meanwhile
        v.checking = false;
        v.problem = p;
        paint(v);
      };
      return (answer as Promise<unknown>).then((p) => done(cleanProblem(p)), (err) => done(failed(err)));
    }
    v.problem = cleanProblem(answer);
  } catch (err) { v.problem = failed(err); }
}

/** Goes on when the code is valid, else takes the user to the problem. */
function whenValid(v: View, go: () => void, stop: (problem: string) => string): void {
  const wait = verify(v);
  const turn = v.turn;
  const next = () => {
    if (v.gone) return;
    if (turn !== v.turn) return whenValid(v, go, stop);
    if (!v.problem) return go();
    v.say = stop(says(v.ctx, v.problem));
    paint(v);
    goToProblem(v);
  };
  if (!wait) return next();
  paint(v);
  void wait.then(next);
}

const says = (ctx: Ctx, p: Problem) => ("key" in p ? ctx.label(p.key, ...(p.args ?? []).map((x) => (typeof x === "number" ? ctx.format.number(x) : x))) : p.message);
const saysWhere = (ctx: Ctx, p: Problem) => (p.line ? ctx.label("atLine", ctx.format.number(p.line), says(ctx, p)) : says(ctx, p));

const fieldOf = (v: View) => v.ctx.root.querySelector<HTMLTextAreaElement>("textarea")!;

/** Brings a line into view in the editor; the page around it stays where it is. */
function reveal(v: View, line: number, smooth = false): void {
  const box = v.ctx.root.querySelector<HTMLElement>("[data-scrolls]"), el = v.ctx.root.querySelector(".aui-code__colors")?.children[line];
  if (!box || !el) return;
  const a = box.getBoundingClientRect(), b = el.getBoundingClientRect();
  const by = b.top < a.top ? b.top - a.top : b.bottom > a.bottom ? b.bottom - a.bottom : 0;
  if (by) box.scrollBy({ top: by, behavior: smooth && !motionOff(box) ? "smooth" : "auto" });
}

function goToProblem(v: View): void {
  if (v.diff) {
    v.diff = false;
    paint(v);
  }
  const field = fieldOf(v), line = v.problem?.line;
  focusOn(field);
  if (!line) return;
  const lines = field.value.split("\n");
  const at = lines.slice(0, line - 1).reduce((n, l) => n + l.length + 1, 0);
  field.setSelectionRange(at, at + (lines[line - 1]?.length ?? 0));
  reveal(v, line - 1);
  place(v);
}

// ---------- what the user does ----------

/** The user changed the code: kept and colored at once, checked after a moment, shared after the pause. */
function typed(v: View): void {
  const { draft } = v, field = fieldOf(v), old = draft.model.code;
  draft.model = { ...draft.model, code: field.value };
  v.caret = field.selectionStart;
  v.wrote = true;
  v.flash = 0;
  keepMarks(v, old, field.value);
  // Its line may have moved: the next check says.
  if (v.problem) v.problem = { ...v.problem, line: undefined };
  v.checking = false;
  v.turn++;
  v.reason = "edit";
  v.ctx.track("edited");
  clearTimeout(v.timer);
  v.timer = setTimeout(() => { void verify(v); paint(v); }, CHECK);
  draft.later();
  paint(v);
}

/** The caret moved. */
function place(v: View): void {
  if (v.painting) return;
  const { value, selectionStart: at } = fieldOf(v);
  // Written without an input event (yet): a draw now would put the old code back.
  if (value !== v.draft.model.code) return typed(v);
  if (at === v.caret) return;
  v.caret = at;
  paint(v);
}

/** The user left the field: what they wrote is shared now. */
function left(v: View): void {
  if (v.painting) return;
  v.wrote = false;
  v.draft.flush();
}

/** Writes over from..to as if typed, so the browser's own undo has it, and selects start..end. */
function write(v: View, words: string, from: number, to: number, start: number, end = start): void {
  const field = fieldOf(v), now = field.value.slice(0, from) + words + field.value.slice(to);
  focusOn(field);
  field.setSelectionRange(from, to);
  try { field.ownerDocument.execCommand("insertText", false, words); } catch { /* not in this browser: written below */ }
  if (field.value !== now) {
    field.value = now;
    typed(v);
  }
  field.setSelectionRange(start, end);
  place(v);
}

function key(v: View, e: KeyboardEvent): void {
  if (e.isComposing) return;
  const field = fieldOf(v), { value, selectionStart: from, selectionEnd: to } = field;
  if (e.key === "Escape") {
    if (!v.wrote) return;
    v.wrote = false;
    e.stopPropagation(); // it gives Tab back: it doesn't close what the canvas is in
  } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    run(v);
  } else if (e.key === "Tab" && v.wrote && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    if (!e.shiftKey && !value.slice(from, to).includes("\n")) return write(v, "  ", from, to, from + 2);
    // Every selected line moves; one the selection only touches the start of doesn't.
    const start = value.lastIndexOf("\n", from - 1) + 1;
    const end = value.indexOf("\n", to - (to > from && value[to - 1] === "\n" ? 1 : 0));
    const stop = end < 0 ? value.length : end;
    const lines = value.slice(start, stop).split("\n").map((l) => (e.shiftKey ? l.replace(/^ {1,2}/, "") : `  ${l}`)).join("\n");
    if (lines === value.slice(start, stop)) return;
    if (from === to) return write(v, lines, start, stop, Math.max(start, from - (stop - start - lines.length)));
    write(v, lines, start, stop, start, start + lines.length);
  } else if (e.key === "Enter" && !e.shiftKey && !e.altKey) {
    e.preventDefault();
    const line = value.slice(value.lastIndexOf("\n", from - 1) + 1, from);
    const next = `\n${/^[ \t]*/.exec(line)![0]}${/[([{]\s*$/.test(line) ? "  " : ""}`;
    write(v, next, from, to, from + next.length);
  }
}

function undo(v: View): void {
  const code = v.before ?? "";
  settle(v);
  paint(v);
  write(v, code, 0, fieldOf(v).value.length, 0);
  v.say = v.ctx.label("undone");
  paint(v);
}

function dismiss(v: View): void {
  settle(v);
  paint(v);
  focusOn(fieldOf(v));
}

function toggleDiff(v: View): void {
  v.diff = !v.diff;
  paint(v);
  if (!v.diff) focusOn(fieldOf(v));
}

/** "line 7" at the end of an error, and the number anywhere in it. */
const LINE = /\bline (\d+)/i;
const LINE_AT_END = /\s*\(?\b(?:at |on )?line \d+\)?\.?\s*$/i;

function run(v: View): void {
  if (v.running || typeof v.ctx.props.onRun !== "function") return;
  v.running = true;
  whenValid(v, () => void start(v), (problem) => { v.running = false; return v.ctx.label("notRun", problem); });
}

async function start(v: View): Promise<void> {
  v.draft.flush(); // the agent sees what runs
  const { code, language } = v.draft.model;
  v.say = v.ctx.label("running");
  paint(v);
  const t0 = performance.now();
  let lastRun: CodeCanvasRun;
  try {
    const result = cleanResult(await fire(v.ctx, "run", { code, language }));
    if (v.gone) return;
    v.run = { ok: true, result, ms: performance.now() - t0, code };
    lastRun = { ok: true, at: new Date().toISOString(), ...(result.rows && { rows: result.count }) };
    v.say = result.rows ? v.ctx.label("ran", countRows(v.ctx, result.count)) : v.ctx.label("done");
    v.ctx.track("ran");
  } catch (err) {
    if (v.gone) return;
    const message = reasonOf(err, v.ctx.label("runFailed"));
    v.run = { ok: false, message, code };
    lastRun = { ok: false, at: new Date().toISOString(), error: message.slice(0, 300) };
    v.say = ""; // the result panel is an alert
    const line = LINE.exec(message)?.[1];
    if (line && v.draft.model.code === code) v.problem = { message: message.replace(LINE_AT_END, "") || message, line: Number(line) };
    v.ctx.track("run_failed");
  }
  v.running = false;
  v.draft.model = { ...v.draft.model, lastRun };
  v.reason = "run";
  v.draft.flush();
  paint(v);
}

function save(v: View): void {
  if (v.saving === "saving" || typeof v.ctx.props.onSave !== "function") return;
  clearTimeout(v.savedTimer);
  v.saving = "saving";
  whenValid(v, () => void keep(v), (problem) => { v.saving = null; return problem; });
}

async function keep(v: View): Promise<void> {
  v.draft.flush();
  const { code, language } = v.draft.model;
  paint(v);
  try {
    await fire(v.ctx, "save", { code, language });
    if (v.gone) return;
    v.saving = "saved";
    v.say = v.ctx.label("saved");
    v.savedTimer = setTimeout(() => { v.saving = null; paint(v); }, SAVED);
    v.ctx.track("saved");
  } catch (err) {
    if (v.gone) return;
    v.saving = null;
    v.say = reasonOf(err, v.ctx.label("saveFailed"));
    v.problem = { message: v.say };
    v.ctx.track("save_failed");
  }
  paint(v);
}

// ---------- drawing ----------

const eyebrow = (ctx: Ctx) => h("span", { class: `aui-badge ${ctx.part("eyebrow")}` }, Icon("zap", 12), ctx.label("eyebrow"));
const dot = () => h("span", { class: "aui-code__pulse", "aria-hidden": "true" });
const countRows = (ctx: Ctx, n: number) => ctx.label("rows", n, ctx.format.number(n));
/** The sign of the Enter key, drawn: few fonts have the character, and finding one that does slows the first drawing down. */
const enterSign = () => h("svg", { class: "aui-code__enter", viewBox: "0 0 20 20", fill: "none", stroke: "currentColor", "stroke-width": 2.6 }, h("path", { d: "M18 3v9H3 M8 7l-5 5 5 5" }));
const isMac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

/** The code line by line, in colors: text in spans, whatever it says. */
const colored = (code: string, language: CodeLanguage) => toLines(tokenize(code, code.length > MAX_COLORED ? "text" : language))
  .map((tokens) => tokens.map(([kind, words]) => (kind === "plain" || kind === "id" ? words : h("span", { class: `aui-code__${kind}` }, words))));

/** "3", "3–5", "3, 7 and 9" */
function lineList(ctx: Ctx, lines: number[]): string {
  const n = ctx.format.number;
  const runs: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const from = i;
    while (lines[i + 1] === lines[i]! + 1) i++;
    runs.push(i > from ? `${n(lines[from]!)}–${n(lines[i]!)}` : n(lines[i]!));
  }
  return runs.length > 1 ? ctx.label("lines", runs.slice(0, -1).join(", "), runs[runs.length - 1]) : runs[0]!;
}

function agentSays(v: View): string {
  const { ctx, removed } = v;
  const lines = [...v.agent].sort((a, b) => a - b).map((i) => i + 1);
  return lines.length ? ctx.label("agentChanged", lineList(ctx, lines), lines.length) : removed ? ctx.label("agentRemoved", removed, ctx.format.number(removed)) : ctx.label("agentEdited");
}

function note(v: View): HTMLElement {
  const { ctx } = v, { label, part } = ctx;
  const words = agentSays(v), who = label("agent");
  const link = (props: object, ...children: Child[]) => h("button", { class: "aui-code__link", type: "button", ...props }, children);
  return h("div", { key: "note", class: part("note") }, Icon("sparkle", 14),
    h("span", {}, words.startsWith(who) ? [h("b", {}, who), words.slice(who.length)] : words, v.replaced && ` ${label("replaced")}`),
    link({ ...control("input", "show-changes"), "aria-pressed": String(v.diff), onclick: () => toggleDiff(v) }, Icon(v.diff ? "pencil" : "eye", 13), label(v.diff ? "backToEditing" : "showChanges")),
    link({ ...control("input", "undo-agent"), onclick: () => undo(v) }, Icon("undo", 13), label("undo")),
    link({ ...control("input", "dismiss-note"), "aria-label": label("dismiss"), title: label("dismiss"), onclick: () => dismiss(v) }, Icon("x", 13)));
}

function changes(v: View): HTMLElement {
  const { ctx } = v, n = (i?: number) => h("span", { "aria-hidden": "true" }, i == null ? "" : ctx.format.number(i + 1));
  return h("div", { key: "diff", class: ctx.part("diff"), dir: "ltr", role: "region", "aria-label": ctx.label("changes"), tabindex: 0 },
    diffLines(v.before!.split("\n"), v.draft.model.code.split("\n")).map((d) => h("div", { "data-op": d.op }, n(d.a), n(d.b),
      h("span", { "aria-hidden": "true" }, d.op === "-" ? "−" : d.op.trim()),
      h("span", {}, d.op !== " " && h("span", { class: "aui-sr" }, ctx.label(d.op === "+" ? "added" : "removed")), d.text || " "))));
}

function editor(v: View): HTMLElement {
  const { ctx, draft: { model: d, base } } = v, { label, part, format: { number } } = ctx;
  const bad = v.checking ? null : v.problem;
  const lines = colored(d.code, d.language);
  const above = d.code.slice(0, v.caret);
  const line = lineAt(d.code, v.caret), shared = d.code === base.code;
  const marks = (i: number) => ({ "data-agent": v.agent.has(i) || null, "data-bad": bad?.line === i + 1 || null });
  const words = bad ? saysWhere(ctx, bad) : label(v.checking ? "checking" : "valid");
  const status = { class: part("problem"), id: `${v.id}-s`, "data-state": v.checking ? "checking" : bad ? "bad" : "valid" };
  return h("div", { class: part("editor"), "data-bad": !!bad },
    v.before != null && note(v),
    h("div", { key: "scroll", class: "aui-code__scroll", "data-scrolls": true },
      v.diff && changes(v),
      h("div", { key: "code", class: part("code"), dir: "ltr", hidden: v.diff },
        h("div", { class: part("gutter"), "aria-hidden": "true" }, lines.map((_, i) => h("div", { ...marks(i), "data-current": i + 1 === line }, number(i + 1)))),
        h("div", { class: "aui-code__sheet" },
          h("div", { class: "aui-code__colors", "aria-hidden": "true", "data-flash": v.flash ? String(v.flash % 2) : null }, lines.map((l, i) => h("div", marks(i), l))),
          h("textarea", {
            ...control("input", "code"), class: part("field"), spellcheck: "false", autocapitalize: "off", autocomplete: "off", wrap: "off",
            "aria-label": label("editor", label(d.language)), "aria-describedby": `${v.id}-s ${v.id}-k`, "aria-invalid": String(!!bad),
            placeholder: d.language === "sql" ? label("placeholderSql") : d.language === "json" ? label("placeholderJson") : null,
            oninput: () => typed(v), onkeydown: (e: Event) => key(v, e as KeyboardEvent), onblur: () => left(v),
            onkeyup: () => place(v), onclick: () => place(v), onselect: () => place(v), onfocus: () => place(v),
          }, v.first)))),
    h("div", { key: "status", class: part("status") },
      h("span", {}, label(d.language)),
      h("span", { class: `aui-num ${part("position")}` }, label("position", number(line), number(above.length - above.lastIndexOf("\n")))),
      h("span", { class: part("keys"), id: `${v.id}-k`, title: label("keys") }, label("keys")),
      h("span", { class: part("share"), "data-state": shared ? "shared" : "sharing" }, shared ? Icon("check", 12) : dot(), label(shared ? "shared" : "sharing")),
      bad?.line
        ? h("button", { ...status, ...control("input", "problem"), type: "button", onclick: () => goToProblem(v) }, Icon("alert", 13), h("span", { title: words }, words))
        : h("span", status, v.checking ? dot() : Icon(bad ? "alert" : "check", 13), h("span", { title: bad && words }, words))));
}

const cell = (ctx: Ctx, x: unknown): string => {
  if (typeof x === "number") return ctx.format.number(x, { style: "number", digits: 3 });
  if (typeof x !== "object") return String(x);
  try { return JSON.stringify(x); } catch { return ""; }
};

function table(ctx: Ctx, { columns, rows }: Result): HTMLElement {
  const isNumber = columns.map((_, i) => rows!.every((r) => r[i] == null || typeof r[i] === "number") || null);
  return h("table", { class: ctx.part("table") },
    h("thead", {}, h("tr", {}, columns.map((c, i) => h("th", { scope: "col", "data-number": isNumber[i] }, c)))),
    h("tbody", {}, rows!.map((r) => h("tr", {}, columns.map((_, i) => {
      const none = r[i] == null, words = none ? ctx.label("null") : cell(ctx, r[i]);
      return h("td", { "data-number": isNumber[i], "data-null": none, title: none ? null : words }, words);
    })))));
}

function results(v: View): HTMLElement {
  const { ctx, run: r, draft: { model: d } } = v, { label, part } = ctx;
  const id = `${v.id}-r`, state = v.running ? "running" : !r ? "idle" : r.ok ? "ok" : "bad";
  // Only what can be longer than the panel takes the focus, to be scrolled with the keyboard.
  const scrolls = (state === "ok" || state === "bad") && { tabindex: 0, role: "region", "aria-labelledby": id };
  return h("section", { class: part("results"), "aria-labelledby": id },
    h("div", { class: "aui-code__results-head" },
      h("h3", { id }, label("preview")),
      h("span", { class: `aui-num ${part("resultsMeta")}`, "data-ok": state === "ok", "data-bad": state === "bad" },
        state === "running" ? label("running")
          : state === "bad" ? [Icon("alert", 13), label("failed")]
          : r?.ok && [Icon("check", 13), [r.result.rows ? countRows(ctx, r.result.count) : label("done"), label("took", ctx.format.number(r.ms)), r.result.note].filter(Boolean).join(" · ")]),
      r && !v.running && r.code !== d.code && h("span", { class: part("stale") }, Icon("info", 12), label("stale")),
      // Here and not under the message: in a low canvas, or after a long message, it would be out of view.
      state === "bad" && typeof ctx.props.onRun === "function" && h("button", { ...control("commit", "run-again"), key: "retry", class: "aui-btn aui-btn--ghost aui-code__retry", type: "button", onclick: () => run(v) }, Icon("refresh", 14), label("retry"))),
    h("div", { key: state, class: "aui-code__results-body", ...scrolls },
      state === "running" ? h("div", { class: "aui-code__sk-results", "aria-hidden": "true" }, boneTable(4, [40, 22, 18, 14]))
        : !r ? h("div", { class: "aui-code__idle" }, Icon("play", 18), h("span", {}, typeof ctx.props.onRun === "function"
          ? [label("runToSee"), " ", h("kbd", {}, isMac() ? "⌘" : "Ctrl"), " ", h("kbd", {}, label("enter"))] : label("cannotRun")))
        : !r.ok ? h("div", { class: part("failure"), role: "alert" }, Icon("alert", 16), h("div", {},
          h("p", {}, label("failedHelp")), h("pre", {}, r.message)))
        : r.result.rows && r.result.columns.length ? table(ctx, r.result)
        : h("pre", { class: part("output") }, r.result.output)));
}

function page(v: View): HTMLElement {
  const { ctx, draft: { model: d } } = v, { label, part } = ctx;
  const runs = d.runLabel || label("run"), mac = isMac(), spinner = () => h("span", { class: "aui-spinner", "aria-hidden": "true" });
  return h("div", { class: part("page") },
    h("header", { class: part("top") },
      h("div", {},
        h("div", { class: "aui-code__badges" }, eyebrow(ctx), h("span", { class: part("language") }, label(d.language))),
        h("h2", { class: part("title") }, d.title),
        d.intro && h("p", { class: part("intro") }, d.intro)),
      h("div", { class: part("actions") },
        copyButton({ className: part("copy"), control: ["copy"], text: () => v.draft.model.code, onCopy: () => ctx.track("copied"), label: label("copy"), copied: label("copied"), failed: label("copyFailed") }),
        typeof ctx.props.onSave === "function" && h("button", { ...control("commit", "save"), key: "save", class: `aui-btn aui-btn--ghost ${part("save")}`, type: "button", "aria-busy": v.saving === "saving" ? "true" : null, onclick: () => save(v) },
          v.saving === "saving" ? spinner() : v.saving && Icon("check", 14), label(v.saving ?? "save")),
        h("button", {
          ...control("commit", "run"), key: "run", class: `aui-btn aui-btn--primary ${part("run")}`, type: "button", disabled: typeof ctx.props.onRun !== "function", "aria-busy": v.running ? "true" : null,
          title: label("runKeys", runs, mac ? "⌘" : "Ctrl"), onclick: () => run(v),
        }, v.running ? [spinner(), label("running")] : [Icon("play", 13), runs, h("span", { class: "aui-code__kbd", "aria-hidden": "true" }, mac ? "⌘" : "Ctrl ", enterSign())]))),
    editor(v),
    results(v),
    h("div", { class: "aui-sr aui-code__live", role: "status", "aria-live": "polite" }, v.say));
}

/** "SQL · 12 lines" */
const aboutCode = ({ label, format }: Ctx, d: Model) => {
  const n = d.code.split("\n").length;
  return label("cardSubtitle", label(d.language), label("lineCount", n, format.number(n)));
};

// ---------- states ----------

/** ctx with this canvas's icon on an empty state that names none. */
const withIcon = (ctx: Ctx): Ctx => (typeof ctx.view === "object" && ctx.view.kind === "empty" ? { ...ctx, view: { ...ctx.view, icon: ctx.view.icon ?? "zap" } } : ctx);
const boneTable = (rows: number, widths: number[]) => Array.from({ length: rows }, (_, i) => h("div", {}, widths.map((w) => bone(`${w}%`, "10px", { i }))));

/** The lines of the loading editor: their widths, and which are indented. */
const BONES = [62, 18, 34, 40, 30, 52, 0, 26, 58, 44, 50, 22];
const INDENTED = new Set([2, 3, 4, 5, 9, 10]);

/** The canvas's states, drawn as its own page: the editor in bones, or a centered empty / error block. */
function pageState(ctx: Ctx, d: Model): void {
  const { part, label } = ctx, loading = ctx.view === "loading";
  patch(ctx.root, h("div", { class: `${part("page")} aui-code__state`, ...(loading && { role: "status", "aria-busy": "true", "aria-live": "polite" }) },
    loading && h("span", { key: "loading", class: "aui-sr" }, label("loading")),
    h("div", { class: part("top") },
      h("div", {},
        h("div", { class: "aui-code__badges" }, eyebrow(ctx)),
        d.title ? h("h2", { class: part("title") }, d.title) : h("div", { class: "aui-code__sk-title" }, bone("38%", "16px")),
        d.intro ? h("p", { class: part("intro") }, d.intro) : loading && bone("52%", "10px")),
      loading && h("div", { class: part("actions"), "aria-hidden": "true" }, bone("92px", "36px", { cls: "aui-bone--box" }))),
    !loading ? h("div", { class: "aui-code__center" }, h("div", {}, stateBlock(withIcon(ctx)))) : [
      h("div", { class: part("editor"), "aria-hidden": "true" }, h("div", { class: "aui-code__sk-code" },
        h("div", {}, BONES.map((_, i) => bone("14px", "9px", { i: i % 10 }))),
        h("div", {}, BONES.map((w, i) => h("div", { "data-indented": INDENTED.has(i) }, w > 0 && bone(`${w}%`, "9px", { i: i % 10 })))))),
      h("div", { class: part("results"), "aria-hidden": "true" },
        h("div", { class: "aui-code__results-head" }, bone("64px", "10px")),
        h("div", { class: "aui-code__sk-results" }, boneTable(3, [40, 22, 18]))),
    ]));
}

function paint(v: View): void {
  const { ctx, draft } = v, { root } = ctx;
  if (ctx.size === "compact") return drawNarrow(withIcon(ctx), draft.model.title);
  if (ctx.view !== "ready") return pageState(ctx, draft.model);
  // The server has no page to ask, and neither has the first drawing.
  const field = root.childElementCount ? root.querySelector("textarea") : null;
  v.painting = true;
  try {
    if (field) {
      setFieldValue(field, draft.model.code);
      if (focusIn(root) === field) v.caret = field.selectionStart;
    }
    // The field's text in the HTML follows the code only while nobody is in it: their caret would move.
    if (!field || focusIn(root) !== field) v.first = draft.model.code;
    v.caret = Math.min(v.caret, draft.model.code.length);
    const was = field && focusIn(root), next = was?.closest(".aui-code__results") ? ".aui-code__run" : "textarea";
    patch(root, page(v));
    // What had the focus is gone ("Try again" while it runs, a problem that is fixed): the user goes on beside it.
    if (was && !was.isConnected && unfocused()) focusOn(root.querySelector<HTMLElement>(next));
    if (v.show != null && was !== field) reveal(v, v.show, true);
    v.show = null;
  } finally { v.painting = false; }
}

// ---------- for the agent ----------

const named = (d: Model) => (d.title ? `"${d.title}"` : "The code");
const counted = (n: number, what: string) => `${n} ${what}${n === 1 ? "" : "s"}`;
const told = (ctx: Ctx, d: Model) => `${ctx.label(d.language)}, ${counted(d.code.split("\n").length, "line")}`;
const ranSays = ({ lastRun: r }: Model) => (!r ? "" : !r.ok ? " The last run failed." : ` The last run worked${r.rows == null ? "" : ` and gave ${counted(r.rows, "row")}`}.`);

/** The card's line: what is wrong, else the language and how long it is. */
const line = (ctx: Ctx, d: Model): string => {
  const bad = check(d.code, d.language);
  return bad ? saysWhere(ctx, bad) : aboutCode(ctx, d);
};

/** The editor: whether the code is valid, and the last run. The code the user wrote is in `edited`, never in the sentence. */
function describe(ctx: Ctx): Partial<ScreenState> {
  const v = views.get(ctx.root);
  if (ctx.view !== "ready" || !v) return {};
  if (ctx.size === "compact") return narrowScreen(v.draft.model.title);
  const { problem, given, draft: { model: d } } = v, changed = d.code !== given.code;
  return {
    text: `${named(d)} is on the screen: ${told(ctx, d)}${v.checking ? "" : problem ? `, with a problem${problem.line ? ` on line ${problem.line}` : ""}` : ", valid"}.${changed ? " The user changed the code." : ""}${v.running ? " It is running." : ranSays(d)}`,
    shown: { problem: problem ? saysWhere(ctx, problem) : undefined, lastRun: d.lastRun, changes: v.diff }, edited: changed ? { code: { from: given.code, to: d.code } } : {},
  };
}

// ---------- the definition ----------

const TRACKS: Record<string, TrackDoc> = {
  shown: { doc: "The canvas was first shown with its code." },
  edited: { doc: "The user changed the code for the first time. Never the code." },
  ran: { doc: "The code ran (onRun resolved).", perAttempt: true },
  run_failed: { doc: "A run failed (onRun threw or rejected).", perAttempt: true },
  saved: { doc: "The code was saved (onSave resolved).", perAttempt: true },
  copied: { doc: "The user copied the code. The code is never sent.", perAttempt: true },
  save_failed: { doc: "A save failed (onSave threw or rejected).", perAttempt: true },
  left: { doc: "The canvas was removed.", ends: true },
};

const WHEN_TO_USE = "A query, a formula, a script or a config the user and the agent write together. The agent keeps it valid, and the user runs a preview before your app saves it.";
const WHEN_NOT_TO_USE = "A snippet the agent shows once and the user copies (a code block in the chat). Settings with fixed choices (FormCanvas). Prose (ArticleCanvas).";

/** CodeCanvas.Card: the box for a chat that has none of its own. */
const cardDef: ComponentDef<CodeCanvasData, never, CodeCanvasCardProps> = {
  name: "CodeCanvas.Card",
  tag: "aui-code-canvas-card",
  block: "code",
  kind: "read-only",
  meta: { title: "Code, in the chat", whenToUse: WHEN_TO_USE, whenNotToUse: WHEN_NOT_TO_USE, mobile: "same" },
  parts: codeParts,
  labels: codeLabels,
  props: ["open"],
  events: { ready: READY_EVENT, open: OPEN_EVENT, retry: RETRY_EVENT, screenChange: SCREEN_EVENT, track: TRACK_EVENT },
  tracks: CARD_TRACKS,
  describe: (ctx) => {
    const d = clean(ctx.data);
    return ctx.view === "ready" ? cardScreen(ctx, "code", d.title, "it", told(ctx, d)) : {};
  },
  reports: [{ from: "onReady", means: "displayed", result: "The card was shown; the agent has nothing to wait for." }],
  render(ctx) {
    const d = clean(ctx.data);
    drawCard(withIcon(ctx), d.title, line(ctx, d));
  },
};

const CODE_DETAIL = "{ code: string; language: CodeLanguage }";

export const CodeCanvas = /* @__PURE__ */ defineComponent<CodeCanvasData, never, CodeCanvasProps>({
  name: "CodeCanvas",
  tag: "aui-code-canvas",
  block: "code",
  kind: "canvas",
  meta: { title: "Code editor", whenToUse: WHEN_TO_USE, whenNotToUse: WHEN_NOT_TO_USE, mobile: "desktop-only" },
  parts: codeParts,
  labels: codeLabels,
  events: {
    ready: READY_EVENT,
    retry: RETRY_EVENT,
    dataChange: {
      detail: "{ data: CodeCanvasData; reason: \"edit\" | \"run\" }",
      doc: "The code or the last run changed: 600 ms after the user stops typing, when they leave the editor, before a run or a save, or when the canvas is removed. Controlled: pass data back. Uncontrolled: the component already kept it. reason \"edit\": they changed the code; \"run\": a run ended, see data.lastRun.",
    },
    run: {
      detail: CODE_DETAIL,
      doc: "The user pressed Run and the code is valid. onRun returns the result (or a Promise of it) to show; throw or reject to show why it didn't run.",
    },
    save: {
      detail: CODE_DETAIL,
      doc: "The user pressed Save and the code is valid. onSave may return a Promise: the button is busy until it settles; throw or reject to show why it wasn't saved.",
    },
    validate: {
      detail: CODE_DETAIL,
      doc: "The built-in check found nothing: your own check may. onValidate returns (or resolves with) the problem, or null. Fires only when onValidate is set.",
    },
    screenChange: SCREEN_EVENT,
    track: TRACK_EVENT,
  },
  tracks: TRACKS,
  describe,
  reports: [{ from: "onDataChange", means: "changed", result: "The user changed the code or ran it: pass on the new data, whose code is what they see and whose lastRun says how it went." }],
  owners: { lastRun: "app" },
  canvas: { role: "code", editable: true },
  render(ctx) {
    const v = view(ctx);
    receive(v);
    // The app's own check waits for the page: the first drawing may be the server's.
    if (v.checked !== checkKey(v.draft.model)) void verify(v, v.checked !== null && asks(v));
    paint(v);
    if (!v.asked && asks(v)) {
      void verify(v);
      paint(v);
    }
    return (removed) => {
      if (!removed) return;
      v.gone = true;
      clearTimeout(v.timer);
      clearTimeout(v.savedTimer);
      v.draft.flush();
    };
  },
  card: cardDef,
}, schema) as Omit<Component<CodeCanvasProps>, "Card"> & { readonly Card: Component<CodeCanvasCardProps> };
