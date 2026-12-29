// ArticleCanvas and ArticleCanvas.Card: the inline markdown both ways, the blocks and what the user writes in them, when it is
// shared, the app's data coming in meanwhile, publishing, labels, states, bad data and flow events. The keys, the toolbar and
// the caret as a browser has them are in tests/e2e/article-canvas.spec.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ArticleCanvas, validate, type ArticleCanvasData, type ArticleCanvasProps, type TrackDetail } from "../../src/index.ts";
import { fixtures } from "../../src/components/article-canvas/fixtures.ts";
import { escapeMd, inline, plain, safeHref, tidy, toMd } from "../../src/components/article-canvas/markdown.ts";
import { caretIn, select, textOf } from "../../src/components/article-canvas/selection.ts";
import { captureWarnings, click } from "./helpers.ts";

const data = (): ArticleCanvasData => structuredClone(fixtures.default);
const q = <T extends Element = HTMLElement>(el: Element, sel: string) => el.querySelector<T>(sel)!;
const block = (el: Element, id: string) => q(el, `[data-edit="${id}"]`);
const field = (el: Element, key: "title" | "subtitle") => q<HTMLTextAreaElement>(el, `[data-field="${key}"]`);
const ids = (el: Element) => [...el.querySelectorAll("[data-edit]")].map((b) => b.getAttribute("data-edit"));
const marked = (el: Element) => [...el.querySelectorAll("[data-agent]")].map((b) => b.querySelector("[data-edit]")?.getAttribute("data-edit") ?? b.querySelector("[data-field]")!.getAttribute("data-field"));
const share = (el: Element) => q(el, ".aui-article__share").getAttribute("data-state");
const spoken = (el: Element) => q(el, ".aui-article__live").textContent;
const publishButton = (el: Element) => q<HTMLButtonElement>(el, ".aui-article__publish");
const input = (el: Element) => el.dispatchEvent(new Event("input", { bubbles: true }));
const type = (f: HTMLTextAreaElement, value: string) => { f.value = value; input(f); };
/** The user writes in a block: the browser changes its nodes, then tells. */
const write = (edit: HTMLElement, ...nodes: (string | Node)[]) => { edit.focus(); edit.replaceChildren(...nodes); input(edit); };
const press = (el: Element, key: string, more: KeyboardEventInit = {}) => {
  const e = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...more });
  el.dispatchEvent(e);
  return e.defaultPrevented;
};
/** The default data with one change. */
const edit = (change: (d: any) => void, from = data()): ArticleCanvasData => { const d = structuredClone(from); change(d); return d; };
const settle = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };
const el = (html: (Node | string)[]) => { const d = document.createElement("div"); d.append(...html); return d; };
const tag = (name: string, ...kids: (string | Node)[]) => { const n = document.createElement(name); n.append(...kids); return n; };

function mount(props: Partial<ArticleCanvasProps> = {}) {
  const el = document.body.appendChild(document.createElement("div"));
  const onDataChange = vi.fn<NonNullable<ArticleCanvasProps["onDataChange"]>>();
  const handle = ArticleCanvas.mount(el, { size: "full", locale: "en-US", theme: { motion: "none" }, onDataChange, ...(props.defaultData ? {} : { data: data() }), ...props });
  return { el, handle, onDataChange };
}
/** An article with these blocks, kept by the component. */
const article = (...blocks: object[]) => mount({ defaultData: { title: "T", blocks } as unknown as ArticleCanvasData });
const last = (f: ReturnType<typeof mount>["onDataChange"]) => f.mock.calls[f.mock.calls.length - 1]![0];

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); document.body.replaceChildren(); });

describe("the inline markdown", () => {
  const draw = (md: string) => { const d = document.createElement("div"); for (const n of inline(md).flat(9)) d.append(n as Node | string); return d; };

  it("bold, italic, code, links and line breaks, one in another", () => {
    const d = draw("A **bold *both*** and *it* `x*y` [a **link**](https://a.test/x)\nnext");
    expect([...d.querySelectorAll("*")].map((n) => `${n.tagName} ${n.textContent}`)).toEqual([
      "STRONG bold both", "EM both", "EM it", "CODE x*y", "A a link", "STRONG link", "BR ",
    ]);
    const a = q<HTMLAnchorElement>(d, "a");
    expect([a.getAttribute("href"), a.rel, a.target]).toEqual(["https://a.test/x", "noopener noreferrer", "_blank"]);
  });

  it("there and back it is the same text", () => {
    for (const md of ["plain", "**b** and *i*", "`code`", "[a](/b)", "two\nlines", "***both***", "**a *b***", "*a **b***", "***a** b*", "***a* b**", "**a***b*", "*a***b**", "5 \\* 3 \\[x\\] \\`y\\` a\\\\b", "**b [l](https://x.test)**", ""]) expect(toMd(draw(md)), md).toBe(md);
    expect(draw(escapeMd("**not bold** [x](y) `z` \\")).innerHTML).toBe("**not bold** [x](y) `z` \\");
  });

  it("what has no closing mark is text, also when there is a lot of it", () => {
    for (const md of ["**open", "*", "a * b", "`x", "[a](b", "[a] (b)", "****", "\\"]) expect(draw(md).textContent, md).toBe(md);
    for (const c of ["*", "**a", "`", "[", "[a](", "\\"]) {
      const start = performance.now();
      inline(c.repeat(20_000));
      expect(performance.now() - start, c).toBeLessThan(1500);
    }
  });

  it("only web, mail and the app's own paths are links; any other address goes and its words stay", () => {
    for (const ok of ["https://a.test", "HTTP://a.test", "mailto:a@b.test", "/reports?x=1#y", " /a "]) expect(safeHref(ok), ok).toBe(ok.trim());
    for (const bad of ["javascript:alert(1)", "java\nscript:x", "data:text/html,x", "//evil.test", "/\\evil.test", "vbscript:x", "ftp://x", "reports", "", null, undefined]) expect(safeHref(bad), String(bad)).toBeNull();
    const d = draw("[go](javascript:alert) [there](//evil.test)");
    expect(d.querySelector("a")).toBeNull();
    expect(d.textContent).toBe("go there");
    expect(toMd(el([Object.assign(tag("a", "go"), { href: "javascript:alert(1)" })]))).toBe("go");
  });

  it("markup in the text is text", () => {
    const d = draw("<img src=x onerror=alert(1)> **<b>x</b>**");
    expect([...d.querySelectorAll("*")].map((n) => n.tagName)).toEqual(["STRONG"]);
    expect(d.textContent).toBe("<img src=x onerror=alert(1)> <b>x</b>");
  });

  it("reads what browsers write: b and i, styles, a line in a div, spaces outside the marks, no other markup", () => {
    const styled = Object.assign(document.createElement("span"), { textContent: "s" });
    styled.style.fontWeight = "700";
    expect(toMd(el([tag("b", " x "), "y", tag("i", "z"), styled]))).toBe(" **x** y*z***s**");
    expect(toMd(el(["one", tag("div", "two"), tag("div", "three")]))).toBe("one\ntwo\nthree");
    expect(toMd(el([tag("u", "under"), tag("h1", "big"), tag("b", " "), "a b"]))).toBe("underbig a b");
    expect(toMd(el([Object.assign(tag("a", "x"), { href: "https://a.test/(1)" })]))).toBe("[x](https://a.test/(1%29)");
    expect(toMd(el([tag("b", "a"), tag("b", "b"), tag("i", "c"), tag("i", tag("b", "d")), tag("b", tag("i", "e"))]))).toBe("**ab***c****de***");
    expect([...draw("**ab***c****de****f*").children].map((n) => `${n.tagName} ${n.textContent}`)).toEqual(["STRONG ab", "EM c", "EM de", "EM f"]);
    expect(tidy("a\nb\n\n")).toBe("a\nb");
    expect(plain("**a** [b](/c) `d` \\*e")).toBe("a b d *e");
  });
});

describe("the caret as a place in the text", () => {
  it("counts a line break and the step to the next item, and finds the same place again", () => {
    const list = document.body.appendChild(tag("div", tag("ul", tag("li", "ab"), tag("li", document.createElement("br")), tag("li", "c", tag("strong", "d"), "e"))));
    list.tabIndex = 0;
    expect(textOf(list)).toBe("ab\n\ncde");
    for (let at = 0; at <= 7; at++) { select(list, at); expect(caretIn(list), String(at)).toEqual([at, at]); }
    select(list, 1, 6);
    expect(caretIn(list)).toEqual([1, 6]);
    const lines = document.body.appendChild(tag("div", "one", document.createElement("br"), "two"));
    lines.tabIndex = 0;
    expect(textOf(lines)).toBe("one\ntwo");
    for (let at = 0; at <= 7; at++) { select(lines, at); expect(caretIn(lines), String(at)).toEqual([at, at]); }
    expect(caretIn(list)).toBeNull();
  });
});

describe("ArticleCanvas draws the article", () => {
  it("the badge, the breadcrumb, the status, the title, the summary, the byline, every kind of block and the outline", () => {
    const { el } = mount({ onPublish: () => {} });
    expect(q(el, ".aui-article__eyebrow").textContent).toBe("Help article");
    expect([...el.querySelectorAll(".aui-article__breadcrumb > span")].map((x) => x.textContent)).toEqual(["Help center", "Reports"]);
    expect(q(el, ".aui-article__status").textContent).toBe("Draft");
    expect([field(el, "title").value, field(el, "subtitle").value]).toEqual([data().title, data().subtitle]);
    expect(q(el, ".aui-article__byline").textContent).toBe("DODana Ortiz·1 min readReportsEmail");
    expect(ids(el)).toEqual(data().blocks.map((b) => b.id));
    expect([...block(el, "steps").querySelectorAll("ol > li")].map((x) => x.textContent)).toEqual(["Open the report and choose Schedule.", "Pick who gets it: people, teams or any email address.", "Choose how often and at what time, then select Save."]);
    expect(q(block(el, "steps"), "strong").textContent).toBe("Schedule");
    expect(q(block(el, "change"), "a").getAttribute("href")).toBe("/settings/reports");
    expect(block(el, "tz").getAttribute("aria-label")).toBe("Callout, block 4 of 10");
    expect([...el.querySelectorAll("[data-edit]")].every((b) => b.getAttribute("role") === "textbox" && b.getAttribute("contenteditable") === "true")).toBe(true);
    expect([...el.querySelectorAll(".aui-article__outline button")].map((x) => `${x.getAttribute("data-level")} ${x.textContent}`)).toEqual([
      "h2 Set up a schedule", "h2 Change or pause a schedule", "h3 Who can create schedules", "h2 If a report doesn't arrive",
    ]);
    expect(q(el, ".aui-article__words").textContent).toMatch(/^1\d\d words$/);
    expect([share(el), publishButton(el).textContent, q(el, ".aui-article__hint").textContent]).toEqual([
      "shared", "Publish", "Type ## for a heading, - for a list, > for a quote. I see your changes with your next message.",
    ]);
    expect([...el.querySelectorAll("kbd")].map((x) => x.textContent)).toEqual(["##", "-", ">"]);
    expect(marked(el)).toEqual([]);
  });

  it("an empty article is its editor with placeholders; without onPublish there is no Publish; without a title it is off", () => {
    const { el, handle } = mount({ data: { title: "", blocks: [] } });
    expect(ids(el)).toEqual(["b1"]);
    expect(block(el, "b1").childNodes).toHaveLength(0);
    expect(block(el, "b1").getAttribute("data-placeholder")).toBe("Write, or type / for a heading, a list, an image or a table");
    expect(q(el, ".aui-article__body").hasAttribute("data-blank")).toBe(true);
    expect([field(el, "title").placeholder, field(el, "subtitle").placeholder]).toEqual(["Untitled", "Add a one-line summary"]);
    expect(el.querySelector(".aui-article__publish, .aui-article__outline, .aui-article__tags, .aui-article__breadcrumb, .aui-avatar")).toBeNull();
    expect([q(el, ".aui-article__eyebrow").textContent, q(el, ".aui-article__words").textContent]).toEqual(["Draft", "0 words"]);
    handle.update({ onPublish: () => {} });
    expect(publishButton(el).disabled).toBe(true);
    type(field(el, "title"), "x");
    expect(publishButton(el).disabled).toBe(false);
    expect(q(el, ".aui-article__words").textContent).toBe("1 word");
  });

  it("an agent's gaps: no id, one used twice, an unknown type, text where items belong, items where text does, numbers", () => {
    const { el } = mount({ data: { title: 12, blocks: [
      { type: "p", text: "a" }, { id: "x", type: "h9", text: "b" }, { id: "x", type: "ul", text: "c\nd" }, { id: "y", type: "quote", items: ["e", "f"] }, null, "z", { id: 5, type: "ol" },
    ] } as unknown as ArticleCanvasData });
    expect(ids(el)).toEqual(["b1", "x", "x-3", "y", "5"]);
    expect(field(el, "title").value).toBe("12");
    expect([...el.querySelectorAll(".aui-article__block[data-type]")].map((b) => b.getAttribute("data-type"))).toEqual(["p", "p", "ul", "quote", "ol"]);
    expect([...block(el, "x-3").querySelectorAll("li")].map((x) => x.textContent)).toEqual(["c", "d"]);
    expect(textOf(block(el, "y"))).toBe("e\nf");
    expect(block(el, "5").querySelectorAll("li")).toHaveLength(1);
  });

  it("no data at all, and lists far over their size: cut on the screen, whole in what goes back", () => {
    for (const bad of [undefined, null, 4, "x", [], { blocks: "x", tags: 3 }]) expect(ids(mount({ data: bad as never }).el)).toEqual(["b1"]);
    const many = { title: "T", tags: Array(30).fill("t"), blocks: Array.from({ length: 230 }, (_, i) => ({ id: `n${i}`, type: i ? "p" : "ul", ...(i ? { text: "x" } : { items: Array(130).fill("y") }) })) } as ArticleCanvasData;
    const { el, onDataChange } = mount({ defaultData: many });
    expect([el.querySelectorAll("[data-edit]").length, el.querySelectorAll("li[class], .aui-article__tag").length, block(el, "n0").querySelectorAll("li").length]).toEqual([200, 10, 100]);
    expect(q<HTMLButtonElement>(el, ".aui-article__add").disabled).toBe(true);
    write(block(el, "n0"), tag("ul", ...Array.from({ length: 100 }, () => tag("li", "z"))));
    vi.advanceTimersByTime(600);
    const out = last(onDataChange).data;
    expect([out.blocks.length, out.blocks[0]!.items!.length, out.blocks[0]!.items![99], out.blocks[0]!.items![100], out.tags!.length]).toEqual([230, 130, "z", "y", 30]);
  });
});

describe("what the user writes", () => {
  it("is shared after a pause, with everything else as it came", () => {
    const { el, onDataChange } = mount({ defaultData: { ...data(), extra: 1 } as ArticleCanvasData });
    write(block(el, "intro"), "New ", tag("b", "words"));
    expect([share(el), onDataChange.mock.calls.length]).toEqual(["sharing", 0]);
    vi.advanceTimersByTime(599);
    write(block(el, "intro"), "New ", tag("b", "words"), ".");
    vi.advanceTimersByTime(599);
    expect(onDataChange).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onDataChange.mock.calls).toEqual([[{ data: edit((d) => { d.extra = 1; d.blocks[0].text = "New **words**."; }), reason: "edit" }]]);
    expect(share(el)).toBe("shared");
    expect(q(block(el, "intro"), "b").textContent).toBe("words"); // the browser's own nodes stay: its undo needs them
  });

  it("is shared at once when they leave the block, and when the canvas is removed", () => {
    const { el, handle, onDataChange } = mount();
    write(block(el, "intro"), "One");
    field(el, "title").focus();
    expect(onDataChange.mock.calls.map(([d]) => d.data.blocks[0]!.text)).toEqual(["One"]);
    type(field(el, "title"), "Two\nlines");
    expect(field(el, "title").value).toBe("Two lines");
    handle.destroy();
    expect(last(onDataChange).data.title).toBe("Two lines");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("the counts and the outline follow; a block that is emptied shows its placeholder", () => {
    const { el } = article({ id: "a", type: "h2", text: "One" }, { id: "b", type: "h2", text: "Two" }, { id: "c", type: "p", text: "x" });
    write(block(el, "a"), "Uno dos");
    expect([q(el, ".aui-article__outline button").textContent, q(el, ".aui-article__words").textContent]).toEqual(["Uno dos", "5 words"]);
    write(block(el, "b"), document.createElement("br"));
    expect(block(el, "b").childNodes).toHaveLength(0);
    expect(el.querySelector(".aui-article__outline")).toBeNull();
  });

  it("a mark and a space at the start of a paragraph make it a heading, a list or a quote", () => {
    for (const [typed, kind] of [["## ", "h2"], ["### ", "h3"], ["- ", "ul"], ["* ", "ul"], ["1. ", "ol"], ["> ", "quote"], ["## ", "h2"]] as const) {
      const { el, onDataChange } = article({ id: "a", type: "p", text: "" });
      write(block(el, "a"), `${typed}Now`);
      expect(q(el, ".aui-article__block[data-type]").getAttribute("data-type"), typed).toBe(kind);
      expect(textOf(block(el, "a"))).toBe("Now");
      expect(caretIn(block(el, "a"))).toEqual([0, 0]);
      vi.advanceTimersByTime(600);
      expect(last(onDataChange).data.blocks).toEqual([kind === "ul" || kind === "ol" ? { id: "a", type: kind, items: ["Now"] } : { id: "a", type: kind, text: "Now" }]);
    }
    const { el } = article({ id: "a", type: "quote", text: "" });
    write(block(el, "a"), "## x");
    expect(q(el, ".aui-article__block[data-type]").getAttribute("data-type")).toBe("quote");
  });

  it("a list whose items are gone is a paragraph", () => {
    const { el, onDataChange } = article({ id: "a", type: "ul", items: ["x", "y"] });
    write(block(el, "a"), "z");
    vi.advanceTimersByTime(600);
    expect(last(onDataChange).data.blocks).toEqual([{ id: "a", type: "p", text: "z" }]);
  });
});

describe("the keys", () => {
  const texts = (el: Element) => [...el.querySelectorAll<HTMLElement>("[data-edit]")].map((b) => textOf(b));
  const at = (el: Element) => { const b = document.activeElement as HTMLElement; return el.contains(b) && [texts(el).indexOf(textOf(b)), caretIn(b)?.[0]]; };

  it("Enter splits the text at the caret, with its marks; at the start it makes room above; at the end a new paragraph", () => {
    const { el, onDataChange } = article({ id: "a", type: "h2", text: "One **two three** four" });
    select(block(el, "a"), 8);
    expect(press(block(el, "a"), "Enter")).toBe(true);
    expect(texts(el)).toEqual(["One two ", "three four"]);
    expect(at(el)).toEqual([1, 0]);
    press(document.activeElement!, "Enter");
    expect(texts(el)).toEqual(["One two ", "", "three four"]);
    expect(at(el)).toEqual([2, 0]);
    select(block(el, "a"), 8);
    press(block(el, "a"), "Enter");
    expect(texts(el)).toEqual(["One two ", "", "", "three four"]);
    vi.advanceTimersByTime(600);
    const { blocks } = last(onDataChange).data;
    expect(blocks.map((b) => [b.type, b.text])).toEqual([["h2", "One **two** "], ["p", ""], ["p", ""], ["p", "**three** four"]]);
    expect(new Set(blocks.map((b) => b.id)).size).toBe(4);
  });

  it("Enter in a list: the next item; a selection goes; on an empty item it leaves the list", () => {
    const { el, onDataChange } = article({ id: "a", type: "ul", items: ["One two", "Three"] });
    select(block(el, "a"), 4);
    press(block(el, "a"), "Enter");
    expect(textOf(block(el, "a"))).toBe("One \ntwo\nThree");
    expect(caretIn(block(el, "a"))).toEqual([5, 5]);
    select(block(el, "a"), 7, 11);
    press(block(el, "a"), "Enter");
    expect(textOf(block(el, "a"))).toBe("One \ntw\nree");
    select(block(el, "a"), 11);
    press(block(el, "a"), "Enter");
    press(block(el, "a"), "Enter");
    expect(texts(el)).toEqual(["One \ntw\nree", ""]);
    expect(at(el)).toEqual([1, 0]);
    vi.advanceTimersByTime(600);
    expect(last(onDataChange).data.blocks.map((b) => b.items ?? b.text)).toEqual([["One ", "tw", "ree"], ""]);
  });

  it("Backspace at the start: a heading becomes text, a paragraph joins the one above, an empty one goes; a list's items too", () => {
    const { el } = article({ id: "a", type: "p", text: "One" }, { id: "b", type: "h3", text: "Two" }, { id: "c", type: "p", text: "" }, { id: "d", type: "ul", items: ["x", "y", "z"] });
    select(block(el, "b"), 0);
    press(block(el, "b"), "Backspace");
    expect(q(el, '[data-type="h3"]')).toBeNull();
    expect(at(el)).toEqual([1, 0]);
    press(block(el, "b"), "Backspace");
    expect(texts(el)).toEqual(["OneTwo", "", "x\ny\nz"]);
    expect(at(el)).toEqual([0, 3]);
    select(block(el, "c"), 0);
    press(block(el, "c"), "Backspace");
    expect(ids(el)).toEqual(["a", "d"]);
    expect(at(el)).toEqual([0, 6]);
    select(block(el, "d"), 2);
    press(block(el, "d"), "Backspace");
    expect(texts(el)).toEqual(["OneTwo", "xy\nz"]);
    select(block(el, "d"), 0);
    press(block(el, "d"), "Backspace");
    expect(texts(el)).toEqual(["OneTwo", "xy", "z"]);
    select(block(el, "d"), 0);
    press(block(el, "d"), "Backspace");
    expect(q(el, '[data-type="ul"]')).toBeNull();
    select(block(el, "a"), 0);
    expect(press(block(el, "a"), "Backspace")).toBe(false);
    select(block(el, "a"), 2);
    expect(press(block(el, "a"), "Backspace")).toBe(false);
  });

  it("the arrows go on into the next block, and from the first one to the summary; Enter in the title goes to the summary", () => {
    const { el } = article({ id: "a", type: "p", text: "One" }, { id: "b", type: "ul", items: ["x", "y"] });
    select(block(el, "a"), 3);
    press(block(el, "a"), "ArrowDown");
    expect(at(el)).toEqual([1, 0]);
    press(block(el, "b"), "ArrowUp");
    expect(at(el)).toEqual([0, 3]);
    select(block(el, "a"), 0);
    press(block(el, "a"), "ArrowUp");
    expect(document.activeElement).toBe(field(el, "subtitle"));
    press(field(el, "subtitle"), "ArrowUp");
    expect(document.activeElement).toBe(field(el, "title"));
    press(field(el, "title"), "Enter");
    expect(document.activeElement).toBe(field(el, "subtitle"));
    press(field(el, "subtitle"), "Enter");
    expect(at(el)).toEqual([0, 0]);
  });

  it("Tab and the browser's own keys are left to the browser", () => {
    const { el } = mount();
    select(block(el, "intro"), 3);
    for (const key of ["Tab", "a", "Delete", "ArrowLeft", "Home"]) expect(press(block(el, "intro"), key), key).toBe(false);
    expect(press(block(el, "intro"), "Enter", { shiftKey: true })).toBe(false);
  });
});

describe("the toolbar", () => {
  const select_ = (el: Element) => q<HTMLSelectElement>(el, ".aui-article__type");
  const tools = (el: Element) => [...el.querySelectorAll<HTMLButtonElement>(".aui-article__tool")].map((b) => !b.disabled);

  it("isn't there until the user is in a block, nor in the title; bold is off in a heading and italic in a quote, which are so already", () => {
    const { el } = article({ id: "a", type: "p", text: "One" }, { id: "b", type: "h2", text: "Two" }, { id: "c", type: "quote", text: "Three" });
    const hidden = () => q(el, ".aui-article__toolbar").hasAttribute("data-off"); // the stylesheet hides what is in it, and keeps its room
    expect(hidden()).toBe(true);
    for (const [id, on] of [["a", [true, true, true]], ["b", [false, true, true]], ["c", [true, false, true]]] as const) {
      select(block(el, id), 1);
      expect(hidden(), id).toBe(false);
      expect([select_(el).disabled, select_(el).value, tools(el)], id).toEqual([false, { a: "p", b: "h2", c: "quote" }[id], on]);
    }
    for (const name of ["title", "subtitle"] as const) {
      select(block(el, "a"), 1);
      field(el, name).focus();
      expect(hidden(), name).toBe(true);
    }
  });

  it("the type: the same words as a list and back, the caret where it was", () => {
    const { el } = article({ id: "a", type: "p", text: "One\nTwo" });
    select(block(el, "a"), 5);
    document.dispatchEvent(new Event("selectionchange"));
    for (const [kind, items] of [["ul", 2], ["h2", 0]] as const) {
      select_(el).value = kind;
      select_(el).dispatchEvent(new Event("change", { bubbles: true }));
      expect(block(el, "a").querySelectorAll("li")).toHaveLength(items);
      expect(textOf(block(el, "a"))).toBe("One\nTwo");
      expect(caretIn(block(el, "a"))).toEqual([5, 5]);
    }
  });

  it("the link box asks for an address an article may have; Esc gives the words back", () => {
    const { el } = article({ id: "a", type: "p", text: "Go [there](/x) now" });
    select(block(el, "a"), 5);
    click(el.querySelectorAll(".aui-article__tool")[2]!);
    const box = () => q(el, '[role="dialog"]'), address = () => q<HTMLInputElement>(el, "[data-link]");
    expect([box().getAttribute("aria-label"), address().value, document.activeElement === address()]).toEqual(["Edit link", "/x", true]);
    address().value = "javascript:alert(1)";
    press(address(), "Enter");
    expect([q(box(), '[role="alert"]').textContent, address().getAttribute("aria-invalid"), address().value]).toEqual(["Use a full address (https://…) or a path in your app (/…).", "true", "javascript:alert(1)"]);
    press(address(), "Escape");
    expect(box()).toBeNull();
    expect(caretIn(block(el, "a"))).toEqual([3, 8]);
    select(block(el, "a"), 0, 2);
    press(block(el, "a"), "k", { metaKey: true });
    expect([box().getAttribute("aria-label"), address().value]).toEqual(["Add link", ""]);
  });

  it("Add a paragraph: at the end, and not a second empty one", () => {
    const { el } = mount();
    click(q(el, ".aui-article__add"));
    expect(ids(el)).toHaveLength(11);
    expect(document.activeElement).toBe(block(el, ids(el)[10]!));
    click(q(el, ".aui-article__add"));
    expect(ids(el)).toHaveLength(11);
  });
});

describe("the menu beside the selected words", () => {
  const menu = (el: Element) => el.querySelector<HTMLElement>(".aui-article__menu");
  const names = (el: Element) => [...menu(el)!.querySelectorAll("button")].map((b) => b.getAttribute("aria-label"));
  const words = (el: Element, id: string, from: number, to: number) => { select(block(el, id), from, to); document.dispatchEvent(new Event("selectionchange")); };

  it("shows Bold, Italic and Link once words are selected, not with only a caret; a heading has no Bold, a quote no Italic", () => {
    const { el } = article({ id: "a", type: "p", text: "One two" }, { id: "b", type: "h2", text: "Two" }, { id: "c", type: "quote", text: "Three" });
    words(el, "a", 2, 2);
    expect(menu(el)).toBeNull();
    words(el, "a", 0, 3);
    expect([names(el), menu(el)!.getAttribute("role"), menu(el)!.getAttribute("aria-label")]).toEqual([["Bold", "Italic", "Link"], "toolbar", "Format the selected words"]);
    expect(menu(el)!.closest(".aui-article__block")!.contains(block(el, "a"))).toBe(true); // Tab goes from the text into it
    words(el, "b", 0, 2);
    expect(names(el)).toEqual(["Italic", "Link"]);
    words(el, "c", 0, 2);
    expect(names(el)).toEqual(["Bold", "Link"]);
    expect(el.querySelectorAll(".aui-article__menu")).toHaveLength(1);
    words(el, "c", 1, 1);
    expect(menu(el)).toBeNull();
  });

  it("Escape closes it and keeps the words selected; it is back with other words; the title never has it", () => {
    const { el } = article({ id: "a", type: "p", text: "One two" });
    words(el, "a", 0, 3);
    expect(press(block(el, "a"), "Escape")).toBe(true);
    document.dispatchEvent(new Event("selectionchange"));
    expect([menu(el), caretIn(block(el, "a"))]).toEqual([null, [0, 3]]);
    words(el, "a", 4, 7);
    menu(el)!.querySelector("button")!.focus();
    press(document.activeElement!, "Escape");
    expect([menu(el), document.activeElement === block(el, "a"), caretIn(block(el, "a"))]).toEqual([null, true, [4, 7]]);
    words(el, "a", 0, 3);
    field(el, "title").focus();
    field(el, "title").select();
    document.dispatchEvent(new Event("selectionchange"));
    expect(menu(el)).toBeNull();
  });

  it("its buttons do what the toolbar's do; Link opens the same box", () => {
    const { el } = article({ id: "a", type: "p", text: "One two" });
    words(el, "a", 0, 3);
    click(menu(el)!.querySelectorAll("button")[2]!);
    expect([menu(el), q(el, '[role="dialog"]').getAttribute("aria-label")]).toEqual([null, "Add link"]);
  });

  it("goes when the focus leaves the article, and waits until the pointer is up", () => {
    const { el } = article({ id: "a", type: "p", text: "One two" });
    const out = document.body.appendChild(document.createElement("button"));
    words(el, "a", 0, 3);
    out.focus();
    expect(menu(el)).toBeNull();
    block(el, "a").dispatchEvent(new Event("pointerdown", { bubbles: true }));
    words(el, "a", 0, 5);
    expect(menu(el)).toBeNull();
    document.dispatchEvent(new Event("pointerup"));
    expect(menu(el)).not.toBeNull();
  });
});

describe("the app's data comes in", () => {
  it("the agent's change is drawn and marked, said once, and counted beside the toolbar; the mark goes when the user writes there", () => {
    const { el, handle } = mount();
    const steps = block(el, "steps"), intro = block(el, "intro");
    handle.update({ data: edit((d) => { d.title = "Schedule reports"; d.blocks[2].items.splice(2, 0, "Choose the format."); d.blocks.splice(1, 0, { id: "new", type: "p", text: "Hi" }); }) });
    expect(block(el, "steps")).toBe(steps);
    expect(block(el, "intro")).toBe(intro);
    expect([steps.querySelectorAll("li").length, field(el, "title").value]).toEqual([4, "Schedule reports"]);
    expect(marked(el)).toEqual(["title", "new", "steps"]);
    expect([spoken(el), q(el, ".aui-article__note").textContent]).toEqual(Array(2).fill("The agent edited the title and 2 blocks"));
    write(steps, tag("ol", tag("li", "x")));
    expect(marked(el)).toEqual(["title", "new"]);
    write(block(el, "new"), "y");
    type(field(el, "title"), "z");
    expect([marked(el), el.querySelector(".aui-article__note")]).toEqual([[], null]);
  });

  it("the block the user writes in keeps their text and caret, also when the agent rewrites or removes it; the others are the agent's", () => {
    for (const how of [(d: any) => { d.blocks[0].text = "Agent"; }, (d: any) => { d.blocks.shift(); }]) {
      const { el, handle, onDataChange } = mount();
      write(block(el, "intro"), "Mine");
      select(block(el, "intro"), 2);
      handle.update({ data: edit((d) => { how(d); d.blocks[d.blocks.length - 1].items = ["Agent's"]; }) });
      expect([textOf(block(el, "intro")), textOf(block(el, "help")), ids(el)[0]]).toEqual(["Mine", "Agent's", "intro"]);
      expect([document.activeElement, caretIn(block(el, "intro"))]).toEqual([block(el, "intro"), [2, 2]]);
      expect(marked(el)).toEqual(["help"]);
      vi.advanceTimersByTime(600);
      const { blocks } = last(onDataChange).data;
      expect([blocks[0]!.text, blocks[blocks.length - 1]!.items]).toEqual(["Mine", ["Agent's"]]);
    }
  });

  it("a block the user is only in takes the agent's words, and the caret stays at the same ones", () => {
    const { el, handle } = mount({ data: { title: "T", blocks: [{ id: "a", type: "p", text: "Reports arrive daily" }] } });
    select(block(el, "a"), 8, 14);
    handle.update({ data: { title: "T", blocks: [{ id: "a", type: "p", text: "All the reports arrive daily" }] } });
    expect(textOf(block(el, "a")).slice(...caretIn(block(el, "a"))!)).toBe("arrive");
  });

  it("what the user added stays after the block it followed, what they removed stays removed, unless the agent changed it", () => {
    const start = { title: "T", blocks: [{ id: "a", type: "p", text: "A" }, { id: "b", type: "p", text: "" }, { id: "c", type: "p", text: "C" }] } as ArticleCanvasData;
    const { el, handle } = mount({ data: start });
    select(block(el, "a"), 1);
    press(block(el, "a"), "Enter");
    const mine = ids(el)[1]!;
    select(block(el, "b"), 0);
    press(block(el, "b"), "Backspace");
    expect(ids(el)).toEqual(["a", mine, "c"]);
    handle.update({ data: edit((d) => { d.blocks[2].text = "C2"; d.blocks.unshift({ id: "z", type: "p", text: "Z" }); }, start) });
    expect(ids(el)).toEqual(["z", "a", mine, "c"]);
    handle.update({ data: edit((d) => { d.blocks[2].text = "C2"; d.blocks[1].text = "B2"; d.blocks.unshift({ id: "z", type: "p", text: "Z" }); }, start) });
    expect(ids(el)).toEqual(["z", "a", mine, "b", "c"]);
  });

  it("an app that answers with its own data is drawn, not told again; an echo is no news", () => {
    const app: { answer?: (d: ArticleCanvasData) => ArticleCanvasData } = {};
    const { el, handle, onDataChange } = mount({ onDataChange: undefined as never });
    const told = vi.fn(({ data }: { data: ArticleCanvasData }) => { handle.update({ data: app.answer?.(data) ?? structuredClone(data) }); });
    handle.update({ onDataChange: told });
    write(block(el, "intro"), "One");
    vi.advanceTimersByTime(600);
    expect([told.mock.calls.length, marked(el), share(el)]).toEqual([1, [], "shared"]);
    app.answer = (d) => ({ ...d, title: d.title.toUpperCase() });
    field(el, "title").focus();
    type(field(el, "title"), "quiet");
    field(el, "title").blur();
    vi.advanceTimersByTime(2000);
    expect([field(el, "title").value, told.mock.calls.length, marked(el)]).toEqual(["QUIET", 2, []]);
    expect(onDataChange).not.toHaveBeenCalled();
  });
});

describe("publishing", () => {
  it("the app gets what the user sees; the article is read-only meanwhile; then it has its date and address", async () => {
    vi.setSystemTime("2026-03-01T10:00:00Z");
    let done!: (x: { url: string }) => void;
    const onPublish = vi.fn(() => new Promise<{ url: string }>((r) => { done = r; }));
    const { el, onDataChange } = mount({ defaultData: data(), onPublish });
    write(block(el, "intro"), "Last words");
    click(publishButton(el));
    expect((onPublish.mock.calls as any)[0][0].data.blocks[0].text).toBe("Last words");
    expect([publishButton(el).textContent, publishButton(el).getAttribute("aria-busy"), field(el, "title").readOnly, block(el, "intro").getAttribute("contenteditable"), q<HTMLButtonElement>(el, ".aui-article__add").disabled])
      .toEqual(["Publishing…", "true", true, "false", true]);
    click(publishButton(el));
    expect(onPublish).toHaveBeenCalledTimes(1);
    done({ url: "/help/reports" });
    await settle();
    expect(last(onDataChange)).toMatchObject({ reason: "publish", data: { publishedAt: "2026-03-01T10:00:00.000Z", url: "/help/reports" } });
    expect([publishButton(el).textContent, q(el, ".aui-article__status").textContent, spoken(el), block(el, "intro").getAttribute("contenteditable")]).toEqual(["Update", "Published", "Published.", "true"]);
    write(block(el, "intro"), "More");
    expect(q(el, ".aui-article__status").textContent).toBe("Unpublished changes");
    vi.advanceTimersByTime(600);
    expect(last(onDataChange).reason).toBe("edit");
    click(publishButton(el));
    expect(publishButton(el).textContent).toBe("Updating…");
  });

  it("a failure says why, the draft stays, and Try again publishes", async () => {
    const onPublish = vi.fn<NonNullable<ArticleCanvasProps["onPublish"]>>().mockRejectedValueOnce(new Error("No network.")).mockImplementationOnce(() => { throw null; }).mockResolvedValue(undefined);
    const { el, onDataChange } = mount({ defaultData: data(), onPublish });
    click(publishButton(el));
    await settle();
    expect(q(el, ".aui-article__alert span").textContent).toBe("Couldn't publish: No network. Your draft is saved.");
    expect(q(el, ".aui-article__status").textContent).toBe("Draft");
    click(q(el, ".aui-article__alert button"));
    await settle();
    expect(q(el, ".aui-article__alert span").textContent).toBe("Couldn't publish: Something went wrong. Your draft is saved.");
    click(q(el, ".aui-article__alert button"));
    await settle();
    expect([el.querySelector(".aui-article__alert"), q(el, ".aui-article__status").textContent]).toEqual([null, "Published"]);
    expect(Object.keys(last(onDataChange).data)).not.toContain("url");
  });

  it("removed while it publishes: nothing more happens", async () => {
    let done!: () => void;
    const { el, handle, onDataChange } = mount({ onPublish: () => new Promise<void>((r) => { done = r; }) });
    click(publishButton(el));
    handle.destroy();
    done();
    await settle();
    expect([onDataChange.mock.calls.length, el.childElementCount, vi.getTimerCount()]).toEqual([0, 0, 0]);
  });
});

describe("the card", () => {
  it("what it is, how long, published or not; nothing to edit", () => {
    const box = document.body.appendChild(document.createElement("div"));
    const handle = ArticleCanvas.Card.mount(box, { data: data(), locale: "en-US" });
    const says = () => [q(box, "h3").textContent, q(box, ".aui-canvas-card__line").textContent];
    expect(says()).toEqual(["Schedule a report", "Help article · 1 min read · Draft"]);
    expect(box.querySelector("[contenteditable], textarea, button, select")).toBeNull();
    handle.update({ data: { title: "", publishedAt: "2026-01-01", blocks: [] } });
    expect(says()).toEqual(["Untitled", "1 min read · Published"]);
  });
});

describe("states, labels, data and flow events", () => {
  it("loading in the article's shape, an error under its title, each as the page and where there is no room for it", () => {
    const retry = vi.fn();
    for (const size of ["full", "compact"] as const) {
      const { el, handle } = mount({ size, state: "loading" });
      if (size === "full") expect(el.querySelectorAll(".aui-bone").length).toBeGreaterThan(5);
      expect([q(el, '[role="status"]').getAttribute("aria-busy"), q(el, '[role="status"]').textContent]).toEqual(["true", expect.stringContaining("Loading the article…")]);
      expect(el.textContent).toContain("Schedule a report");
      handle.update({ state: { kind: "error", text: "Still saved.", retry } });
      expect(el.textContent).toContain("Still saved.");
      click([...el.querySelectorAll("button")].find((b) => b.textContent === "Try again")!);
      handle.update({ state: { kind: "empty", title: "Nothing here" } });
      expect(el.textContent).toContain("Nothing here");
      expect(el.querySelector("[contenteditable]")).toBeNull();
      handle.update({ state: "ready" });
      expect(marked(el)).toEqual([]);
    }
    expect(retry).toHaveBeenCalledTimes(2);
  });

  it("every word is a label", () => {
    const { el } = mount({ labels: { hint: "{2} {0} y {1}", words: (n: number) => `${n} palabras`, p: "Texto", block: "{0} {1}/{2}", publish: "Publicar", untitled: "Nada" }, onPublish: () => {} });
    expect([q(el, ".aui-article__hint").textContent, q(el, ".aui-article__words").textContent, block(el, "intro").getAttribute("aria-label"), publishButton(el).textContent, field(el, "title").placeholder])
      .toEqual(["> ## y -", expect.stringMatching(/^1\d\d palabras$/), "Texto 1/10", "Publicar", "Nada"]);
  });

  it("the example is valid; what is wrong with the data is said in development", async () => {
    expect(validate("ArticleCanvas", data())).toEqual([]);
    const warned = await captureWarnings(() => { mount({ data: { title: "x", blocks: [{ id: "a", type: "h7" }] } as never }); });
    expect(warned.join("\n")).toContain("ArticleCanvas");
  });

  it("flow events: each place once, publishing each time, never what was written", async () => {
    const seen: TrackDetail[] = [];
    const { el, handle } = mount({ onTrack: (d: TrackDetail) => { seen.push(d); }, onPublish: () => {} });
    write(block(el, "intro"), "secret");
    write(block(el, "intro"), "secret two");
    type(field(el, "title"), "secret");
    click(publishButton(el));
    await settle();
    handle.destroy();
    expect(seen.map((d) => [d.event, d.step].filter(Boolean).join(" "))).toEqual(["shown", "edited intro", "edited title", "published", "left"]);
    expect(JSON.stringify(seen)).not.toContain("secret");
  });
});

// ---------- images, tables and the "/" menu ----------

const wrap = (el: Element, type: string) => q(el, `.aui-article__block[data-type="${type}"]`);
const cell = (el: Element, r: number, c: number) => q(el, `[data-cell="${r}:${c}"]`);
const named = (el: Element, name: string) => [...el.querySelectorAll<HTMLButtonElement>("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === name)!;
const cells = (el: Element) => [...el.querySelectorAll("tr")].map((tr) => [...tr.querySelectorAll("[data-cell]")].map((x) => x.textContent));
const lastBlocks = (f: ReturnType<typeof mount>["onDataChange"]) => (vi.advanceTimersByTime(700), last(f).data.blocks);

describe("an image", () => {
  const image = { id: "i", type: "image", url: "https://a.test/x.png", alt: "The export button" };

  it("shows with its description, which the user can change; an address that isn't safe isn't used", () => {
    const { el, onDataChange } = article(image, { id: "bad", type: "image", url: "javascript:alert(1)" });
    const [good, bad] = [...el.querySelectorAll('.aui-article__block[data-type="image"]')];
    expect([q(good!, "img").getAttribute("src"), q(good!, "img").getAttribute("alt")]).toEqual(["https://a.test/x.png", "The export button"]);
    expect(bad!.querySelector("img")).toBeNull();
    const alt = q<HTMLInputElement>(good!, "[data-alt]");
    expect(alt.labels![0]!.textContent).toBe("Description");
    alt.focus();
    alt.value = "Where to export";
    input(alt);
    expect(lastBlocks(onDataChange)).toEqual([{ ...image, alt: "Where to export" }, { id: "bad", type: "image", url: "javascript:alert(1)" }]);
    expect(validate("ArticleCanvas", last(onDataChange).data)).toEqual([]);
  });

  it("without an address it asks for one: a full one or a path of the app", () => {
    const { el, onDataChange } = article({ id: "i", type: "image" });
    expect(el.querySelector(".aui-drop")).toBeNull(); // no onUpload: there is nowhere to send a file
    const address = q<HTMLInputElement>(el, "[data-image-url]");
    address.value = "data:text/html,x";
    click(named(el, "Add"));
    expect([address.getAttribute("aria-invalid"), el.querySelector("img")]).toEqual(["true", null]);
    address.value = "/files/a.png";
    press(address, "Enter");
    expect(q(el, "img").getAttribute("src")).toBe("/files/a.png");
    expect(lastBlocks(onDataChange)).toEqual([{ id: "i", type: "image", url: "/files/a.png", alt: "" }]);
  });

  it("onUpload sends the file and gives its address; one without an address, or a failure, can be tried again", async () => {
    const answers: ((x: unknown) => void)[] = [], onUpload = vi.fn((_: File, how: { progress(n: number): void; signal: AbortSignal }) => (how.progress(0.5), new Promise((ok) => { answers.push(ok); })));
    const { el, onDataChange } = mount({ defaultData: { title: "T", blocks: [{ id: "i", type: "image" }] } as ArticleCanvasData, onUpload: onUpload as never, onPublish: () => {} });
    const choose = q<HTMLInputElement>(el, "input[type=file]");
    expect(choose.accept).toBe("image/*");
    Object.defineProperty(choose, "files", { configurable: true, value: [new File(["x"], "a.png", { type: "image/png" })] });
    choose.dispatchEvent(new Event("change", { bubbles: true }));
    expect([q(el, "[role=progressbar]").getAttribute("aria-valuenow"), publishButton(el).disabled]).toEqual(["50", true]);
    answers[0]!({ id: "x" });
    await settle();
    expect(q(el, ".aui-drop__note").textContent).toBe("The upload gave no address for the image.");
    click(named(el, "Try a.png again"));
    answers[1]!({ url: "https://cdn.test/a.png" });
    await settle();
    expect(q(el, "img").getAttribute("src")).toBe("https://cdn.test/a.png");
    expect([el.querySelector(".aui-drop"), publishButton(el).disabled]).toEqual([null, false]);
    expect(lastBlocks(onDataChange)).toEqual([{ id: "i", type: "image", url: "https://cdn.test/a.png", alt: "" }]);
  });

  it("removing it, or the canvas, stops its upload", () => {
    const signals: AbortSignal[] = [], onUpload = (_: File, how: { signal: AbortSignal }) => (signals.push(how.signal), new Promise<never>(() => {}));
    const { el, handle } = mount({ defaultData: { title: "T", blocks: [{ id: "i", type: "image" }, { id: "j", type: "image" }] } as ArticleCanvasData, onUpload });
    for (const choose of el.querySelectorAll("input[type=file]")) {
      Object.defineProperty(choose, "files", { configurable: true, value: [new File(["x"], "a.png", { type: "image/png" })] });
      choose.dispatchEvent(new Event("change", { bubbles: true }));
    }
    click(named(el, "Remove the image"));
    expect(signals.map((s) => s.aborted)).toEqual([true, false]);
    handle.destroy();
    expect(signals.map((s) => s.aborted)).toEqual([true, true]);
  });
});

describe("a table", () => {
  const table = { id: "t", type: "table", rows: [["Plan", "Price"], ["Pro", "**$20**"], ["Team", 40]] };

  it("has a header row and cells with the same formatting as a text", () => {
    const { el, onDataChange } = article(table);
    expect(cells(el)).toEqual([["Plan", "Price"], ["Pro", "$20"], ["Team", "40"]]);
    expect([el.querySelectorAll("th[scope=col]").length, cell(el, 1, 1).querySelector("strong")!.textContent]).toEqual([2, "$20"]);
    expect([cell(el, 1, 1).getAttribute("role"), cell(el, 1, 1).getAttribute("aria-label")]).toEqual(["textbox", "Price, row 2"]);
    write(cell(el, 1, 0), "Pro ", tag("b", "plus"));
    expect(lastBlocks(onDataChange)).toEqual([{ ...table, rows: [["Plan", "Price"], ["Pro **plus**", "**$20**"], ["Team", "40"]] }]);
    expect(validate("ArticleCanvas", last(onDataChange).data)).toEqual([]);
  });

  it("rows and columns are added after the cell the user is in and removed where they are; the last ones stay", () => {
    const { el, onDataChange } = article(table);
    cell(el, 1, 0).focus();
    document.dispatchEvent(new Event("selectionchange"));
    click(named(el, "Add row"));
    expect(cells(el)).toEqual([["Plan", "Price"], ["Pro", "$20"], ["", ""], ["Team", "40"]]);
    expect(spoken(el)).toBe("Row 3 added.");
    click(named(el, "Remove row"));
    expect(cells(el)).toEqual([["Plan", "Price"], ["Pro", "$20"], ["Team", "40"]]);
    cell(el, 0, 0).focus();
    document.dispatchEvent(new Event("selectionchange"));
    click(named(el, "Add column"));
    expect(cells(el)[0]).toEqual(["Plan", "", "Price"]);
    click(named(el, "Remove column"));
    click(named(el, "Remove column"));
    expect(cells(el)).toEqual([["Plan"], ["Pro"], ["Team"]]);
    expect(named(el, "Remove column").disabled).toBe(true);
    click(named(el, "Header row"));
    expect([el.querySelectorAll("th").length, named(el, "Header row").getAttribute("aria-pressed")]).toEqual([0, "false"]);
    expect(lastBlocks(onDataChange)).toEqual([{ id: "t", type: "table", header: false, rows: [["Plan"], ["Pro"], ["Team"]] }]);
    click(named(el, "Remove the table"));
    expect(lastBlocks(onDataChange).map((b) => b.type)).toEqual(["p"]);
  });

  it("Enter goes to the cell below, and makes a row under the last one; backspace doesn't join a text to a table", () => {
    const { el } = article(table, { id: "p", type: "p", text: "" });
    select(cell(el, 1, 1), 0);
    expect(press(cell(el, 1, 1), "Enter")).toBe(true);
    expect(document.activeElement).toBe(cell(el, 2, 1));
    press(cell(el, 2, 1), "Enter");
    expect([cells(el).length, document.activeElement === cell(el, 3, 1)]).toEqual([4, true]);
    select(block(el, "p"), 0);
    press(block(el, "p"), "Backspace");
    expect([el.querySelector('[data-edit="p"]'), document.activeElement === cell(el, 3, 1)]).toEqual([null, true]);
  });

  it("bad rows are made even; what the app changes elsewhere leaves the cell the user writes in; past 100 rows they stay in the data", () => {
    const { el } = article({ id: "t", type: "table", rows: [["a"], null, ["b", "c", {}]] });
    expect(cells(el)).toEqual([["a", "", ""], ["b", "c", ""]]);
    const long = { id: "t", type: "table", rows: Array.from({ length: 103 }, (_, i) => [`r${i}`]) };
    const b = article(long);
    expect(cells(b.el)).toHaveLength(100);
    write(cell(b.el, 0, 0), "first");
    const out = lastBlocks(b.onDataChange)[0]! as { rows: string[][] };
    expect([out.rows.length, out.rows[0], out.rows[102]]).toEqual([103, ["first"], ["r102"]]);
  });
});

describe('the "/" menu', () => {
  const options = (el: Element) => [...el.querySelectorAll("[role=option]")].map((o) => o.textContent);
  const blank = () => { const m = article({ id: "a", type: "p", text: "One" }, { id: "b", type: "p", text: "" }); write(block(m.el, "b"), "/"); return m; };

  it("opens on an empty line with every kind of block, and what is typed after it narrows it", () => {
    const { el } = blank(), edit = block(el, "b");
    expect(options(el)).toEqual(["Text", "Heading", "Subheading", "Bulleted list", "Numbered list", "Quote", "Callout", "Image", "Table"]);
    const list = q(el, "[role=listbox]");
    expect([edit.getAttribute("aria-controls"), edit.getAttribute("aria-activedescendant")]).toEqual([list.id, q(el, "[role=option]").id]);
    write(edit, "/li");
    expect(options(el)).toEqual(["Bulleted list", "Numbered list"]);
    press(edit, "ArrowDown");
    expect(q(el, "[aria-selected=true]").textContent).toBe("Numbered list");
    press(edit, "Enter");
    expect([el.querySelector("[role=listbox]"), !!block(el, "b").querySelector("ol"), textOf(block(el, "b"))]).toEqual([null, true, ""]);
  });

  it("not in a line with words; Escape closes it and leaves what was typed", () => {
    const { el } = blank();
    write(block(el, "a"), "One/");
    expect(el.querySelector("[role=listbox]")).toBeNull();
    write(block(el, "b"), "");
    write(block(el, "b"), "/");
    expect(press(block(el, "b"), "Escape")).toBe(true);
    write(block(el, "b"), "/x");
    expect([el.querySelector("[role=listbox]"), textOf(block(el, "b"))]).toEqual([null, "/x"]);
  });

  it("a table comes with its cells and a line after it to go on; an image asks for its address", () => {
    const { el, onDataChange } = blank();
    write(block(el, "b"), "/tab");
    click(q(el, "[role=option]"));
    expect(cells(el)).toEqual([["", "", ""], ["", "", ""], ["", "", ""]]);
    expect(document.activeElement).toBe(cell(el, 0, 0));
    expect(lastBlocks(onDataChange).map((b) => b.type)).toEqual(["p", "table", "p"]);
    const other = blank().el;
    write(block(other, "b"), "/im");
    press(block(other, "b"), "Enter");
    expect(document.activeElement).toBe(q(other, "[data-image-url]"));
    expect(wrap(other, "image")).not.toBeNull();
  });

  it("nothing found says so, and leaving the line closes it", () => {
    const { el } = blank();
    write(block(el, "b"), "/zzz");
    expect(q(el, ".aui-article__slash").textContent).toBe("No block like that");
    write(block(el, "b"), "/");
    field(el, "title").focus();
    expect(el.querySelector(".aui-article__slash")).toBeNull();
  });
});
