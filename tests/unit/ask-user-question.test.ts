// AskUserQuestion: up to four questions, one per page: one choice or several, the user's own words, skipping, going back,
// the keyboard, the question that types in, and the answers on their way, failed, sent, cancelled and saved.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AskUserQuestion, type AskUserQuestionData, type AskUserQuestionProps } from "../../src/index.ts";
import { click, tick } from "./helpers.ts";

const still = { theme: { motion: "none" as const }, locale: "en-US" };
const q = <T extends Element = HTMLElement>(el: Element, sel: string) => el.querySelector<T>(sel)!;
const all = <T extends Element = HTMLElement>(el: Element, sel: string) => [...el.querySelectorAll<T>(sel)];
const button = (el: Element, name: "next" | "skip" | "back" | "close") => q<HTMLButtonElement>(el, `.aui-ask__${name}`);
const inputs = (el: Element) => all<HTMLInputElement>(el, ".aui-ask__input");
const own = (el: Element) => q<HTMLInputElement>(el, ".aui-ask__own");
const chosen = (el: Element) => inputs(el).map((i, n) => (i.checked ? n : -1)).filter((n) => n >= 0);
const question = (el: Element) => q(el, ".aui-ask__question").textContent;
const type = (el: Element, text: string) => {
  own(el).value = text;
  own(el).dispatchEvent(new Event("input", { bubbles: true }));
};
const key = (el: Element, name: string, init: KeyboardEventInit = {}) => {
  const e = new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, composed: true, ...init });
  el.dispatchEvent(e);
  return e;
};
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Past the moment the chosen row shows before the page turns. */
const turned = () => wait(220);

const period = { header: "Period", question: "Which period?", options: [{ label: "Last 7 days", description: "Up to today" }, { label: "This quarter" }] };
const split = { header: "Split", question: "Split it by?", multiSelect: true, options: [{ label: "Plan" }, { label: "Country" }, { label: "Owner" }] };
const format = { header: "Format", question: "Which format?", options: [{ label: "Chart" }, { label: "Table" }] };
const one: AskUserQuestionData = { questions: [period] };
const several: AskUserQuestionData = { questions: [split] };
const three: AskUserQuestionData = { questions: [period, split, format] };

const mounted: { destroy(): void }[] = [];
function show(data: AskUserQuestionData, props: Partial<AskUserQuestionProps> = {}) {
  const el = document.body.appendChild(document.createElement("div"));
  const onSubmit = vi.fn(), onCancel = vi.fn();
  const handle = AskUserQuestion.mount(el, { data, onSubmit, onCancel, ...still, ...props });
  mounted.push(handle);
  return { el, handle, onSubmit, onCancel, card: () => q(el, ".aui-ask__card") };
}
afterEach(() => { for (const h of mounted.splice(0)) h.destroy(); document.body.replaceChildren(); });

describe("one choice", () => {
  it("draws a radio per option, named by its label and described by its line, and its own words in a text field", () => {
    const { el } = show(one);
    const group = q(el, "[role=radiogroup]");
    expect(group.getAttribute("aria-label")).toBe("Which period?");
    expect(inputs(el).map((i) => i.type)).toEqual(["radio", "radio"]);
    const [first] = inputs(el);
    expect(q(el, `#${first!.getAttribute("aria-labelledby")}`).textContent).toBe("Last 7 days");
    expect(q(el, `#${first!.getAttribute("aria-describedby")}`).textContent).toBe("Up to today");
    expect(own(el).getAttribute("aria-label")).toBe("Other");
    expect(own(el).placeholder).toBe("Type your own answer here");
    expect(all(el, ".aui-ask__number").map((n) => n.textContent)).toEqual(["1", "2", "3"]);
  });

  it("one question has no steps, no count and no number", () => {
    const { el } = show(one);
    expect([q(el, ".aui-ask__steps"), q(el, ".aui-ask__progress"), q(el, ".aui-ask__index")]).toEqual([null, null, null]);
    expect(button(el, "next").textContent).toBe("Submit");
    expect(button(el, "back")).toBeNull();
  });

  it("the last question waits for Submit, and the answer goes out once", async () => {
    const { el, onSubmit, onCancel } = show(one);
    expect(button(el, "next").disabled).toBe(true);
    click(inputs(el)[1]);
    await turned();
    expect(onSubmit).not.toHaveBeenCalled();
    const submit = button(el, "next");
    click(submit);
    click(submit);
    expect(onSubmit.mock.calls).toEqual([[{ answers: [{ header: "Period", selected: ["This quarter"] }] }]]);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("choosing shows the choice and then goes on; Back keeps it, and choosing it again goes on again", async () => {
    const { el } = show(three);
    click(inputs(el)[0]);
    expect([question(el), chosen(el)]).toEqual(["Which period?", [0]]);
    await turned();
    expect(question(el)).toBe("Split it by?");
    click(button(el, "back"));
    expect([question(el), chosen(el)]).toEqual(["Which period?", [0]]);
    click(inputs(el)[0]);
    await turned();
    expect(question(el)).toBe("Split it by?");
  });

  it("typing takes the choice back, choosing empties the field, and spaces are no answer", () => {
    const { el } = show(one);
    click(inputs(el)[0]);
    type(el, "  ");
    expect(chosen(el)).toEqual([0]);
    type(el, "Since May");
    expect(chosen(el)).toEqual([]);
    expect(button(el, "next").disabled).toBe(false);
    click(inputs(el)[1]);
    expect([chosen(el), own(el).value]).toEqual([[1], ""]);
    type(el, "   ");
    click(inputs(el)[1]);
    expect(chosen(el)).toEqual([1]);
  });

  it("their own words go out trimmed, with nothing selected", () => {
    const { el, onSubmit } = show(one);
    type(el, "  Since May ");
    click(button(el, "next"));
    expect(onSubmit.mock.calls).toEqual([[{ answers: [{ header: "Period", selected: [], otherText: "Since May" }] }]]);
  });
});

describe("several choices", () => {
  it("says so, toggles, and sends them in the options' order with the user's own words", () => {
    const { el, onSubmit } = show(several);
    expect(q(el, ".aui-ask__hint").textContent).toBe("Choose all that apply");
    expect(inputs(el).every((i) => i.type === "checkbox")).toBe(true);
    click(inputs(el)[2]);
    click(inputs(el)[0]);
    click(inputs(el)[1]);
    click(inputs(el)[1]);
    type(el, "Team");
    expect(chosen(el)).toEqual([0, 2]);
    click(button(el, "next"));
    expect(onSubmit.mock.calls).toEqual([[{ answers: [{ header: "Split", selected: ["Plan", "Owner"], otherText: "Team" }] }]]);
  });

  it("taking the last one back turns the button off", () => {
    const { el } = show(several);
    click(inputs(el)[0]);
    expect(button(el, "next").disabled).toBe(false);
    click(inputs(el)[0]);
    expect(button(el, "next").disabled).toBe(true);
  });
});

describe("the pages", () => {
  it("the steps say where the user is and what is done", async () => {
    const { el } = show(three);
    const steps = () => all(el, ".aui-ask__step").map((s) => [s.textContent, s.getAttribute("data-step")]);
    expect(steps()).toEqual([["Period", "current"], ["Split", null], ["Format", null]]);
    expect([q(el, ".aui-ask__progress").textContent, q(el, ".aui-ask__index").textContent]).toEqual(["1 of 3", "1."]);
    click(inputs(el)[0]);
    await turned();
    expect(steps()).toEqual([["Period", "done"], ["Split", "current"], ["Format", null]]);
    expect(button(el, "next").textContent).toBe("Next");
  });

  it("a question without a header is called by its number", () => {
    const { el, onSubmit } = show({ questions: [period, { question: "And?", options: [{ label: "Yes" }] }] });
    expect(all(el, ".aui-ask__step").map((s) => s.textContent)).toEqual(["Period", "Question 2"]);
    click(button(el, "skip"));
    click(inputs(el)[0]);
    click(button(el, "next"));
    expect(onSubmit.mock.calls[0]![0].answers.map((a: { header: string }) => a.header)).toEqual(["Period", "Question 2"]);
  });

  it("new data keeps the answers of the questions that stayed, and no others", () => {
    const { el, handle } = show(one);
    click(inputs(el)[0]);
    handle.update({ data: structuredClone(one) });
    expect(chosen(el)).toEqual([0]);
    handle.update({ data: { questions: [{ ...format }] } });
    expect(chosen(el)).toEqual([]);
  });
});

describe("skipping", () => {
  it("Skip takes this answer out and goes on; the others stay", async () => {
    const { el, onSubmit } = show(three);
    click(inputs(el)[0]);
    await turned();
    click(inputs(el)[0]);
    click(button(el, "skip"));
    click(inputs(el)[1]);
    click(button(el, "next"));
    expect(onSubmit.mock.calls).toEqual([[{ answers: [
      { header: "Period", selected: ["Last 7 days"] }, { header: "Split", skipped: true }, { header: "Format", selected: ["Table"] },
    ] }]]);
  });

  it("everything skipped is a cancel", () => {
    const { el, onSubmit, onCancel } = show(three);
    for (let i = 0; i < 3; i++) click(button(el, "skip"));
    expect([onSubmit.mock.calls.length, onCancel.mock.calls.length]).toEqual([0, 1]);
    expect(q(el, "[role=status]").textContent).toBe("Skipped");
  });

  it("the cross skips this question and the rest, and keeps what came before", async () => {
    const { el, onSubmit } = show(three);
    click(inputs(el)[0]);
    await turned();
    click(inputs(el)[1]);
    expect(button(el, "close").getAttribute("aria-label")).toBe("Close");
    click(button(el, "close"));
    expect(onSubmit.mock.calls).toEqual([[{ answers: [
      { header: "Period", selected: ["Last 7 days"] }, { header: "Split", skipped: true }, { header: "Format", skipped: true },
    ] }]]);
  });

  it("the cross on a choice that was never submitted sends nothing", () => {
    const { el, onSubmit, onCancel } = show(one);
    click(inputs(el)[0]);
    click(button(el, "close"));
    expect([onSubmit.mock.calls.length, onCancel.mock.calls.length]).toEqual([0, 1]);
  });
});

describe("the keyboard", () => {
  it("a number chooses its row, Enter sends", () => {
    const { el, card, onSubmit } = show(one);
    key(card(), "2");
    expect(chosen(el)).toEqual([1]);
    key(card(), "Enter");
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("the last number goes to the text field, where numbers are typed; a number past it does nothing", () => {
    const { el, card } = show(one);
    expect(key(card(), "4").defaultPrevented).toBe(false);
    key(card(), "3");
    expect(document.activeElement).toBe(own(el));
    expect(key(own(el), "1").defaultPrevented).toBe(false);
    expect(chosen(el)).toEqual([]);
  });

  it("arrows move without choosing, down into the text field and up again", async () => {
    const { el, card } = show(three);
    key(card(), "ArrowDown");
    expect(document.activeElement).toBe(inputs(el)[0]);
    key(inputs(el)[0]!, "ArrowDown");
    expect(document.activeElement).toBe(inputs(el)[1]);
    key(inputs(el)[1]!, "ArrowDown");
    expect(document.activeElement).toBe(own(el));
    key(own(el), "ArrowUp");
    expect(document.activeElement).toBe(inputs(el)[1]);
    // A radio group's own arrows would choose.
    expect(key(inputs(el)[1]!, "ArrowRight").defaultPrevented).toBe(true);
    await turned();
    expect([question(el), chosen(el)]).toEqual(["Which period?", []]);
  });

  it("Enter on a row with nothing chosen chooses it; a held Enter never sends", () => {
    const { el, onSubmit } = show(one);
    inputs(el)[1]!.focus();
    key(inputs(el)[1]!, "Enter");
    expect(chosen(el)).toEqual([1]);
    key(inputs(el)[1]!, "Enter", { repeat: true });
    expect(onSubmit).not.toHaveBeenCalled();
    key(inputs(el)[1]!, "Enter");
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("Enter in the text field sends, and does nothing while it is empty", () => {
    const { el, onSubmit } = show(one);
    key(own(el), "Enter");
    expect(onSubmit).not.toHaveBeenCalled();
    type(el, "Since May");
    key(own(el), "Enter");
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("Escape closes, from the text field too", () => {
    const { el, onCancel } = show(one);
    key(own(el), "Escape");
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("a button keeps its own Enter, and a composition, a shortcut and other keys are left alone", () => {
    const { el, card, onSubmit, onCancel } = show(one);
    click(inputs(el)[0]);
    expect(key(button(el, "skip"), "Enter").defaultPrevented).toBe(false);
    expect(key(own(el), "Enter", { isComposing: true }).defaultPrevented).toBe(false);
    expect(key(own(el), "Escape", { keyCode: 229 } as KeyboardEventInit).defaultPrevented).toBe(false);
    for (const mod of ["ctrlKey", "metaKey", "altKey"]) expect(key(card(), "1", { [mod]: true }).defaultPrevented).toBe(false);
    expect(key(card(), "x").defaultPrevented).toBe(false);
    expect([onSubmit.mock.calls.length, onCancel.mock.calls.length]).toEqual([0, 0]);
  });

  it("a key the card uses doesn't reach the page", () => {
    const { card } = show(one), page = vi.fn();
    document.addEventListener("keydown", page);
    const used = key(card(), "1");
    key(card(), "x");
    document.removeEventListener("keydown", page);
    expect(used.defaultPrevented).toBe(true);
    expect(page.mock.calls.map(([e]) => e.key)).toEqual(["x"]);
  });

  it("the focus goes along to the next question, and is never taken from the page", async () => {
    const { el, card } = show(three);
    expect(document.activeElement).toBe(document.body);
    inputs(el)[0]!.focus();
    click(inputs(el)[0]);
    await turned();
    expect(document.activeElement).toBe(card());
    const field = document.body.appendChild(document.createElement("input"));
    field.focus();
    click(button(el, "skip"));
    expect(document.activeElement).toBe(field);
  });
});

describe("the question types in", () => {
  const moving = { theme: { motion: "auto" as const } };
  const typed = (el: Element) => q(el, ".aui-ask__typed").textContent;

  it("letter by letter, with the whole question there for a screen reader and the height; then the options", async () => {
    const { el } = show(one, moving);
    expect(typed(el)!.length).toBeLessThan(5);
    expect(question(el)).toBe("Which period?");
    expect(q(el, ".aui-ask__list").hasAttribute("data-waiting")).toBe(true);
    await vi.waitFor(() => expect(typed(el)).toBe("Which period?"), 2000);
    expect(q(el, ".aui-ask__list").hasAttribute("data-waiting")).toBe(false);
  });

  it("a key ends it at once, and a question that was read doesn't type again", () => {
    const { el, card } = show(three, moving);
    key(card(), "1");
    expect([typed(el), q(el, ".aui-ask__list").hasAttribute("data-waiting"), chosen(el)]).toEqual(["Which period?", false, [0]]);
    click(button(el, "skip"));
    expect(typed(el)!.length).toBeLessThan(5);
    click(button(el, "back"));
    expect(typed(el)).toBe("Which period?");
  });

  it("stops when motion goes off around it, as a theme provider does after its cards are there", async () => {
    const { el } = show(one, { theme: undefined });
    el.setAttribute("data-aui-motion", "none");
    await wait(60);
    expect(typed(el)).toBe("Which period?");
  });

  it("not at all with motion off, and nothing runs after the card is gone", async () => {
    const { el } = show(one);
    expect(typed(el)).toBe("Which period?");
    const errors = vi.spyOn(console, "error");
    const gone = show(one, moving);
    gone.handle.destroy();
    await wait(60);
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });
});

describe("the answer", () => {
  it("is busy until it settles, then every question with what was chosen", async () => {
    let done!: () => void;
    const { el, card } = show(three, { onSubmit: () => new Promise<void>((r) => { done = r; }) });
    click(inputs(el)[0]);
    await turned();
    click(button(el, "skip"));
    type(el, "A map");
    click(button(el, "next"));
    expect(card().getAttribute("aria-busy")).toBe("true");
    expect(button(el, "next").textContent).toBe("Sending…");
    expect([...inputs(el), own(el), button(el, "skip"), button(el, "close")].every((x) => x.disabled)).toBe(true);
    done();
    await tick();
    expect(all(el, ".aui-ask__item").map((i) => [...i.children].map((c) => c.textContent))).toEqual([
      ["Which period?", "Last 7 days"], ["Split it by?", "Skipped"], ["Which format?", "A map"],
    ]);
    expect(all(el, "input, button")).toEqual([]);
    expect(el.textContent).not.toContain("This quarter");
  });

  it("a failure keeps the card open with the choice and says why", async () => {
    const onSubmit = vi.fn().mockRejectedValueOnce(new Error("Offline")).mockResolvedValueOnce(undefined);
    const { el } = show(one, { onSubmit });
    click(inputs(el)[0]);
    click(button(el, "next"));
    await tick();
    expect(q(el, "[role=alert]").textContent).toBe("Offline");
    expect(chosen(el)).toEqual([0]);
    click(button(el, "next"));
    await tick();
    expect(q(el, ".aui-ask__item").textContent).toContain("Last 7 days");
  });

  it("a saved answer shows without a control, and a saved cancel says Skipped", () => {
    const { el, onSubmit } = show(three, { answer: { answers: [{ header: "Period", selected: ["This quarter"] }, { header: "Split", selected: ["Plan", "Owner"], otherText: "Team" }, { header: "Format", skipped: true }] } });
    expect(all(el, ".aui-ask__item").map((i) => i.lastElementChild!.textContent)).toEqual(["This quarter", "Plan, Owner, and Team", "Skipped"]);
    expect(all(el, "input, button")).toEqual([]);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(q(show(one, { answer: { cancelled: true } }).el, "[role=status]").textContent).toBe("Skipped");
  });

  it("the flow events and what the agent reads never hold the user's own words", async () => {
    const tracked: string[] = [];
    const { el, handle } = show({ questions: [period, format] }, { onTrack: (t) => void tracked.push(JSON.stringify(t)) });
    await tick();
    expect(handle.screen().text).toContain('The user is answering "Which period?" (1 of 2)');
    click(inputs(el)[0]);
    expect(handle.screen().text).toContain("Last 7 days");
    await turned();
    type(el, "my secret");
    expect(handle.screen().text).not.toContain("my secret");
    click(button(el, "next"));
    await tick();
    expect(handle.screen().text).toBe('The user answered: Period: Last 7 days; Format: their own answer.');
    expect(tracked.map((t) => JSON.parse(t).event)).toEqual(["shown", "answered"]);
    expect(tracked.join()).not.toMatch(/my secret|Last 7 days/);
  });
});

describe("names and data", () => {
  it("every control has a name with its page, and only the last page's Skip and Submit send", async () => {
    const { el } = show({ questions: [period, format] });
    const names = () => all(el, "[data-fs-control]").map((c) => `${c.getAttribute("data-fs-control")} ${c.getAttribute("data-fs-kind")}`);
    expect(names()).toEqual(["card-cancel input", "question:0:0 input", "question:0:1 input", "question-other:0 input", "question-skip input", "question-next input"]);
    click(inputs(el)[0]);
    await turned();
    expect(names()).toEqual(["card-cancel input", "question:1:0 input", "question:1:1 input", "question-other:1 input", "question-skip commit", "question-back input", "question-submit commit"]);
  });

  it("four questions with four options at most; what can't be asked is left out", () => {
    const many = { question: "Q", options: Array.from({ length: 7 }, (_, i) => ({ label: `O${i}` })) };
    const { el } = show({ questions: [null, { question: "No options" }, { options: [{ label: "No question" }] }, ...Array(6).fill(many)] } as unknown as AskUserQuestionData);
    expect(all(el, ".aui-ask__step")).toHaveLength(4);
    expect(inputs(el)).toHaveLength(4);
  });

  it("the question's own language sets the direction, unless the app does", () => {
    const hebrew = { questions: [{ question: "איזו תקופה?", options: [{ label: "שבוע" }] }] };
    expect(show(hebrew).card().getAttribute("dir")).toBe("auto");
    expect(show(hebrew, { dir: "ltr" }).card().hasAttribute("dir")).toBe(false);
  });
});

it("is built from the shared core and primitives only, so it can be a file of its own", () => {
  const dir = join(import.meta.dirname, "../../src/components/ask-user-question");
  const from = readdirSync(dir).filter((f) => f.endsWith(".ts")).flatMap((f) => [...readFileSync(join(dir, f), "utf8").matchAll(/from "([^"]+)"/g)].map((m) => m[1]!));
  expect(from.length).toBeGreaterThan(5);
  expect(from.filter((f) => !/^\.\/[\w.-]+$|^\.\.\/\.\.\/(core|primitives)\//.test(f))).toEqual([]);
});
