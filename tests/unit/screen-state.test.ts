// What a component tells its host about the screen: what shows, what the user picked and typed. In words an agent can use, and never a secret.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent } from "../../src/core/define.ts";
import { h, patch } from "../../src/core/dom.ts";
import { asking, checkAnswer, drawOutcome, settle, type Asking } from "../../src/core/settle.ts";
import type { BaseProps, Outcome, ScreenState } from "../../src/core/types.ts";
import { createElementClass } from "../../src/elements/index.ts";
import { Picker } from "../../src/components/picker/index.ts";
import { fixtures } from "../../src/testing/index.ts";

interface Data { title?: string; rows?: string[]; fields?: object[] }
interface Props extends BaseProps<Data> {
  answer?: unknown;
  onSubmit?(r: unknown): void | Outcome | Promise<void | Outcome>;
  onCheck?(): Outcome;
}
const views = new WeakMap<HTMLElement, Asking & { picked: string[]; typed: Record<string, unknown> }>();
const List = defineComponent<Data, unknown, Props>({
  name: "List", tag: "aui-list-x", kind: "input", meta: { title: "", whenToUse: "", whenNotToUse: "", mobile: "same" },
  parts: ["error"], labels: {}, events: { submit: { detail: "", doc: "" } },
  tracks: { failed: { doc: "", perAttempt: true }, unconfirmed: { doc: "", perAttempt: true }, partial: { doc: "", perAttempt: true } }, reports: [], props: ["answer"],
  describe: (ctx) => {
    const v = views.get(ctx.root);
    return {
      text: v?.picked.length ? `The user ticked ${v.picked.join(", ")}.` : undefined,
      shown: { rows: ctx.data?.rows },
      selected: v && (v.picked.length || Object.keys(v.typed).length) ? { ids: v.picked, ...v.typed } : undefined,
      edited: v?.typed.name === undefined ? undefined : { name: { from: "Ann", to: v.typed.name }, pin: { from: "", to: v.typed.pin } },
    };
  },
  render(ctx) {
    let v = views.get(ctx.root);
    if (!v) views.set(ctx.root, (v = { ...asking(ctx, "x"), picked: [], typed: {} }));
    const view = v;
    view.ctx = ctx;
    checkAnswer(view, (ctx.props.answer as { approved?: boolean; status?: string } | undefined)?.approved === true && !(ctx.props.answer as { status?: string }).status, "List", "");
    const paint = () => {
      if (drawOutcome(view, paint)) return;
      patch(ctx.root, h("div", { "data-picked": view.picked.join() },
        h("button", { class: "pick", onclick: () => { view.picked.push(`r${view.picked.length}`); paint(); } }),
        h("input", { name: "name", oninput: (e: Event) => { view.typed.name = (e.target as HTMLInputElement).value; } }),
        h("input", { name: "pin", type: "password", oninput: (e: Event) => { view.typed.pin = (e.target as HTMLInputElement).value; } }),
        h("button", { class: "go", onclick: () => settle(view, "submit", paint, { ids: view.picked }) })));
    };
    paint();
  },
});

let el: HTMLElement;
beforeEach(() => { vi.useFakeTimers(); el = document.body.appendChild(document.createElement("div")); });
afterEach(() => { vi.useRealTimers(); document.body.innerHTML = ""; });
const press = (css: string, from: Element = el) => from.querySelector<HTMLElement>(css)!.click();
const type = (name: string, value: string) => {
  const input = el.querySelector<HTMLInputElement>(`[name=${name}]`)!;
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
};
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe("screen()", () => {
  it("every phase has a sentence, with the title where there is one", () => {
    const handle = List.mount(el, { data: { title: "Materials" }, state: "loading" });
    expect(handle.screen()).toEqual({ component: "List", phase: "loading", text: "\"Materials\" is loading." });
    handle.update({ state: { kind: "error", text: "503" } });
    expect(handle.screen()).toMatchObject({ phase: "error", text: "\"Materials\" couldn't load." });
    handle.update({ state: { kind: "empty" } });
    expect(handle.screen()).toMatchObject({ phase: "empty", text: "\"Materials\" has nothing to show." });
    handle.update({ state: "ready", data: {} });
    expect(handle.screen()).toMatchObject({ phase: "ready", text: "List is on the screen." });
  });

  it("the component's own words, rows and picks; at most 50 ids of a list", () => {
    const handle = List.mount(el, { data: { title: "M", rows: Array.from({ length: 80 }, (_, i) => `r${i}`) } });
    press(".pick");
    const s = handle.screen();
    expect(s.text).toBe("The user ticked r0.");
    expect((s.shown!.rows as string[]).length).toBe(50);
    expect(s.selected).toEqual({ ids: ["r0"] });
  });

  it("a password, and a field the data marks sensitive, never show", () => {
    const handle = List.mount(el, { data: { title: "M" } });
    type("name", "Bea");
    type("pin", "1234");
    expect(handle.screen().edited).toEqual({ name: { from: "Ann", to: "Bea" } });
    expect(JSON.stringify(handle.screen())).not.toContain("1234");
    handle.update({ data: { title: "M", fields: [{ id: "name", sensitive: true }] } });
    expect(JSON.stringify(handle.screen())).not.toContain("Bea");
    handle.update({ data: { title: "M", fields: [{ sensitive: true }] } }); // which one? nothing of it is safe
    expect(handle.screen()).toEqual({ component: "List", phase: "ready", text: "\"M\" is on the screen." });
  });

  it("what became of the answer: busy, not confirmed, partly done, failed, done", async () => {
    let end!: (o: Outcome) => void;
    const one = List.mount(el, { data: { title: "M" }, onSubmit: () => new Promise<Outcome>((r) => { end = r; }) });
    press(".go");
    expect(one.screen()).toMatchObject({ phase: "busy", text: "The user answered \"M\" and it is being sent." });
    end({ status: "unknown" });
    await wait(0);
    expect(one.screen()).toMatchObject({ phase: "unknown", text: "The answer to \"M\" was sent, and it isn't known if it went through." });

    const two = List.mount(el, { data: { title: "N" }, onSubmit: () => ({ status: "partial", done: 5, total: 7, failed: [{ id: "a", label: "Nails" }, { id: "b" }] }) });
    press(".go", el.lastElementChild!);
    expect(two.screen()).toMatchObject({ phase: "partial", text: "5 of 7 in \"N\" went through. Not these: Nails, b." });

    const three = List.mount(el, { data: { title: "O" }, onSubmit: () => { throw new Error("No"); } });
    press(".go", el.lastElementChild!);
    expect(three.screen()).toMatchObject({ phase: "failed", text: "The answer to \"O\" didn't go through: No" });
    three.update({ answer: { approved: true } });
    expect(three.screen().phase).toBe("done");
  });

  it("describe that throws never breaks the component", () => {
    const Bad = defineComponent<Data, unknown, Props>({ ...List.def, describe: () => { throw new Error("x"); }, render() {} });
    expect(Bad.mount(el, { data: { title: "M" } }).screen()).toEqual({ component: "List", phase: "ready", text: "\"M\" is on the screen." });
  });
});

describe("onScreenChange and aui-screen-change", () => {
  it("at most once per 250 ms, with the last state; not for a draw that changes nothing; not at the start", async () => {
    const seen: ScreenState[] = [], events: ScreenState[] = [];
    el.addEventListener("aui-screen-change", (e) => events.push((e as CustomEvent).detail));
    const handle = List.mount(el, { data: { title: "M" }, onScreenChange: (s) => { seen.push(s); } });
    await wait(500);
    expect(seen).toHaveLength(0);
    press(".pick");
    press(".pick");
    press(".pick");
    await wait(200);
    expect(seen).toHaveLength(0);
    await wait(60);
    expect(seen.map((s) => s.text)).toEqual(["The user ticked r0, r1, r2."]);
    expect(events).toEqual(seen);
    handle.update({ className: "mine" });
    await wait(500);
    expect(seen).toHaveLength(1);
  });

  it("typing counts, though nothing is drawn again", async () => {
    const onScreenChange = vi.fn();
    List.mount(el, { data: { title: "M" }, onScreenChange });
    type("name", "Bea");
    await wait(260);
    expect(onScreenChange).toHaveBeenCalledTimes(1);
    expect(onScreenChange.mock.calls[0]![0].edited.name.to).toBe("Bea");
  });

  it("a clock that ticks starts no timer; a change next to it still counts", async () => {
    const onScreenChange = vi.fn();
    List.mount(el, { data: { title: "M" }, onScreenChange });
    const time = h("span", { "data-aui-clock": true }, h("b", null, "0:01")) as HTMLElement;
    el.querySelector(".pick")!.after(time);
    await wait(500);
    time.firstChild!.firstChild!.nodeValue = "0:02"; // the text node itself
    time.firstElementChild!.textContent = "0:03"; // a new text node
    time.title = "3 seconds";
    await wait(0);
    expect(vi.getTimerCount()).toBe(0);
    time.firstElementChild!.textContent = "0:04";
    press(".pick");
    await wait(260);
    expect(onScreenChange).toHaveBeenCalledTimes(1);
  });

  it("removed right after a change: the last state still comes, and nothing after it", async () => {
    const onScreenChange = vi.fn();
    const handle = List.mount(el, { data: { title: "M" }, onScreenChange });
    press(".pick");
    handle.destroy();
    expect(onScreenChange).toHaveBeenCalledTimes(1);
    await wait(1000);
    expect(onScreenChange).toHaveBeenCalledTimes(1);
  });
});

describe("a card left behind on a page that closed", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it("its late timer calls nobody and throws nothing", async () => {
    const onScreenChange = vi.fn(), thrown = vi.fn();
    process.on("uncaughtException", thrown);
    const handle = List.mount(el, { data: { title: "M" }, onScreenChange });
    handle.update({ data: { title: "Other" } });
    await wait(0); // the change is seen, and its timer runs
    vi.spyOn(document, "defaultView", "get").mockReturnValue(null as never);
    vi.stubGlobal("CustomEvent", class {}); // what a test runner leaves behind: no window, and events of another one
    await wait(300);
    process.off("uncaughtException", thrown);
    expect(thrown).not.toHaveBeenCalled();
    expect(onScreenChange).not.toHaveBeenCalled();
  });
});

describe("a card left behind while a test runner closes its page", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("its late timer throws nothing: the window is still there, but no longer shows this page", async () => {
    const thrown = vi.fn();
    process.on("uncaughtException", thrown);
    const handle = List.mount(el, { data: { title: "M" } });
    handle.update({ data: { title: "Other" } });
    await wait(0); // the change is seen, and its timer runs
    vi.stubGlobal("CustomEvent", class {}); // as Vitest with happy-dom leaves it: the window without its page, and events of another one
    vi.stubGlobal("document", undefined);
    await wait(300);
    process.off("uncaughtException", thrown);
    expect(thrown).not.toHaveBeenCalled();
  });
});

describe("a saved answer that isn't simply done", () => {
  it("draws the same card again, with its check", async () => {
    const onCheck = vi.fn(() => ({ status: "failed", message: "It wasn't saved." }) as Outcome);
    const handle = List.mount(el, { data: { title: "M" }, answer: { approved: true, status: "unknown", message: "The line dropped." }, onCheck });
    expect(el.textContent).toContain("The line dropped.");
    expect(handle.screen().phase).toBe("unknown");
    press(".aui-btn--primary");
    await wait(0);
    expect(onCheck).toHaveBeenCalledWith({ approved: true });
    expect(el.querySelector(".go")).toBeTruthy(); // it didn't happen: the card asks again
    handle.update({ className: "x" });
    expect(el.querySelector(".go")).toBeTruthy(); // the same saved answer doesn't bring the old message back
  });

  it("Picker: partly done", () => {
    const answer = { selected: ["a"], labels: ["A"], status: "partial", done: 1, total: 2, failed: [{ id: "b", label: "Bee" }] };
    const handle = Picker.mount(el, { data: fixtures.Picker.default.data, answer } as Parameters<typeof Picker.mount>[1]);
    expect(el.textContent).toContain("1 of 2 done");
    expect(handle.screen().phase).toBe("partial");
  });
});

it("the web component has screen() too, next to its state property", () => {
  customElements.define("aui-list-x", createElementClass(List));
  const tag = document.createElement("aui-list-x") as HTMLElement & { data: Data; screen(): ScreenState | undefined };
  expect(tag.screen()).toBeUndefined();
  tag.data = { title: "M" };
  el.append(tag);
  expect(tag.screen()).toMatchObject({ component: "List", phase: "ready" });
});
