// The cards of ArticleCanvas, CodeCanvas and CustomCanvas: one small line with Open, for a chat that has no box of its own
// (without onOpen: canvas-narrow.test.ts). And what each canvas tells the agent: the user's own words only under `edited`.
import { describe, expect, it, vi } from "vitest";
import { ArticleCanvas, CodeCanvas, CustomCanvas, type ArticleCanvasData, type CodeCanvasData, type CustomCanvasData, type ScreenState } from "../../src/index.ts";
import { fixtures as article } from "../../src/components/article-canvas/fixtures.ts";
import { fixtures as code } from "../../src/components/code-canvas/fixtures.ts";
import { fixtures as custom } from "../../src/components/custom-canvas/fixtures.ts";
import { click } from "./helpers.ts";

const still = { theme: { motion: "none" as const }, locale: "en-US" };
const host = () => document.body.appendChild(document.createElement("div"));
const text = (el: Element, sel: string) => el.querySelector(sel)?.textContent;
const type = (el: Element, value: string) => {
  (el as HTMLInputElement).value = value;
  el.dispatchEvent(new Event("input", { bubbles: true }));
};

interface Handle { update(p: object): void; screen(): ScreenState }
const CARDS = [
  { name: "ArticleCanvas", tag: "aui-article-canvas-card", Card: ArticleCanvas.Card, data: article.default, line: /^.+ · \d+ min read · Draft$/ },
  { name: "CodeCanvas", tag: "aui-code-canvas-card", Card: CodeCanvas.Card, data: code.default, line: /^SQL · \d+ lines$/ },
  { name: "CustomCanvas", tag: "aui-custom-canvas-card", Card: CustomCanvas.Card, data: custom.default, line: /^\d of \d steps done$/ },
];

describe.each(CARDS)("$name.Card beside the open canvas", ({ tag, Card, data, line }) => {
  const small = (props: object = {}) => {
    const el = host(), onOpen = vi.fn(), heard = vi.fn();
    el.addEventListener("aui-open", heard);
    const handle = (Card as { mount(el: Element, props: object): Handle }).mount(el, { data, onOpen, ...still, ...props });
    return { el, handle, onOpen, heard, button: () => el.querySelector<HTMLButtonElement>(".aui-canvas-card button")! };
  };

  it("with onOpen it is one small card: the title, a line of state and Open; pressing it asks the app", () => {
    const { el, onOpen, heard, button } = small();
    expect(text(el, "h3")).toBe(data.title);
    expect(text(el, ".aui-canvas-card__line")).toMatch(line);
    click(button());
    expect([onOpen.mock.calls.length, heard.mock.calls.length, button().textContent]).toEqual([1, 1, "Open"]);
  });

  it("open: says so, and the button is Opened and asks nothing; closed again, the same button says Open", () => {
    const { el, handle, onOpen, button } = small({ open: true });
    expect([text(el, ".aui-canvas-card__line"), button().textContent]).toEqual(["Open beside the chat", "Opened"]);
    click(button());
    expect(onOpen).not.toHaveBeenCalled();
    const before = button();
    handle.update({ open: false });
    expect(button().textContent).toBe("Open");
    expect(button()).toBe(before);
  });

  it("loading has bones; an error says so; its words are labels", () => {
    expect(small({ state: "loading" }).el.querySelector(".aui-canvas-card .aui-bone")).not.toBeNull();
    expect(small({ state: { kind: "error", text: "No answer" } }).el.querySelector(".aui-error")).not.toBeNull();
    expect(small({ labels: { open: "Öffnen" } }).button().textContent).toBe("Öffnen");
  });

  it("in HTML, the open attribute alone is enough", async () => {
    await import("../../src/elements/index.ts");
    const el = host(), card = document.createElement(tag) as HTMLElement & { data: unknown };
    card.data = data;
    card.setAttribute("open", "");
    el.append(card);
    expect(card.querySelector("button")!.textContent).toBe("Opened");
    card.setAttribute("open", "false");
    expect(card.querySelector("button")!.textContent).toBe("Open");
  });

  it("tells the agent whether it is open", () => {
    const { handle } = small();
    expect(handle.screen()).toMatchObject({ phase: "ready", shown: { open: false } });
    expect(handle.screen().text).toContain(`"${data.title}"`);
    expect(handle.screen().text).toMatch(/in the chat; the user hasn't opened it\.$/);
    handle.update({ open: true });
    expect(handle.screen()).toMatchObject({ shown: { open: true } });
    expect(handle.screen().text).toMatch(/ is open beside the chat\.$/);
  });
});

it("CodeCanvas.Card: code with a problem says that instead", () => {
  const el = host();
  CodeCanvas.Card.mount(el, { data: { title: "A filter", language: "sql", code: "SELECT *\nFROM (invoices" }, open: false, ...still });
  expect(text(el, ".aui-canvas-card__line")).toMatch(/^Line \d: /);
});

describe("what the agent is told", () => {
  it("the article: how long it is, and what the user wrote only under edited", () => {
    const el = host(), data: ArticleCanvasData = { title: "Reset a password", blocks: [{ id: "a", type: "p", text: "Open the settings." }, { id: "b", type: "p", text: "Press Reset." }] };
    const handle = ArticleCanvas.mount(el, { defaultData: data, ...still, size: "full" });
    expect(handle.screen()).toMatchObject({ phase: "ready", text: "The article \"Reset a password\" is on the screen: 8 words, a draft.", shown: { blocks: ["a", "b"] } });
    type(el.querySelector('[data-field="title"]')!, "My secret title");
    const now = handle.screen();
    expect(now.text).toBe("The article \"Reset a password\" is on the screen: 8 words, a draft. The user changed one part of it.");
    expect(now.edited).toEqual({ title: { from: "Reset a password", to: "My secret title" } });
    // The agent's answer to it is what counts from then on.
    handle.update({ data: { ...data, title: "Reset it" } });
    expect(handle.screen().text).toContain("\"Reset it\" is on the screen");
  });

  it("the code: valid or not, the last run, and the user's code only under edited", async () => {
    const el = host(), data: CodeCanvasData = { title: "Late invoices", language: "sql", code: "SELECT 1" };
    const handle = CodeCanvas.mount(el, { defaultData: data, ...still, size: "full", onRun: () => ({ columns: ["n"], rows: [[1]] }) });
    expect(handle.screen().text).toBe("\"Late invoices\" is on the screen: SQL, 1 line, valid.");
    type(el.querySelector("textarea")!, "SELECT 2");
    expect(handle.screen()).toMatchObject({ text: expect.stringMatching(/ The user changed the code\.$/), edited: { code: { from: "SELECT 1", to: "SELECT 2" } } });
    click(el.querySelector(".aui-code__run")!);
    await vi.waitFor(() => expect(handle.screen().text).toMatch(/ The last run worked and gave 1 row\.$/));
    expect(handle.screen().text).not.toContain("SELECT");
  });

  it("the custom canvas: the steps that are done, and the rows the user ticked or wrote in under edited", () => {
    const el = host(), data: CustomCanvasData = {
      title: "Move to Frankfurt", blocks: [
        { id: "facts", type: "keyValue", editable: true, items: [{ id: "owner", label: "Owner", value: "Ana" }] },
        { id: "steps", type: "checklist", items: [{ id: "copy", label: "Copy the data", done: true }, { id: "switch", label: "Switch over" }] },
      ],
    };
    const handle = CustomCanvas.mount(el, { defaultData: data, ...still, size: "full" });
    expect(handle.screen()).toMatchObject({ text: "\"Move to Frankfurt\" is on the screen. 1 of 2 steps are done.", shown: { blocks: ["facts", "steps"] } });
    expect(handle.screen().edited).toBeUndefined();
    click(el.querySelector('[data-item="switch"]')!);
    type(el.querySelector('[data-item="owner"]')!, "Someone private");
    const now = handle.screen();
    expect(now.text).toBe("\"Move to Frankfurt\" is on the screen. 2 of 2 steps are done. The user changed 2 things in it.");
    expect(now.edited).toEqual({ "facts.owner": { from: "Ana", to: "Someone private" }, "steps.switch": { from: false, to: true } });
  });
});
