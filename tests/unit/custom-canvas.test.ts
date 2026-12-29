// CustomCanvas and CustomCanvas.Card: the blocks, what the user writes and ticks and when it is shared, the app's data
// coming in meanwhile, the footer's buttons, labels, states, bad data and flow events.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CustomCanvas, validate, type CustomCanvasData, type CustomCanvasProps, type TrackDetail } from "../../src/index.ts";
import { fixtures } from "../../src/components/custom-canvas/fixtures.ts";
import { captureWarnings, click } from "./helpers.ts";

const data = (): CustomCanvasData => structuredClone(fixtures.default);
const q = <T extends Element = HTMLElement>(el: Element, sel: string) => el.querySelector<T>(sel)!;
const block = (el: Element, id: string) => q(el, `.aui-custom__block[data-id="${id}"]`);
const field = <T extends HTMLInputElement | HTMLTextAreaElement = HTMLInputElement>(el: Element, id: string, item?: string) =>
  q<T>(el, `[data-block="${id}"]${item ? `[data-item="${item}"]` : ""}`);
const type = (f: HTMLInputElement | HTMLTextAreaElement, value: string) => { f.value = value; f.dispatchEvent(new Event("input", { bubbles: true })); };
const share = (el: Element) => q(el, ".aui-custom__share").textContent;
const spoken = (el: Element) => q(el, ".aui-custom__live").textContent;
/** The default data with one change. */
const edit = (change: (d: any) => void, from = data()): CustomCanvasData => { const d = structuredClone(from); change(d); return d; };
const settle = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };

function mount(props: Partial<CustomCanvasProps> = {}) {
  const el = document.body.appendChild(document.createElement("div"));
  const onDataChange = vi.fn<NonNullable<CustomCanvasProps["onDataChange"]>>();
  const handle = CustomCanvas.mount(el, { size: "full", locale: "en-US", theme: { motion: "none" }, onDataChange, ...(props.defaultData ? {} : { data: data() }), ...props });
  return { el, handle, onDataChange };
}

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); document.body.replaceChildren(); });

describe("CustomCanvas draws the blocks", () => {
  it("the badge, status, title, subtitle, every kind of block, the footer", () => {
    const { el } = mount();
    expect(q(el, ".aui-custom__eyebrow").textContent).toBe("Migration plan");
    expect(q(el, ".aui-custom__status").textContent).toBe("Draft");
    expect(q(el, ".aui-custom__status").className).toContain("aui-badge--warning");
    expect(q(el, "h2.aui-custom__title").textContent).toBe("Move the EU workspace to Frankfurt");
    expect(q(el, ".aui-custom__subtitle").textContent).toContain("one-hour, read-only window");
    expect([...el.querySelectorAll(".aui-custom__block")].map((b) => b.getAttribute("data-id"))).toEqual(data().blocks.map((b) => b.id));
    expect([...block(el, "facts").querySelectorAll("dt")].map((x) => x.textContent)).toEqual(["From", "To", "Users affected", "Window"]);
    expect(field(el, "facts", "to").value).toBe("Frankfurt (eu-central)");
    expect(field(el, "facts", "window").placeholder).toBe("Not set");
    expect(q(block(el, "facts"), ".aui-custom__hint").textContent).toBe("Pick a low-traffic hour");
    expect(q(block(el, "h-before"), "h3").textContent).toBe("Before the window");
    expect(q(block(el, "steps"), ".aui-custom__progress").textContent).toBe("1 of 4 done");
    expect(q(block(el, "steps"), '[role="progressbar"]').getAttribute("aria-valuenow")).toBe("1");
    expect([...block(el, "steps").querySelectorAll<HTMLInputElement>("input")].map((x) => x.checked)).toEqual([true, false, false, false]);
    expect(q(block(el, "risk"), ".aui-custom__callout").getAttribute("data-tone")).toBe("warning");
    expect(q(block(el, "risk"), "p").textContent).toMatch(/^Warning: Scheduled reports pause/);
    expect(field<HTMLTextAreaElement>(el, "notes").value).toContain("stays readable during the move");
    expect([...el.querySelectorAll(".aui-custom__button")].map((b) => b.textContent)).toEqual(["Export plan", "Mark as ready"]);
    expect(q(el, ".aui-custom__footnote").textContent).toContain("You decide when it's ready");
    expect(share(el)).toBe("The agent sees your changes");
    expect(el.querySelector(".aui-custom__mark")).toBeNull();
  });

  it("what isn't editable is text; a missing value says so; an empty list, no buttons and no footnote draw nothing broken", () => {
    const { el } = mount({ data: { title: "T", blocks: [
      { id: "a", type: "keyValue", items: [{ id: "x", label: "Owner", value: "Dana" }, { id: "y", label: "Due" }] },
      { id: "b", type: "text", text: "One\n\nTwo" }, { id: "c", type: "checklist" }, { id: "d", type: "callout", text: "Hi" },
    ] } });
    expect(el.querySelectorAll("input, textarea, .aui-custom__button, .aui-custom__footnote, .aui-custom__status, .aui-custom__subtitle")).toHaveLength(0);
    expect([...el.querySelectorAll("dd")].map((x) => x.textContent)).toEqual(["Dana", "Not set"]);
    expect(q(el, ".aui-custom__text").textContent).toBe("One\n\nTwo");
    expect(q(block(el, "c"), ".aui-custom__progress").textContent).toBe("0 of 0 done");
    expect(q(el, ".aui-custom__callout").getAttribute("data-tone")).toBe("info");
    expect(q(el, ".aui-custom__eyebrow").textContent).toBe("Canvas");
  });

  it("every field has a name: its row's label, or the heading above it; every id is used once", () => {
    const { el } = mount();
    const name = (f: HTMLElement) => f.getAttribute("aria-label") ?? el.querySelector(`label[for="${f.id}"]`)?.textContent;
    expect(name(field(el, "facts", "window"))).toBe("Window");
    expect(name(field(el, "notes"))).toBe("Notes for the admins");
    expect(q(el, `label[for="${field(el, "steps", "export").id}"]`).textContent).toContain("Export the audit log");
    const other = mount({ data: { title: "T", blocks: [{ id: "t", type: "text", editable: true }] } });
    expect(field(other.el, "t").getAttribute("aria-label")).toBe("Text");
    const ids = [...document.querySelectorAll("[id]")].map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("is a canvas (role other, the agent may edit it) that reports its data; its Card is read-only", () => {
    expect(CustomCanvas.def.kind).toBe("canvas");
    expect(CustomCanvas.def.canvas).toEqual({ role: "other", editable: true });
    expect(CustomCanvas.def.reports).toEqual([{ from: "onDataChange", means: "changed", result: expect.any(String) }]);
    expect(CustomCanvas.Card!.def.kind).toBe("read-only");
    expect(CustomCanvas.Card!.def.reports).toEqual([{ from: "onReady", means: "displayed", result: expect.any(String) }]);
  });
});

describe("what the user changes is shared once, after they stop", () => {
  it("typing: 600 ms after the last key, one onDataChange and one aui-data-change with the same detail", () => {
    const { el, onDataChange } = mount();
    const events: unknown[] = [];
    el.addEventListener("aui-data-change", (e) => events.push((e as CustomEvent).detail));
    const f = field(el, "facts", "window");
    type(f, "Sun");
    vi.advanceTimersByTime(500);
    type(f, "Sunday");
    expect(share(el)).toBe("Sharing…");
    vi.advanceTimersByTime(599);
    expect(onDataChange).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onDataChange).toHaveBeenCalledTimes(1);
    const [detail] = onDataChange.mock.calls[0]!;
    expect(detail).toEqual({ data: edit((d) => { d.blocks[0].items[3].value = "Sunday"; }), reason: "edit" });
    expect(events).toHaveLength(1);
    expect(events[0]).toBe(detail);
    expect(share(el)).toBe("The agent sees your changes");
    vi.advanceTimersByTime(5000);
    expect(onDataChange).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("leaving the field, and removing the canvas, share what is left at once, once", () => {
    const { el, handle, onDataChange } = mount();
    const ta = field<HTMLTextAreaElement>(el, "notes");
    ta.focus();
    type(ta, "One");
    ta.blur();
    expect(onDataChange.mock.calls.map(([x]) => x.data.blocks[5]!.text)).toEqual(["One"]);
    type(ta, "Two");
    const heard: string[] = [];
    el.addEventListener("aui-data-change", (e) => heard.push((e as CustomEvent).detail.data.blocks[5].text));
    handle.destroy();
    expect(onDataChange.mock.calls.map(([x]) => x.data.blocks[5]!.text)).toEqual(["One", "Two"]);
    expect(heard).toEqual(["Two"]);
    expect(vi.getTimerCount()).toBe(0);
    expect(el.childElementCount).toBe(0);
  });

  it("a text put back as it was shares nothing", () => {
    const { el, onDataChange } = mount();
    const ta = field<HTMLTextAreaElement>(el, "notes"), was = ta.value;
    type(ta, "x");
    type(ta, was);
    vi.advanceTimersByTime(600);
    expect(onDataChange).not.toHaveBeenCalled();
    expect(share(el)).toBe("The agent sees your changes");
  });

  it("a tick shows at once, is read out, moves the progress, and is shared with reason check", () => {
    const { el, onDataChange } = mount();
    const box = field(el, "steps", "notify");
    click(box);
    expect(box.checked).toBe(true);
    expect(q(block(el, "steps"), ".aui-custom__progress").textContent).toBe("2 of 4 done");
    expect(box.closest("label")!.hasAttribute("data-done")).toBe(true);
    expect(spoken(el)).toBe("Tell workspace admins about the read-only hour: done. 2 of 4 done.");
    vi.advanceTimersByTime(600);
    expect(onDataChange.mock.calls).toEqual([[{ data: edit((d) => { d.blocks[2].items[1].done = true; }), reason: "check" }]]);
    click(box);
    expect(box.checked).toBe(false);
    expect(spoken(el)).toContain("not done. 1 of 4 done.");
  });

  it("uncontrolled: the canvas keeps the change, and the app's object is not touched", () => {
    const mine = data();
    const { el, handle, onDataChange } = mount({ defaultData: mine });
    type(field(el, "facts", "to"), "Paris");
    vi.advanceTimersByTime(600);
    handle.update({ labels: { shared: "Saved" } });
    expect(field(el, "facts", "to").value).toBe("Paris");
    expect(share(el)).toBe("Saved");
    expect(mine).toEqual(data());
    click(field(el, "steps", "sso"));
    vi.advanceTimersByTime(600);
    expect(onDataChange.mock.calls[1]![0].data).toEqual(edit((d) => { d.blocks[0].items[1].value = "Paris"; d.blocks[2].items[3].done = true; }));
  });

  it("what the app has that the canvas doesn't draw goes back as it came", () => {
    const given = edit((d) => {
      d.owner = "ops"; d.blocks[0].source = 7; d.blocks[0].items[0].ref = "r1";
      d.blocks.splice(1, 0, { id: "odd", type: "map" }); d.blocks[0].items.splice(1, 0, { id: "nolabel" });
    });
    const { el, onDataChange } = mount({ data: given });
    type(field(el, "facts", "from"), "Cork");
    vi.advanceTimersByTime(600);
    expect(onDataChange.mock.calls[0]![0].data).toEqual(edit((d) => { d.blocks[0].items[0].value = "Cork"; }, given));
  });
});

describe("the app's data comes in", () => {
  const agent = (from?: CustomCanvasData) => edit((d) => {
    d.blocks[0].items[3] = { id: "window", label: "Window", value: "Sunday 02:00", hint: "Lowest traffic" };
    d.blocks[2].items.push({ id: "hooks", label: "Point webhooks at Frankfurt" });
  }, from);

  it("changed blocks are marked, the new row too, and read out; the mark goes when the user changes that block", () => {
    const { el, handle, onDataChange } = mount();
    handle.update({ data: agent() });
    expect([...el.querySelectorAll(".aui-custom__block[data-agent]")].map((b) => b.getAttribute("data-id"))).toEqual(["facts", "steps"]);
    expect(q(block(el, "facts"), ".aui-custom__mark").textContent).toBe("Updated by the agent");
    expect(q(el, ".aui-custom__item[data-new] .aui-custom__new").textContent).toBe("New");
    expect(field(el, "facts", "window").value).toBe("Sunday 02:00");
    expect(spoken(el)).toBe("The agent updated 2 sections.");
    click(field(el, "steps", "hooks"));
    expect([...el.querySelectorAll(".aui-custom__mark")]).toHaveLength(1);
    expect(el.querySelector(".aui-custom__new")).toBeNull();
    vi.advanceTimersByTime(600);
    expect(onDataChange).toHaveBeenCalledTimes(1);
  });

  it("the app passing the user's own change back is no change: nothing is marked, nothing is sent", () => {
    const { el, handle, onDataChange } = mount();
    type(field(el, "facts", "to"), "Paris");
    vi.advanceTimersByTime(600);
    handle.update({ data: structuredClone(onDataChange.mock.calls[0]![0].data) });
    handle.update({ data: onDataChange.mock.calls[0]![0].data, labels: {} });
    expect(el.querySelector(".aui-custom__mark")).toBeNull();
    expect(field(el, "facts", "to").value).toBe("Paris");
    vi.advanceTimersByTime(5000);
    expect(onDataChange).toHaveBeenCalledTimes(1);
  });

  it("a redraw with the app's old data (it hasn't taken the change yet) keeps what the user wrote", () => {
    const { el, handle } = mount();
    type(field(el, "facts", "to"), "Par");
    handle.update({ data: data() });
    expect(field(el, "facts", "to").value).toBe("Par");
    vi.advanceTimersByTime(600);
    handle.update({ data: data() });
    expect(field(el, "facts", "to").value).toBe("Par");
  });

  it("while the user types, the field they are in keeps their text and caret; the others take the new data; then theirs is shared on top", () => {
    const { el, handle, onDataChange } = mount();
    const f = field(el, "facts", "window");
    f.focus();
    type(f, "Monday");
    f.setSelectionRange(3, 3);
    handle.update({ data: edit((d) => { d.blocks[0].items[0].value = "Cork"; d.blocks[5].text = "Agent's note"; }, agent()) });
    expect(field(el, "facts", "window")).toBe(f);
    expect(document.activeElement).toBe(f);
    expect([f.value, f.selectionStart]).toEqual(["Monday", 3]);
    expect(field(el, "facts", "from").value).toBe("Cork");
    expect(field<HTMLTextAreaElement>(el, "notes").value).toBe("Agent's note");
    vi.advanceTimersByTime(600);
    expect(onDataChange).toHaveBeenCalledTimes(1);
    const sent = onDataChange.mock.calls[0]![0].data.blocks;
    expect(sent[0]!.items!.map((i) => i.value)).toEqual(["Cork", "Frankfurt (eu-central)", "214 people in 6 teams", "Monday"]);
    expect(sent[2]!.items).toHaveLength(5);
  });

  it("after the user left the field, the app's next text for it wins", () => {
    const { el, handle } = mount();
    const ta = field<HTMLTextAreaElement>(el, "notes");
    ta.focus();
    type(ta, "Mine");
    ta.blur();
    handle.update({ data: edit((d) => { d.blocks[5].text = "Agent's"; }) });
    expect(field(el, "notes").value).toBe("Agent's");
  });

  it("a field the user is in without writing takes the new text, with the caret at the same words", () => {
    const { el, handle } = mount({ data: edit((d) => { d.blocks[5].text = "one two"; }) });
    const ta = field<HTMLTextAreaElement>(el, "notes");
    ta.focus();
    ta.setSelectionRange(7, 7);
    handle.update({ data: edit((d) => { d.blocks[5].text = "zero one two"; }) });
    expect([ta.value, ta.selectionStart]).toEqual(["zero one two", 12]);
    expect(document.activeElement).toBe(ta);
  });

  it("blocks in another order: the user's field keeps the focus, their text and the caret, and nothing is shared early", () => {
    const { el, handle, onDataChange } = mount();
    const ta = field<HTMLTextAreaElement>(el, "notes");
    ta.focus();
    type(ta, "Writing");
    ta.setSelectionRange(2, 4);
    handle.update({ data: edit((d) => { d.blocks.unshift(d.blocks.pop()); }) });
    expect(el.querySelector(".aui-custom__block")!.getAttribute("data-id")).toBe("notes");
    const now = field<HTMLTextAreaElement>(el, "notes");
    expect(document.activeElement).toBe(now);
    expect([now.value, now.selectionStart, now.selectionEnd]).toEqual(["Writing", 2, 4]);
    expect(onDataChange).not.toHaveBeenCalled();
  });

  it("ticks not shared yet stay when the agent changes another row; a row or block it removes goes", () => {
    const { el, handle } = mount();
    click(field(el, "steps", "pause"));
    handle.update({ data: edit((d) => { d.blocks[2].items[0].done = false; d.blocks[2].items.splice(1, 1); d.blocks.splice(4, 1); }) });
    expect([...block(el, "steps").querySelectorAll<HTMLInputElement>("input")].map((x) => x.checked)).toEqual([false, true, false]);
    expect(block(el, "h-notes")).toBeNull();
  });

  it("an app that answers onDataChange with its old data takes the change back, and nothing is marked", () => {
    const { el, handle } = mount({ onDataChange: () => handle.update({ data: data() }) });
    click(field(el, "steps", "pause"));
    vi.advanceTimersByTime(600);
    expect(field(el, "steps", "pause").checked).toBe(false);
    expect(el.querySelector(".aui-custom__mark")).toBeNull();
  });

  it("an app that trims what it gets isn't told forever, and the user's space stays while they are in the field", () => {
    const told = vi.fn();
    const { el, handle } = mount({ onDataChange: ({ data: d }) => { told(); handle.update({ data: edit((x) => { x.blocks[5].text = x.blocks[5].text.trim(); }, d) }); } });
    const ta = field<HTMLTextAreaElement>(el, "notes");
    ta.focus();
    type(ta, "Trim me ");
    vi.advanceTimersByTime(10_000);
    expect(told).toHaveBeenCalledTimes(1);
    expect(ta.value).toBe("Trim me ");
  });

  it("the first data after loading isn't an update", () => {
    const { el, handle } = mount({ data: { title: "Plan", blocks: [] }, state: "loading" });
    handle.update({ data: data(), state: "ready" });
    expect(el.querySelector(".aui-custom__mark")).toBeNull();
    handle.update({ data: edit((d) => { d.blocks[1].text = "Before"; }) });
    expect(el.querySelectorAll(".aui-custom__mark")).toHaveLength(1);
  });
});

describe("the footer's buttons", () => {
  it("share first, then onAction once with the id and the data the user sees; what it resolves with is drawn and shared", async () => {
    let done!: (patch: Partial<CustomCanvasData>) => void;
    const onAction = vi.fn<NonNullable<CustomCanvasProps["onAction"]>>(() => new Promise<Partial<CustomCanvasData>>((r) => { done = r; }));
    const { el, onDataChange } = mount({ defaultData: data(), onAction });
    type(field(el, "facts", "window"), "Sunday");
    const ready = el.querySelectorAll<HTMLButtonElement>(".aui-custom__button")[1]!;
    ready.focus();
    click(ready);
    click(ready);
    expect(onDataChange).toHaveBeenCalledTimes(1);
    expect(onAction.mock.calls).toEqual([[{ id: "ready", data: edit((d) => { d.blocks[0].items[3].value = "Sunday"; }) }]]);
    expect(ready.getAttribute("aria-busy")).toBe("true");
    expect(document.activeElement).toBe(ready);
    done({ status: { label: "Ready", tone: "success" }, buttons: [{ id: "export", label: "Export plan" }], footnote: "Marked as ready." });
    await settle();
    expect(q(el, ".aui-custom__status").textContent).toBe("Ready");
    expect([...el.querySelectorAll(".aui-custom__button")].map((b) => b.textContent)).toEqual(["Export plan"]);
    expect(spoken(el)).toBe("Mark as ready: done.");
    expect(el.querySelector(".aui-custom__mark")).toBeNull();
    expect(onDataChange).toHaveBeenCalledTimes(2);
    expect(onDataChange.mock.calls[1]![0]).toMatchObject({ reason: "action", data: { status: { label: "Ready" }, footnote: "Marked as ready." } });
    expect(field(el, "facts", "window").value).toBe("Sunday");
  });

  it("a failure shows why, keeps everything, and the button works again; the next press clears it", async () => {
    let fail = true;
    const { el } = mount({ onAction: async () => { if (fail) throw new Error("The export service is down."); } });
    const b = q<HTMLButtonElement>(el, ".aui-custom__button");
    expect(q(el, ".aui-custom__error").hidden).toBe(true);
    click(b);
    await settle();
    expect(q(el, ".aui-custom__error").textContent).toBe("The export service is down.");
    expect(q(el, ".aui-custom__error").getAttribute("role")).toBe("alert");
    expect(b.getAttribute("aria-busy")).toBeNull();
    fail = false;
    click(b);
    expect(q(el, ".aui-custom__error").hidden).toBe(true);
    await settle();
    const bare = mount({ onAction: () => { throw undefined; } });
    click(q(bare.el, ".aui-custom__button"));
    await settle();
    expect(q(bare.el, ".aui-custom__error").textContent).toBe("Export plan didn't work. Nothing changed. Try again.");
  });

  it("fires aui-action with the same detail; an answer after the canvas is gone does nothing", async () => {
    let done!: () => void;
    const { el, handle, onDataChange } = mount({ onAction: () => new Promise((r) => { done = () => r({ title: "Late" }); }) });
    const heard: unknown[] = [];
    el.addEventListener("aui-action", (e) => heard.push((e as CustomEvent).detail));
    click(q(el, ".aui-custom__button"));
    expect(heard).toEqual([{ id: "export", data: data() }]);
    handle.destroy();
    done();
    await settle();
    expect(onDataChange).not.toHaveBeenCalled();
  });
});

describe("CustomCanvas.Card, and a canvas with no room", () => {
  it("the Card: the steps done, else its status; nothing to edit", () => {
    const el = document.body.appendChild(document.createElement("div")), line = () => q(el, ".aui-canvas-card__line").textContent;
    const handle = CustomCanvas.Card.mount(el, { data: data(), locale: "en-US" });
    expect([q(el, "h3").textContent, line()]).toEqual(["Move the EU workspace to Frankfurt", "1 of 4 steps done"]);
    expect(el.querySelectorAll("input, textarea, button")).toHaveLength(0);
    handle.update({ data: edit((d) => { d.blocks = d.blocks.filter((b: any) => b.type !== "checklist"); }) });
    expect(line()).toBe("Draft");
  });

  it("what the user wrote stays while there is no room", () => {
    const { el, handle } = mount();
    type(field(el, "facts", "window"), "Sunday");
    handle.update({ size: "compact" });
    expect(el.querySelector("input")).toBeNull();
    handle.update({ size: "full" });
    expect(field(el, "facts", "window").value).toBe("Sunday");
  });
});

describe("labels, classNames, locale, states", () => {
  it("every word is a label, numbers are in the locale, and the app's classes land on the parts", () => {
    const { el } = mount({
      locale: "ar-EG", classNames: { root: "my-root", block: "my-block", button: "my-button" },
      labels: { progress: (a: string, b: string) => `${a}/${b}`, notSet: "Fehlt", shared: "Geteilt", warning: "Achtung: ", progressBar: "Fortschritt" },
    });
    expect(q(el, ".aui-custom__progress").textContent).toBe("١/٤");
    expect(field(el, "facts", "window").placeholder).toBe("Fehlt");
    expect(share(el)).toBe("Geteilt");
    expect(q(el, ".aui-custom__callout p").textContent).toMatch(/^Achtung: /);
    expect(q(el, '[role="progressbar"]').getAttribute("aria-label")).toBe("Fortschritt");
    expect(el.querySelector(".aui.my-root")).not.toBeNull();
    expect(el.querySelectorAll(".aui-custom__block.my-block")).toHaveLength(6);
    expect(el.querySelectorAll(".aui-custom__button.my-button")).toHaveLength(2);
  });

  it("loading has the canvas's shape and the title when it is known; empty and error fill the panel; an error also says so where there is no room", () => {
    const { el, handle } = mount({ data: { title: "Region plan", blocks: [] }, state: "loading" });
    expect(q(el, "[role=status][aria-busy]").textContent).toContain("Loading…");
    expect(q(el, "h2").textContent).toBe("Region plan");
    expect(el.querySelectorAll(".aui-bone").length).toBeGreaterThan(10);
    const onClick = vi.fn();
    handle.update({ state: { kind: "empty", title: "Nothing to move", action: { label: "Choose a workspace", onClick } } });
    expect(q(el, ".aui-empty__title").textContent).toBe("Nothing to move");
    click(q(el, ".aui-empty button"));
    expect(onClick).toHaveBeenCalledTimes(1);
    handle.update({ state: { kind: "error", text: "The settings didn't load." }, onRetry: vi.fn() });
    expect(q(el, "[role=alert]").textContent).toContain("The settings didn't load.");
    expect(q(el, ".aui-error__retry")).not.toBeNull();
    handle.update({ size: "compact" });
    expect(q(el, ".aui-card").textContent).toContain("The settings didn't load.");
  });
});

describe("bad data", () => {
  it("what can't be drawn is skipped, lists are cut, text stays text, and it says what is wrong", async () => {
    const bad = {
      title: 5, status: { label: {} }, buttons: [{ id: "x" }, ...Array.from({ length: 9 }, (_, i) => ({ id: `b${i}`, label: `B${i}` }))],
      blocks: [
        null, "x", { id: "a", type: "map" }, { type: "heading", text: "<b>No id</b>" }, { id: "h", type: "heading" },
        { id: "dup", type: "text", text: "1" }, { id: "dup", type: "text", text: "2" },
        { id: "k", type: "keyValue", items: [{ id: "n", label: "N", value: 214 }, { label: "No id", value: {} }, { id: "z" }, null] },
        { id: "c", type: "callout", text: "Hi", tone: "loud" },
        ...Array.from({ length: 60 }, (_, i) => ({ id: `t${i}`, type: "text", text: `T${i}` })),
      ],
    };
    let el!: HTMLElement;
    const warnings = await captureWarnings(() => { ({ el } = mount({ data: bad as never })); });
    expect(warnings.join("\n")).toContain("data.blocks");
    expect(validate("CustomCanvas", bad).map((i) => i.path)).toEqual(expect.arrayContaining(["data.title", "data.blocks[0]", "data.blocks[2].type", "data.blocks[3].id", "data.buttons"]));
    expect(q(el, "h3").textContent).toBe("<b>No id</b>");
    expect([...el.querySelectorAll(".aui-custom__text")].slice(0, 2).map((x) => x.textContent)).toEqual(["1", "2"]);
    expect([...el.querySelectorAll("dd")].map((x) => x.textContent)).toEqual(["214", "Not set"]);
    expect(q(el, ".aui-custom__callout").getAttribute("data-tone")).toBe("info");
    expect(el.querySelectorAll(".aui-custom__button")).toHaveLength(3);
    expect(el.querySelector(".aui-custom__status")).toBeNull();
    expect(q(el, ".aui").getAttribute("data-state")).toBe("ready");
  });
});

describe("flow events", () => {
  it("shown, edited once per block with no text, action_clicked, action_failed, left", async () => {
    const log: TrackDetail[] = [];
    const { el, handle } = mount({ onTrack: (d) => { log.push(d); }, onAction: async ({ id }) => { if (id === "export") throw new Error("secret reason"); } });
    await settle();
    type(field(el, "facts", "window"), "Very private");
    type(field(el, "facts", "to"), "x");
    click(field(el, "steps", "sso"));
    const [a, b] = el.querySelectorAll(".aui-custom__button");
    click(a);
    await settle();
    click(b);
    await settle();
    handle.destroy();
    expect(log.map((d) => [d.event, d.step])).toEqual([
      ["shown", undefined], ["edited", "facts"], ["edited", "steps"], ["action_clicked", "export"], ["action_failed", "export"], ["action_clicked", "ready"], ["left", undefined],
    ]);
    expect(JSON.stringify(log)).not.toMatch(/private|secret/);
    expect(log.every((d) => d.surface === "canvas" && d.component === "CustomCanvas")).toBe(true);
  });
});

describe("a table", () => {
  const plans = { id: "t", type: "table", rows: [["Plan", "Price"], ["Pro", 20], ["Team"]] };
  const canvas = (...blocks: object[]) => ({ title: "T", blocks } as unknown as CustomCanvasData);
  const cells = (el: Element) => [...el.querySelectorAll("tr")].map((tr) => [...tr.children].map((x) => x.querySelector("input")?.value ?? x.textContent));

  it("has a header row, its name from the heading above it, and even rows; without rows it isn't there", () => {
    const { el } = mount({ data: canvas({ id: "h", type: "heading", text: "Plans" }, plans, { id: "none", type: "table", rows: [] }) });
    expect(cells(el)).toEqual([["Plan", "Price"], ["Pro", "20"], ["Team", ""]]);
    expect([el.querySelectorAll("th[scope=col]").length, el.querySelectorAll("table").length, q(el, "table").getAttribute("aria-label")]).toEqual([2, 1, "Plans"]);
    expect(el.querySelector("table input")).toBeNull();
    const plain = mount({ data: canvas({ ...plans, header: false }) }).el;
    expect([plain.querySelectorAll("th").length, q(plain, "table").getAttribute("aria-label")]).toEqual([0, "Table"]);
  });

  it("editable: each cell under the header is a field, shared with the rest of the data as it came, and the agent is told which", () => {
    const { el, handle, onDataChange } = mount({ defaultData: canvas({ ...plans, editable: true, rows: [...plans.rows, ...Array.from({ length: 100 }, (_, i) => [`r${i}`, ""])] }) });
    const price = field(el, "t", "1:1");
    expect([price.getAttribute("aria-label"), el.querySelectorAll("table input").length]).toEqual(["Price, row 2", 198]);
    price.focus();
    type(price, "25");
    vi.advanceTimersByTime(700);
    const sent = onDataChange.mock.calls.at(-1)![0].data;
    expect([sent.blocks[0]!.rows!.length, sent.blocks[0]!.rows![1], sent.blocks[0]!.rows![102]]).toEqual([103, ["Pro", "25"], ["r99", ""]]);
    expect(validate("CustomCanvas", canvas(plans))).not.toEqual([]); // a number is shown, and the schema asks for text
    expect(handle.screen().edited).toEqual({ "t.2:2": { from: "20", to: "25" } });
  });

  it("what the agent changes in another cell comes in beside what the user is writing; a table of another size replaces it", () => {
    const rows = [["Plan", "Price"], ["Pro", "20"], ["Team", "40"]], one = { id: "t", type: "table", editable: true, rows };
    const { el, handle } = mount({ data: canvas(one) });
    field(el, "t", "1:1").focus();
    type(field(el, "t", "1:1"), "25");
    handle.update({ data: canvas({ ...one, rows: [rows[0], ["Pro", "20"], ["Team", "44"]] }) });
    expect(cells(el)).toEqual([["Plan", "Price"], ["Pro", "25"], ["Team", "44"]]);
    handle.update({ data: canvas({ ...one, rows: [["Plan"], ["Free"]] }) });
    expect(cells(el)).toEqual([["Plan"], ["Free"]]);
  });
});
