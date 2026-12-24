import { control } from "../../core/control.ts";
import { asking, checkAnswer, drawAnswer, drawOutcome, drawSettled, errorBox, isCancelled, settle, unsettled, type Asking } from "../../core/settle.ts";
import { dropTool, offerTool, quoted, type Tool } from "../../core/webmcp.ts";
import { CHECK_EVENT, defineComponent, PARTIAL_TRACK, READY_EVENT, RETRY_EVENT, SCREEN_EVENT, TRACK_EVENT, UNCONFIRMED_TRACK } from "../../core/define.ts";
import { keepHeight } from "../../core/keep-height.ts";
import { h, patch, type Child } from "../../core/dom.ts";
import { focusIn, focusOn, unfocused } from "../../core/focus.ts";
import { uid } from "../../core/ids.ts";
import { who } from "../../core/screen.ts";
import { list, obj, str } from "../../core/records.ts";
import { renderState } from "../../core/state.ts";
import { motionOff } from "../../core/theme.ts";
import type { RenderContext, ScreenState } from "../../core/types.ts";
import { Card } from "../../primitives/Card.ts";
import { Icon } from "../../primitives/Icon.ts";
import { bone } from "../../primitives/Skeleton.ts";
import { Spinner } from "../../primitives/Spinner.ts";
import { schema } from "./schema.gen.ts";
import { askUserQuestionLabels, askUserQuestionParts } from "./labels.ts";
import type { AskAnswer, AskOption, AskQuestion, AskUserQuestionData, AskUserQuestionProps, AskUserQuestionResult } from "./types.ts";

export type { AskAnswer, AskOption, AskQuestion, AskUserQuestionData, AskUserQuestionLabel, AskUserQuestionPart, AskUserQuestionProps, AskUserQuestionResult } from "./types.ts";

type Ctx = RenderContext<AskUserQuestionData, AskUserQuestionResult, AskUserQuestionProps>;
interface Question { question: string; header: string; options: (Partial<AskOption> & { label: string })[]; many: boolean; key: string }
/** What the user did on a question so far: the options by their place, and their own words. */
interface Page { chosen: number[]; own: string }

const MAX_QUESTIONS = 4;
const MAX_OPTIONS = 4;
/** One letter of a question that types in. */
const LETTER_MS = 18;
/** The chosen row shows this long before the next question comes. */
const TURN_MS = 180;

/** The answers, and where the user is. All of it stays when the data or the size changes. */
interface View extends Asking<Ctx, AskUserQuestionResult> {
  /** By question, so new data keeps the answers of the questions that stayed. */
  pages: Map<string, Page>;
  at: number;
  /** The questions that typed in already. */
  typed: Set<string>;
  /** The one that types in now, and how many letters show. */
  typing?: { key: string; letters: number; timer: ReturnType<typeof setTimeout> };
  turning?: ReturnType<typeof setTimeout>;
}
const views = new WeakMap<HTMLElement, View>();

/** The questions that can be asked: with words and at least one option. */
function questionsOf(ctx: Ctx): Question[] {
  return list<AskQuestion>(obj<AskUserQuestionData>(ctx.data).questions)
    .map((q) => ({ q, question: str(q.question), options: list<AskOption>(q.options).filter((o): o is AskOption => !!str(o.label)).slice(0, MAX_OPTIONS) }))
    .filter((x) => x.question && x.options.length)
    .slice(0, MAX_QUESTIONS)
    .map(({ q, question, options }, i) => ({
      question: question!, options, many: q.multiSelect === true, header: str(q.header) ?? ctx.label("unnamed", { number: ctx.format.number(i + 1) }),
      key: JSON.stringify([i, question, options.map((o) => o.label)]),
    }));
}

const pageOf = (v: View, q: Question): Page => {
  let page = v.pages.get(q.key);
  if (!page) v.pages.set(q.key, (page = { chosen: [], own: "" }));
  return page;
};
const answered = (p: Page) => p.chosen.length > 0 || !!p.own.trim();

function answerOf(v: View, q: Question): AskAnswer {
  const page = pageOf(v, q), own = page.own.trim();
  if (!answered(page)) return { header: q.header, skipped: true };
  return { header: q.header, selected: page.chosen.map((i) => q.options[i]!.label), ...(own && { otherText: own }) };
}

/** What the saved answer says, or nothing it can draw. */
function saved({ answer }: Readonly<AskUserQuestionProps>): { answers?: AskAnswer[]; cancelled?: boolean } | null {
  if (unsettled(answer)) return null;
  if (isCancelled(answer)) return { cancelled: true };
  const { answers } = obj<AskUserQuestionResult>(answer);
  const said = Array.isArray(answers) ? answers.map((a) => obj<AskAnswer>(a)) : [];
  if (!said.length) return null;
  const all = said.map((a): AskAnswer => ({ header: str(a.header) ?? "", selected: Array.isArray(a.selected) ? a.selected.filter((x) => str(x)) : [], otherText: str(a.otherText) }));
  return all.some((a) => a.selected!.length || a.otherText) ? { answers: all } : { cancelled: true };
}

/** "A, B and C", in the reader's language. */
function listed(locale: string, names: string[]): string {
  const options = { type: "conjunction" } as const;
  try { return new Intl.ListFormat(locale, options).format(names); } catch { return new Intl.ListFormat(undefined, options).format(names); }
}

const NAMES = [34, 28, 40];
/** A question with three options in bones, then the buttons. */
const skeleton = (): Child => [
  h("div", { class: "aui-ask__title" }, bone("70%", "12px")),
  h("div", { class: "aui-rec__edge" }, NAMES.map((width, i) => h("div", { class: "aui-ask__option aui-ask__sk-option" },
    h("span", { class: "aui-sk-stack" }, bone(`${width}%`, "10px", { i }), bone("60%", "8px", { i })), bone("20px", "20px", { cls: "aui-bone--box", i })))),
  h("div", { class: "aui-rec__foot" }, bone("56px", "32px", { cls: "aui-bone--box" }), bone("76px", "32px", { cls: "aui-bone--box" })),
];

/** What the card shows now: drawn by paint, said by describe. */
function read(v: View) {
  const questions = questionsOf(v.ctx), n = questions.length, at = Math.max(0, Math.min(v.at, n - 1)), q = questions[at];
  return { questions, n, at, q, last: at === n - 1, page: q && pageOf(v, q) };
}

/** Stops the typing with the whole question there. Not drawn. */
function typedOut(v: View): boolean {
  if (!v.typing) return false;
  clearTimeout(v.typing.timer);
  v.typing = undefined;
  return true;
}

/** A question the user sees for the first time types in, unless motion is off. */
function typeIn(v: View, q: Question): void {
  if (v.typing && v.typing.key !== q.key) typedOut(v);
  if (v.typed.has(q.key)) return;
  v.typed.add(q.key);
  const { root } = v.ctx;
  if (!root.isConnected || motionOff(root)) return; // the server's drawing has no page either
  const letters = [...q.question];
  const tick = () => {
    const t = v.typing;
    if (!t) return;
    t.letters++;
    const [now, rest] = [".aui-ask__typed", ".aui-ask__rest"].map((s) => root.querySelector(s));
    // Motion can go off after the first draw: a theme provider sets it once its cards are there.
    if (t.letters >= letters.length || !now || !rest || motionOff(root)) {
      typedOut(v);
      return paint(v);
    }
    // Only the two texts: a whole draw for a letter would be 18 times the work.
    now.textContent = letters.slice(0, t.letters).join("");
    rest.textContent = letters.slice(t.letters).join("");
    t.timer = setTimeout(tick, LETTER_MS);
  };
  v.typing = { key: q.key, letters: 1, timer: setTimeout(tick, LETTER_MS) };
}

/** To another question. The focus goes along when the user's was in the card. */
function turn(v: View, to: number): void {
  const { root } = v.ctx, follow = !!focusIn(root) || unfocused();
  clearTimeout(v.turning);
  v.at = to;
  v.error = null;
  paint(v);
  if (follow) focusOn(root.querySelector<HTMLElement>(".aui-ask__card"));
}

/** The last question is behind the user: the answers go out, or, with every question skipped, a cancel. */
function finish(v: View): void {
  if (v.phase !== "idle") return;
  clearTimeout(v.turning);
  typedOut(v);
  const answers = read(v).questions.map((q) => answerOf(v, q)), redraw = () => paint(v);
  const some = answers.some((a) => !a.skipped);
  v.ctx.track(some ? "answered" : "cancelled");
  if (some) settle(v, "submit", redraw, { answers });
  else settle(v, "cancel", redraw);
}

function next(v: View): void {
  const { at, last, page } = read(v);
  if (v.phase !== "idle" || !page || !answered(page)) return;
  if (last) finish(v);
  else turn(v, at + 1);
}

/** Without an answer to this question; with rest, to none of the ones after it either. */
function skip(v: View, rest: boolean): void {
  const { questions, at, last } = read(v);
  if (v.phase !== "idle") return;
  for (const q of rest ? questions.slice(at) : questions.slice(at, at + 1)) v.pages.delete(q.key);
  if (rest || last) finish(v);
  else turn(v, at + 1);
}

function choose(v: View, i: number): void {
  const { at, last, page, q } = read(v);
  if (v.phase !== "idle" || !page || !q) return;
  v.error = null;
  if (q.many) page.chosen = page.chosen.includes(i) ? page.chosen.filter((x) => x !== i) : [...page.chosen, i].sort((a, b) => a - b);
  else {
    page.chosen = [i];
    page.own = "";
    clearTimeout(v.turning);
    // The last one waits for the button, so a slip never sends.
    if (!last) v.turning = setTimeout(() => { if (v.phase === "idle" && !v.answered && read(v).q?.key === q.key) turn(v, at + 1); }, TURN_MS);
  }
  paint(v);
}

function write(v: View, text: string): void {
  const { page, q } = read(v);
  if (v.phase !== "idle" || !page) return;
  page.own = text;
  if (text.trim()) {
    clearTimeout(v.turning);
    if (!q!.many) page.chosen = [];
  }
  v.error = null;
  paint(v);
}

/** The card's own keys. Returns whether it used this one. */
function press(v: View, e: KeyboardEvent): boolean {
  const { root } = v.ctx, { key } = e, { q, page } = read(v);
  if (!q || !page) return false;
  if (key === "Escape") return skip(v, true), true;
  const target = e.target as HTMLElement, own = root.querySelector<HTMLInputElement>(".aui-ask__own")!;
  const rows = [...root.querySelectorAll<HTMLElement>(".aui-ask__input"), own], on = rows.indexOf(target), writing = target === own;
  const typed = () => { if (typedOut(v)) paint(v); };
  if (key === "ArrowDown" || key === "ArrowUp") {
    typed();
    const down = key === "ArrowDown", end = rows.length - 1;
    focusOn(rows[on < 0 ? (down ? 0 : end) : Math.min(end, Math.max(0, on + (down ? 1 : -1)))]);
    return true;
  }
  if (writing) return key === "Enter" && (e.repeat || next(v), true);
  // A radio group's own arrows would choose, and so go on.
  if (on >= 0 && (key === "ArrowLeft" || key === "ArrowRight")) return true;
  if (/^[1-9]$/.test(key)) {
    const i = Number(key) - 1;
    if (i > q.options.length) return false;
    typed();
    if (i === q.options.length) focusOn(own);
    else if (!e.repeat) choose(v, i);
    return true;
  }
  if (key !== "Enter" || target.tagName === "BUTTON") return false; // a button has its own Enter
  // A held key never sends.
  if (!e.repeat) {
    if (on >= 0 && !q.many && !answered(page)) choose(v, on);
    else next(v);
  }
  return true;
}

/** The questions, for an agent outside the page. */
function tool(v: View): Tool {
  const { ctx } = v, { questions } = read(v), title = questions[0]?.question ?? "";
  const field = (name: string) => { const [, i, own] = /^question_(\d)(_other)?$/.exec(name)!; return { q: questions[Number(i) - 1]!, own: !!own }; };
  return {
    component: "AskUserQuestion", title, does: `Answer ${quoted(title, "these questions")} for the user`, about: [],
    button: ctx.label("submit"),
    fields: questions.flatMap((q, i) => [
      {
        name: `question_${i + 1}`, type: q.many ? "many" as const : "select" as const, about: q.question,
        options: q.options.map((o) => ({ value: o.label, text: str(o.description) ? `${o.label}: ${o.description}` : o.label })),
      },
      { name: `question_${i + 1}_other`, type: "text" as const, about: `${q.question} Only if none of the options fits` },
    ]),
    take(name, value) {
      const { q, own } = field(name), page = pageOf(v, q);
      if (own) {
        page.own = value as string;
        if (page.own.trim() && !q.many) page.chosen = [];
      } else {
        const labels = typeof value === "string" ? [value] : value as string[];
        page.chosen = q.options.flatMap((o, i) => (labels.includes(o.label) ? [i] : []));
        if (!q.many) {
          page.chosen = page.chosen.slice(0, 1); // two options can have one label
          if (page.chosen.length) page.own = "";
        }
      }
      v.error = null;
      paint(v);
    },
    send: {
      wrong: () => (read(v).questions.some((q) => answered(pageOf(v, q))) ? [] : ["No question has an answer"]),
      press: () => finish(v),
    },
  };
}

function paint(v: View): void {
  offerTool(v, () => tool(v));
  const { ctx, phase } = v, { root, label, part, format } = ctx;
  const { questions, n, at, q, last, page } = read(v);
  const redraw = () => paint(v);

  if (drawOutcome(v, redraw)) return;
  const answer = saved(ctx.props);
  if (answer?.cancelled || (!answer && phase === "cancelled")) return drawAnswer(v, "cancelled", { text: label("skipped") });
  if (answer || phase === "done") {
    const answers = answer?.answers ?? v.result?.answers ?? [];
    return drawSettled(v, "done", () => [
      h("span", { class: "aui-card__chip aui-choice__ok", "aria-hidden": "true" }, Icon("check", 16)),
      h("div", { class: "aui-choice__text aui-ask__items" },
        answers.map((a, i) => {
          const said = [...(a.selected ?? []), ...(a.otherText ? [a.otherText] : [])];
          return h("div", { class: part("item"), dir: "auto" },
            h("div", { class: "aui-choice__lead" }, questions[i]?.question ?? a.header),
            said.length ? h("strong", {}, listed(ctx.locale, said)) : h("em", {}, label("skipped")));
        }),
        v.message && h("p", { class: "aui-card__sub" }, v.message)),
    ], "aui-choice");
  }
  if (ctx.view !== "ready" || !q || !page) {
    return renderState(ctx.view === "ready" ? { ...ctx, view: { kind: "empty" } } : ctx, { skeleton });
  }

  typeIn(v, q);
  const letters = v.typing && [...q.question].slice(0, v.typing.letters).join("");
  const off = phase !== "idle", id = `${v.id}-${at}`, own = !!page.own.trim(), name = (i: number) => format.number(i);

  const option = (o: Question["options"][number], i: number): Child => {
    const on = page.chosen.includes(i), line = str(o.description), row = `${id}-${i}`;
    return h("label", { class: part("option"), key: row, for: row, "data-on": on && "", "data-off": off && "" },
      // Over the whole row: a finger and a screen reader find it where it is drawn. A click, not a change: choosing the
      // same one again after Back goes on too.
      h("input", {
        ...control("input", "question", at, i), class: "aui-ask__input", type: q.many ? "checkbox" : "radio", name: id, id: row, value: o.label, checked: on, disabled: off,
        "aria-labelledby": `${row}-l`, "aria-describedby": line && `${row}-d`, onclick: () => choose(v, i),
      }),
      h("span", { class: "aui-ask__main" },
        h("span", { class: part("name"), id: `${row}-l` }, o.label),
        line && h("span", { class: part("description"), id: `${row}-d` }, line)),
      h("span", { class: part("number"), "aria-hidden": "true" }, name(i + 1)));
  };
  const ownRow = h("label", { class: `${part("option")} aui-ask__option--own`, key: `${id}-own`, for: `${id}-own`, "data-on": own && "", "data-off": off && "" },
    h("span", { class: "aui-ask__main" },
      h("span", { class: part("name") }, label("other")),
      h("input", {
        ...control("input", "question-other", at), class: `aui-input ${part("own")}`, type: "text", id: `${id}-own`, value: page.own, disabled: off, autocomplete: "off",
        placeholder: label("otherPlaceholder"), "aria-label": label("other"), oninput: (e: Event) => write(v, (e.currentTarget as HTMLInputElement).value),
      })),
    h("span", { class: part("number"), "aria-hidden": "true" }, name(q.options.length + 1)));

  const button = (kind: "commit" | "input", control_: string, cls: "skip" | "back" | "next", look: string, text: string, onclick: () => void, more: { disabled?: boolean; working?: string } = {}) => h("button", {
    ...control(kind, control_), key: cls, class: `aui-btn aui-btn--${look} ${part(cls)}`, type: "button", disabled: off || more.disabled, "aria-busy": more.working && "true", onclick,
  }, more.working ? [Spinner(), more.working] : text);

  patch(root, Card({
    className: `aui-rec ${part("card")}`,
    attrs: {
      role: "group", "aria-label": q.question, "aria-busy": off && "true", "data-phase": phase, tabindex: "-1",
      // The question's own language decides, not the page's.
      dir: ctx.props.dir ? null : "auto",
      onkeydown: (e: KeyboardEvent) => {
        // An input method's own Enter and Escape. Safari's last key of a composition only has the keyCode.
        if (v.phase !== "idle" || e.isComposing || e.keyCode === 229 || e.ctrlKey || e.metaKey || e.altKey || !press(v, e)) return;
        e.preventDefault();
        e.stopPropagation(); // the page's shortcuts don't run behind the card
      },
    },
    header: h("header", { class: "aui-ask__head" },
      n > 1 && h("ol", { class: part("steps") }, questions.map((x, i) => {
        const step = i === at ? "current" : answered(pageOf(v, x)) ? "done" : null;
        return h("li", { class: part("step"), "data-step": step, "aria-current": i === at && "step" }, step === "done" && Icon("check", 12), h("span", {}, x.header));
      })),
      h("button", { ...control("input", "card-cancel"), class: `aui-iconbtn aui-iconbtn--ghost ${part("close")}`, type: "button", "aria-label": label("close"), title: label("close"), disabled: off, onclick: () => skip(v, true) }, Icon("x", 16))),
    body: [
      h("div", { class: part("title"), key: `${id}-title` },
        n > 1 && h("span", { class: part("index"), "aria-hidden": "true" }, `${name(at + 1)}.`),
        h("div", { class: "aui-ask__words" },
          // The letters that come are no news for the agent.
          h("p", { class: part("question"), "data-aui-clock": "" },
            h("span", { class: "aui-ask__typed" }, letters ?? q.question),
            letters != null && h("span", { class: "aui-ask__rest" }, q.question.slice(letters.length))),
          q.many && h("p", { class: part("hint"), id: `${id}-hint` }, label("chooseAny")))),
      h("div", {
        class: `aui-rec__edge ${part("list")}`, id, key: `${id}-list`, role: q.many ? "group" : "radiogroup", "aria-label": q.question, "aria-describedby": q.many && `${id}-hint`, "data-waiting": v.typing && "",
      }, q.options.map(option), ownRow),
      errorBox(v),
    ],
    footer: h("footer", { class: ["aui-rec__foot", part("actions")] },
      n > 1 && h("span", { class: part("progress") }, label("progress", { number: name(at + 1), total: name(n) })),
      button(last ? "commit" : "input", "question-skip", "skip", "ghost", label("skip"), () => skip(v, false), { working: phase === "cancelling" ? label("cancelling") : undefined }),
      at > 0 && button("input", "question-back", "back", "ghost", label("back"), () => { if (v.phase === "idle") turn(v, at - 1); }),
      button(last ? "commit" : "input", last ? "question-submit" : "question-next", "next", "primary", label(last ? "submit" : "next"), () => next(v),
        { disabled: !answered(page), working: phase === "busy" ? label("busy") : undefined })),
  }));
  keepHeight(root, ctx.size !== "full");
  // A click checks an input by itself: what is drawn decides.
  root.querySelectorAll?.<HTMLInputElement>(".aui-ask__input").forEach((x, i) => { if (x.checked !== page.chosen.includes(i)) x.checked = page.chosen.includes(i); });
}

/** For the agent: where the user is and what is chosen. What they typed is never in it. */
function describe(ctx: Ctx): Partial<ScreenState> {
  const v = views.get(ctx.root);
  if (!v) return {};
  const { questions, n, at, q, page } = read(v);
  const said = (a: AskAnswer) => [...(a.selected ?? []), ...(a.otherText ? ["their own answer"] : [])];
  const result = saved(ctx.props)?.answers ?? (v.phase === "done" ? v.result?.answers : undefined);
  if (result) return { text: `${who(v)} answered: ${result.map((a) => `${a.header}: ${said(a).length ? listed("en", said(a)) : "skipped"}`).join("; ")}.` };
  if (ctx.view !== "ready" || v.phase !== "idle" || v.error || !q || !page) return {};
  const chosen = said(answerOf(v, q));
  return {
    text: `The user is answering ${quoted(q.question, "a question")}${n > 1 ? ` (${at + 1} of ${n})` : ""}.${chosen.length ? ` Chosen so far: ${listed("en", chosen)}.` : ""} Nothing is sent yet.`,
    shown: { question: at + 1, options: q.options.map((o) => o.label) },
    ...(page.chosen.length && { selected: page.chosen.map((i) => questions[at]!.options[i]!.label) }),
  };
}

export const AskUserQuestion = /* @__PURE__ */ defineComponent<AskUserQuestionData, AskUserQuestionResult, AskUserQuestionProps>({
  name: "AskUserQuestion",
  tag: "aui-ask-user-question",
  block: "ask",
  kind: "input",
  meta: {
    title: "Ask the user",
    whenToUse: "The agent can't go on without 1–4 short answers, and for each it can offer 2–4 likely ones: a period, a format, a scope. The user can also write their own answer or skip.",
    whenNotToUse: "One choice between things with a price, a picture or an id (Picker). Values to check or type in (FormApproval). A yes or no before a change (Confirm). Something the agent can look up or safely assume.",
    mobile: "same",
  },
  parts: askUserQuestionParts,
  labels: askUserQuestionLabels,
  events: {
    ready: READY_EVENT,
    retry: RETRY_EVENT,
    submit: { detail: "{ answers: { header: string; selected?: string[]; otherText?: string; skipped?: true }[] }", doc: "The user went through the questions and answered at least one. Act on it in the callback; return a Promise to keep the card busy until it settles (a rejection keeps the card open with its message). Fires once." },
    check: CHECK_EVENT,
    cancel: { detail: "undefined", doc: "The user skipped every question, or closed the card before any answer. A returned Promise keeps the card busy the same way. Fires once." },
    screenChange: SCREEN_EVENT,
    track: TRACK_EVENT,
  },
  tracks: {
    shown: { doc: "The card was first shown with its questions." },
    answered: { doc: "The user answered at least one question and sent it. msSinceShown is the time they took. Which answers is never sent.", perAttempt: true, ends: true },
    failed: { doc: "The answers didn't go through (onSubmit threw or was rejected); the card stays open. The reason is never sent.", perAttempt: true },
    unconfirmed: UNCONFIRMED_TRACK,
    partial: PARTIAL_TRACK,
    cancelled: { doc: "The user skipped every question. msSinceShown is the time they took to decide.", ends: true },
  },
  reports: [
    { from: "onSubmit", means: "submitted", result: "The user answered: pass on { answers }, one for each question, the answer the agent waits for. A skipped question has skipped: true." },
    { from: "onCancel", means: "cancelled", result: "The user skipped every question: tell the waiting agent, so it goes on without the answers or asks in another way." },
  ],
  props: ["answer", "webmcp"],
  webmcp: true,
  answered: (props) => !!saved(props),
  describe,
  render(ctx) {
    let v = views.get(ctx.root);
    if (!v) views.set(ctx.root, (v = { ...asking<Ctx, AskUserQuestionResult>(ctx, uid("aui-ask")), pages: new Map(), at: 0, typed: new Set() }));
    const view = v;
    view.ctx = ctx;
    checkAnswer(view, !!saved(ctx.props), "AskUserQuestion", "{ answers: [...] } or { cancelled: true }");
    paint(view);
    return (removed) => {
      if (!removed) return;
      typedOut(view);
      clearTimeout(view.turning);
      dropTool(ctx.root);
    };
  },
}, schema);
