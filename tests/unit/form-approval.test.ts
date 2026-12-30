// FormApproval, the input card with a drafted record: what it draws, the marks on drafted fields, the checks, what it
// reports (submit / cancel), and that nothing the user typed is ever lost (a failed save, an update, a surface switch).
import { afterEach, describe, expect, it, vi } from "vitest";
import { FormApproval, validate, type FormApprovalData, type FormApprovalProps } from "../../src/index.ts";
import { fixtures } from "../../src/components/form-approval/fixtures.ts";
import { captureWarnings, click, tick } from "./helpers.ts";

const data = (): FormApprovalData => structuredClone(fixtures.default);
/** The example with its one empty required field filled in: ready to save. */
const full = (): FormApprovalData => { const d = data(); d.fields.find((f) => f.id === "close")!.value = "2026-11-30"; return d; };
const VALUES = {
  name: "Acme Logistics: fleet expansion", amount: 48000, stage: "proposal", close: "2026-11-30", owner: "me", contact: "dana@acme.example",
  next: "Send revised pricing for 40 extra vehicles by Friday. Dana loops in procurement.",
};

type Control = HTMLInputElement & HTMLSelectElement & HTMLTextAreaElement;
function mount(props: Partial<FormApprovalProps> = {}) {
  const el = document.body.appendChild(document.createElement("div"));
  const events: [string, unknown][] = [];
  for (const n of ["submit", "cancel", "ready", "track"]) el.addEventListener(`aui-${n}`, (e) => events.push([n, (e as CustomEvent).detail]));
  const handle = FormApproval.mount(el, { data: data(), theme: { motion: "none" }, locale: "en-US", ...props });
  const q = <T extends Element = HTMLElement>(sel: string) => el.querySelector<T>(sel)!;
  const field = (id: string) => q(`[data-field="${id}"]`);
  const control = (id: string) => field(id).querySelector<Control>("input, select, textarea")!;
  return {
    el, handle, events, q, field, control,
    all: (sel: string) => [...el.querySelectorAll<HTMLElement>(sel)],
    type(id: string, value: string) { const c = control(id); c.value = value; c.dispatchEvent(new Event("input", { bubbles: true })); },
    error: (id: string) => field(id).querySelector(".aui-form__fieldError")?.textContent ?? null,
    mark: (id: string) => field(id).querySelector<HTMLElement>(".aui-form__mark"),
    submit: () => click(q(".aui-form__submit")),
    cancel: () => click(q(".aui-form__cancel")),
    phase: () => q(".aui-form__card")?.getAttribute("data-phase"),
  };
}
function deferred<T = void>() {
  let resolve!: (v: T) => void, reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
}
afterEach(() => { document.body.innerHTML = ""; });

describe("FormApproval: what it draws", () => {
  it("the title, subtitle, Drafted badge, note, a labelled control of the right kind per field, and the two buttons", () => {
    const c = mount();
    expect(c.q(".aui-form__title").textContent).toBe("New deal");
    expect(c.q(".aui-form__subtitle").textContent).toBe("Acme Logistics · from today's call");
    expect(c.q(".aui-form__badge").textContent).toBe("Drafted");
    expect(c.q(".aui-form__badge").title).toBe("5 fields filled in by the agent");
    expect(c.q(".aui-form__note").textContent).toContain("I drafted this from your call notes.");
    expect(c.all("[data-field]").map((f) => f.getAttribute("data-field"))).toEqual(["name", "amount", "stage", "close", "owner", "contact", "next"]);
    for (const f of c.all("[data-field]")) {
      const input = f.querySelector<HTMLElement>("input, select, textarea")!;
      expect(f.querySelector("label")!.getAttribute("for")).toBe(input.id);
      expect(input.getAttribute("name")).toBe(f.getAttribute("data-field"));
    }
    expect(c.control("amount").type).toBe("number");
    expect(c.control("amount").getAttribute("inputmode")).toBe("decimal");
    expect(c.control("amount").step).toBe("any");
    expect(c.field("amount").querySelector(".aui-affix__text")!.textContent).toBe("$");
    expect(c.control("close").type).toBe("date");
    expect(c.control("contact").type).toBe("email");
    expect(c.control("stage").tagName).toBe("SELECT");
    expect([...c.control("stage").options].map((o) => o.textContent)).toEqual(["Choose…", "Discovery", "Proposal", "Negotiation", "Closed won"]);
    expect(c.control("stage").value).toBe("proposal");
    expect(c.control("next").tagName).toBe("TEXTAREA");
    expect(c.control("next").getAttribute("rows")).toBe("2");
    expect(c.control("next").value).toBe(VALUES.next);
    expect(c.field("close").querySelector(".aui-field__hint")!.textContent).toBe("Not mentioned on the call");
    expect(c.control("close").getAttribute("aria-describedby")).toContain(c.field("close").querySelector(".aui-field__hint")!.id);
    expect(c.field("name").querySelector(".aui-field__req")!.textContent).toBe(" *");
    expect(c.all(".aui-field--wide").map((f) => f.getAttribute("data-field"))).toEqual(["name", "contact", "next"]); // a textarea always is
    expect(c.q(".aui-form__hint").textContent).toBe("Nothing is saved until you approve.");
    expect(c.q(".aui-form__cancel").textContent).toBe("Cancel");
    expect(c.q(".aui-form__submit").textContent).toBe("Create deal");
  });

  it("no badge, no note and no mark when the agent filled nothing in; the default words", () => {
    const c = mount({ data: { title: "New contact", fields: [{ id: "a", label: "Name" }] } });
    expect(c.q(".aui-form__badge")).toBeNull();
    expect(c.q(".aui-form__note")).toBeNull();
    expect(c.q(".aui-form__mark")).toBeNull();
    expect(c.q(".aui-form__submit").textContent).toBe("Save");
  });

  it("options can be plain texts", () => {
    const c = mount({ data: { title: "T", fields: [{ id: "a", label: "Size", type: "select", options: ["S", "M"], value: "M" }] } });
    expect(c.control("a").value).toBe("M");
  });
});

describe("FormApproval: drafted fields are marked until the user edits them", () => {
  it("Suggested, then Edited with the agent's value; back to the agent's value is Suggested again", () => {
    const c = mount();
    expect(c.mark("name")!.textContent).toBe("Suggested");
    expect(c.mark("name")!.title).toBe("Filled in by the agent. Check it.");
    expect(c.field("name").classList.contains("aui-field--ai")).toBe(true);
    expect(c.mark("close")).toBeNull();
    c.type("name", "Acme: 40 vehicles");
    expect(c.mark("name")!.textContent).toBe("Edited");
    expect(c.mark("name")!.title).toBe("The agent suggested: Acme Logistics: fleet expansion");
    expect(c.field("name").classList.contains("aui-field--ai")).toBe(false);
    c.type("name", VALUES.name);
    expect(c.mark("name")!.textContent).toBe("Suggested");
  });

  it("a choice names its option, not its value", () => {
    const c = mount();
    c.type("stage", "won");
    expect(c.mark("stage")!.title).toBe("The agent suggested: Proposal");
  });
});

describe("FormApproval: the checks", () => {
  it("submit with a required field empty: its message, the focus on it, nothing reported; the message goes as the user fixes it", () => {
    const onSubmit = vi.fn();
    const c = mount({ onSubmit });
    c.submit();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(c.error("close")).toBe("Close date is required");
    expect(c.control("close").getAttribute("aria-invalid")).toBe("true");
    expect(c.control("close").getAttribute("aria-describedby")).toContain(c.field("close").querySelector(".aui-form__fieldError")!.id);
    expect(document.activeElement).toBe(c.control("close"));
    expect(c.error("name")).toBeNull();
    c.type("close", "2026-11-30");
    expect(c.error("close")).toBeNull();
    expect(c.control("close").hasAttribute("aria-invalid")).toBe(false);
    c.type("close", ""); // gone once fixed: the next submit looks again
    expect(c.error("close")).toBeNull();
    c.submit();
    expect(c.error("close")).toBe("Close date is required");
  });

  it("email and number; a choice that isn't offered counts as none; the first field with a problem takes the focus", () => {
    const c = mount({ data: { title: "T", fields: [
      { id: "ok", label: "Fine", value: "x" },
      { id: "mail", label: "Email", type: "email", value: "dana@" },
      { id: "n", label: "Count", type: "number" },
      { id: "s", label: "Size", type: "select", options: ["S"], value: "XL", required: true },
    ] } });
    Object.defineProperty(c.control("n"), "validity", { value: { badInput: true } }); // "-" typed: the browser hands over ""
    c.type("n", "");
    c.submit();
    expect(c.error("mail")).toBe("Enter a valid email");
    expect(c.error("n")).toBe("Enter a number");
    expect(c.error("s")).toBe("Size is required");
    expect(document.activeElement).toBe(c.control("mail"));
  });

  it("an empty optional field is fine, and spaces don't fill a required one", () => {
    const onSubmit = vi.fn();
    const c = mount({ onSubmit, data: { title: "T", fields: [{ id: "a", label: "Name", required: true, value: "  " }, { id: "b", label: "Email", type: "email" }] } });
    c.submit();
    expect(c.error("a")).toBe("Name is required");
    expect(c.error("b")).toBeNull();
    c.type("a", " Dana ");
    c.submit();
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ approved: true, values: { a: "Dana", b: "" } });
  });
});

describe("FormApproval: approve", () => {
  it("onSubmit once with { approved, values } (numbers as numbers), aui-submit with the same detail, then the receipt", async () => {
    const onSubmit = vi.fn();
    const c = mount({ data: full(), onSubmit });
    c.submit();
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ approved: true, values: VALUES });
    const told = c.events.filter(([n]) => n === "submit");
    expect(told).toHaveLength(1);
    expect(told[0]![1]).toBe(onSubmit.mock.calls[0]![0]);
    await tick();
    expect(c.phase()).toBe("done");
    expect(c.q("[role=status]").textContent).toContain("Deal created");
    const line = `${VALUES.name} · $48,000 · Proposal · Nov 30, 2026`;
    expect(c.q(".aui-form__receipt").textContent).toBe(line);
    expect(c.q(".aui-form__receipt").hasAttribute("title"), "all of it shows, so no title repeats it").toBe(false);
    expect(c.q("a.aui-form__link").getAttribute("href")).toBe("/deals/D-1042");
    expect(c.q("a.aui-form__link").textContent).toBe("Open deal");
    expect(c.all("button, input, select, textarea")).toHaveLength(0);
  });

  it("the receipt's defaults: Saved, the values of the first three fields (Just now without any); { url } links it", async () => {
    const d: FormApprovalData = { title: "T", fields: ["A", "B", "C", "D"].map((x) => ({ id: x, label: x, value: x === "B" ? "" : x })) };
    const c = mount({ data: d, onSubmit: async () => ({ url: "/r/1" }) });
    c.submit();
    await tick();
    expect(c.q(".aui-form__title").textContent).toBe("Saved");
    expect(c.q(".aui-form__receipt").textContent).toBe("A · C");
    const none = mount({ data: { title: "T", fields: [{ id: "a", label: "A" }] } });
    none.submit();
    await tick();
    expect(none.q(".aui-form__receipt").textContent).toBe("Just now");
    expect(c.q("a.aui-form__link").getAttribute("href")).toBe("/r/1");
    expect(c.q("a.aui-form__link").textContent).toBe("Open");
  });

  it("a Promise keeps it busy: every control off, the busy words; a double-click submits once; an update keeps it busy", async () => {
    const d = deferred();
    const onSubmit = vi.fn(() => d.promise);
    const c = mount({ data: full(), onSubmit });
    const go = c.q<HTMLButtonElement>(".aui-form__submit");
    click(go);
    click(go);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(go.textContent).toBe("Creating…");
    expect(c.all("button, input, select, textarea").every((x) => (x as HTMLInputElement).disabled)).toBe(true);
    expect(c.q("section").getAttribute("aria-busy")).toBe("true");
    c.cancel();
    c.handle.update({ labels: { cancel: "Back" } });
    expect(c.phase()).toBe("busy");
    d.resolve();
    await tick();
    expect(c.phase()).toBe("done");
    expect(c.events.filter(([n]) => n === "cancel")).toEqual([]);
  });

  it("a save that fails: the message, every answer kept, and the next press saves", async () => {
    const onSubmit = vi.fn().mockRejectedValueOnce(new Error("A deal with this name exists.")).mockResolvedValueOnce(undefined);
    const c = mount({ data: full(), onSubmit });
    c.type("name", "Acme: 40 vehicles");
    c.type("next", "Call Dana");
    c.submit();
    await tick();
    expect(c.q(".aui-form__error").getAttribute("role")).toBe("alert");
    expect(c.q(".aui-form__error").textContent).toBe("A deal with this name exists.");
    expect([c.control("name").value, c.control("next").value]).toEqual(["Acme: 40 vehicles", "Call Dana"]);
    expect(c.control("name").disabled).toBe(false);
    expect(c.mark("name")!.textContent).toBe("Edited");
    c.submit();
    expect(c.q<HTMLElement>(".aui-form__error").hidden).toBe(true);
    await tick();
    expect(onSubmit).toHaveBeenLastCalledWith({ approved: true, values: { ...VALUES, name: "Acme: 40 vehicles", next: "Call Dana" } });
    expect(c.phase()).toBe("done");
  });

  it("a throw without a message shows the default words", async () => {
    const c = mount({ data: full(), onSubmit: () => { throw new Error(""); } });
    c.submit();
    await tick();
    expect(c.q(".aui-form__error").textContent).toBe("Couldn't save. Try again.");
  });

  it("Enter in a one-line field saves, like the button; not in a textarea, not while an input method is composing, not held down", () => {
    const onSubmit = vi.fn(() => new Promise<void>(() => {}));
    const c = mount({ data: full(), onSubmit });
    const enter = (id: string, more = {}) => c.control(id).dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, ...more }));
    enter("next");
    enter("stage");
    enter("name", { isComposing: true });
    enter("name", { repeat: true });
    expect(onSubmit).not.toHaveBeenCalled();
    enter("name");
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("the second click of a double-click that lands on the receipt's link isn't followed", () => {
    const c = mount({ data: full(), onSubmit: () => {} });
    c.submit();
    const second = new MouseEvent("click", { bubbles: true, cancelable: true, detail: 2 });
    c.q("a.aui-form__link").dispatchEvent(second);
    expect(second.defaultPrevented).toBe(true);
  });
});

describe("FormApproval: cancel", () => {
  it("onCancel once, aui-cancel, the cancelled line; nothing after", async () => {
    const onCancel = vi.fn(), onSubmit = vi.fn();
    const c = mount({ onCancel, onSubmit });
    const btn = c.q(".aui-form__cancel");
    click(btn);
    click(btn);
    await tick();
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(c.events.filter(([n]) => n === "cancel")).toHaveLength(1);
    expect(c.el.textContent).toBe("Cancelled. Nothing was saved.");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("a slow or failing onCancel keeps the card, and the answers", async () => {
    const d = deferred();
    const c = mount({ onCancel: () => d.promise });
    c.type("name", "Mine");
    c.cancel();
    expect(c.phase()).toBe("cancelling");
    d.reject(new Error("Offline"));
    await tick();
    expect(c.q(".aui-form__error").textContent).toBe("Offline");
    expect(c.control("name").value).toBe("Mine");
  });

  it("the error state has Cancel too, so a waiting agent moves on", async () => {
    const onCancel = vi.fn();
    const c = mount({ onCancel, state: { kind: "error", text: "x" } });
    expect(c.q(".aui-form__submit")).toBeNull();
    c.cancel();
    await tick();
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(c.q(".aui-form__cancelled")).not.toBeNull();
  });
});

describe("FormApproval: what the user typed is never lost", () => {
  it("an update from the app: fields the user touched keep their text, the others take the new value", () => {
    const c = mount();
    c.type("name", "Mine");
    const next = data();
    next.fields[0]!.value = "The agent's second idea";
    next.fields[1]!.value = 52000;
    next.fields.push({ id: "extra", label: "Extra", value: "new" });
    c.handle.update({ data: next });
    expect(c.control("name").value).toBe("Mine");
    expect(c.mark("name")!.title).toBe("The agent suggested: The agent's second idea");
    expect(c.control("amount").value).toBe("52000");
    expect(c.mark("amount")!.textContent).toBe("Suggested");
    expect(c.control("extra").value).toBe("new");
  });

  it("the same node stays through a redraw (the caret and the focus with it), also when fields are added or reordered", () => {
    const c = mount();
    const input = c.control("name");
    input.focus();
    c.type("name", "Mine");
    input.setSelectionRange(2, 2);
    const next = data();
    next.fields.unshift({ id: "first", label: "First" });
    c.handle.update({ data: next });
    c.handle.update({ size: "compact" });
    expect(c.control("name")).toBe(input);
    expect(document.activeElement).toBe(input);
    expect([input.value, input.selectionStart]).toEqual(["Mine", 2]);
    c.handle.update({ size: "full" });
    expect(c.control("name").value).toBe("Mine");
  });

  it("loading and back, and a field that goes and comes back", () => {
    const c = mount();
    c.type("name", "Mine");
    c.type("stage", "won");
    c.handle.update({ state: "loading" });
    expect(c.q("input")).toBeNull();
    c.handle.update({ state: "ready" });
    expect([c.control("name").value, c.control("stage").value]).toEqual(["Mine", "won"]);
    c.handle.update({ data: { ...data(), fields: data().fields.slice(1) } });
    c.handle.update({ data: data() });
    expect(c.control("name").value).toBe("Mine");
  });

  it("a half-typed number (the browser hands over nothing) is left alone by a redraw and by an update", () => {
    const c = mount({ data: { title: "T", fields: [{ id: "n", label: "N", type: "number" }] } });
    const n = c.control("n");
    const set = vi.fn();
    Object.defineProperty(n, "validity", { value: { badInput: true } });
    Object.defineProperty(n, "value", { get: () => "", set });
    n.dispatchEvent(new Event("input", { bubbles: true }));
    c.handle.update({ data: { title: "T", fields: [{ id: "n", label: "N", type: "number", value: 5 }] } });
    expect(set).not.toHaveBeenCalled();
  });
});

describe("FormApproval: answer (a saved result)", () => {
  it("approved: the receipt with its values; no button, no callback, no event", async () => {
    const onSubmit = vi.fn(), onReady = vi.fn();
    const c = mount({ onSubmit, onReady, answer: { approved: true, values: { name: "Saved name", amount: 10, stage: "won", close: "" } } });
    expect(c.phase()).toBe("done");
    expect(c.q(".aui-form__receipt").textContent).toBe("Saved name · $10 · Closed won");
    expect(c.all("button, input")).toHaveLength(0);
    await tick();
    c.handle.destroy();
    expect([c.events, onSubmit.mock.calls, onReady.mock.calls]).toEqual([[], [], []]);
  });

  it("not approved: the cancelled line; it wins over state and over a save on its way; without it the card asks again", async () => {
    const d = deferred();
    const c = mount({ data: full(), onSubmit: () => d.promise });
    c.submit();
    c.handle.update({ answer: { approved: false }, state: "loading" });
    expect(c.el.textContent).toBe("Cancelled. Nothing was saved.");
    d.resolve();
    await tick();
    expect(c.phase()).toBe("cancelled");
    const again = mount({ answer: { approved: true } });
    expect(again.q(".aui-form__receipt").textContent).toBe("Added to your pipeline · just now"); // no values saved: none shown
    again.handle.update({ answer: undefined });
    expect(again.phase()).toBe("idle");
    const plain = mount({ data: { title: "T", fields: [] }, answer: { approved: true } });
    expect(plain.el.textContent).toBe("Saved"); // not "Just now": it may be long ago
  });

  it("a wrong answer: one development warning, and the card asks", async () => {
    let c!: ReturnType<typeof mount>;
    const warnings = await captureWarnings(() => { c = mount({ answer: "yes" as never }); c.handle.update({ labels: {} }); });
    expect(warnings).toEqual(["[agentic-ui] FormApproval: answer is not { approved: boolean, values }, so the card asks again."]);
    expect(c.phase()).toBe("idle");
  });
});

describe("FormApproval: flow events", () => {
  const log = (c: ReturnType<typeof mount>) => c.events.filter(([n]) => n === "track").map(([, d]) => d as { event: string; outcome?: string; values?: Record<string, unknown> });
  it("shown, submitted with the values (never one marked sensitive), failed without the reason, submitted again", async () => {
    const d = full();
    Object.assign(d.fields.find((f) => f.id === "contact")!, { sensitive: true });
    const c = mount({ data: d, onSubmit: vi.fn().mockRejectedValueOnce(new Error("secret reason")).mockResolvedValueOnce(undefined) });
    await tick();
    expect(c.control("contact").hasAttribute("data-sensitive")).toBe(true);
    c.submit();
    await tick();
    c.submit();
    await tick();
    const { contact: _, ...rest } = VALUES;
    expect(log(c).map((x) => [x.event, x.outcome, x.values])).toEqual([
      ["shown", undefined, undefined], ["submitted", "submitted", rest], ["failed", undefined, undefined], ["submitted", "submitted", rest],
    ]);
    expect(JSON.stringify(log(c))).not.toMatch(/secret reason|dana@acme/);
  });

  it("cancelled", async () => {
    const c = mount();
    await tick();
    c.cancel();
    expect(log(c).map((x) => x.event)).toEqual(["shown", "cancelled"]);
  });
});

describe("FormApproval: labels, classNames, states, bad data", () => {
  it("every word can be changed, with functions too; the user's classes land on the parts", () => {
    const d = data();
    delete d.submitLabel;
    const c = mount({ data: d, classNames: { submit: "my-go", input: "my-input", field: "my-field" }, labels: {
      drafted: "Borrador", suggested: "Sugerido", save: "Guardar", cancel: "Cancelar", approveHint: "Nada se guarda aún.", choose: "Elige…",
      required: (p: { field: string }) => `Falta ${p.field}`, draftedTitle: (p: { count: string }) => `${p.count} campos`,
    } });
    expect(c.q(".aui-form__badge").textContent).toBe("Borrador");
    expect(c.q(".aui-form__badge").title).toBe("5 campos");
    expect(c.mark("name")!.textContent).toBe("Sugerido");
    expect(c.q(".aui-form__submit.my-go").textContent).toBe("Guardar");
    expect(c.all(".my-field")).toHaveLength(7);
    expect(c.all(".my-input")).toHaveLength(7);
    expect(c.control("stage").options[0]!.textContent).toBe("Elige…");
    c.submit();
    expect(c.error("close")).toBe("Falta Close date");
  });

  it("loading: the fields in bones, as many as the data has, announced politely; no control", () => {
    const c = mount({ state: "loading" });
    expect(c.q("[role=status]").textContent).toContain("Loading…");
    expect(c.all(".aui-form__sk-field")).toHaveLength(7);
    expect(c.all("button, input")).toHaveLength(0);
  });

  it("no data, wrong types, too many fields, unsafe links: drawn without throwing", async () => {
    await captureWarnings(() => {
      for (const d of [undefined, null, {}, [], { title: 4, fields: "x" }, { title: "T", fields: [null, 1, { id: "a" }, { label: "b" }, { id: "ok", label: "Ok", type: "color", value: {}, options: 4, rows: -3, prefix: 1 }] }]) {
        const c = mount({ data: d as never });
        expect(c.q(".aui").getAttribute("data-state")).toBe("ready");
      }
      const many = mount({ data: { title: "T", fields: Array.from({ length: 40 }, (_, i) => ({ id: `f${i}`, label: `F${i}` })) } });
      expect(many.all("[data-field]")).toHaveLength(12);
      const twice = mount({ data: { title: "T", fields: [{ id: "a", label: "A" }, { id: "a", label: "B" }] } });
      expect(twice.all("[data-field]")).toHaveLength(1);
      const link = mount({ data: { title: "T", fields: [], receipt: { link: { label: "Open", href: "javascript:alert(1)" } } }, answer: { approved: true } });
      expect(link.q("a")).toBeNull();
      const wrong = mount({ data: { title: "T", fields: [{ id: "n", label: "N", type: "number", value: "lots" }, { id: "d", label: "D", type: "date", value: "soon" }] } });
      expect([wrong.control("n").value, wrong.control("d").value]).toEqual(["", ""]);
    });
  });

  it("its data validates, and its reports say what to pass on", () => {
    expect(validate("FormApproval", data())).toEqual([]);
    expect(FormApproval.def.kind).toBe("input");
    expect(FormApproval.def.reports.map((r) => [r.from, r.means])).toEqual([["onSubmit", "submitted"], ["onCancel", "cancelled"]]);
  });
});

describe("FormApproval in a chat: filled fields are lines", () => {
  const chat = (props: Partial<FormApprovalProps> = {}) => {
    const c = mount({ size: "compact", ...props });
    return { ...c, row: (id: string) => c.q<HTMLButtonElement>(`[data-row="${id}"]`), open: () => c.all("[data-field]").map((f) => f.getAttribute("data-field")), rows: () => c.all("[data-row]").map((f) => f.getAttribute("data-row")) };
  };

  it("each is a button with its name and value; the one that still needs a value has its control", () => {
    const c = chat();
    expect(c.rows()).toEqual(["name", "amount", "stage", "owner", "contact", "next"]);
    expect(c.open()).toEqual(["close"]);
    expect(c.row("amount").textContent).toBe("Edit Amount$48,000Suggested");
    expect(c.row("owner").textContent).toBe("Edit OwnerYou");
    expect(c.row("next").querySelector<HTMLElement>(".aui-formrow__value")!.title).toBe(VALUES.next);
    expect(c.field("close").querySelector(".aui-formneeded")!.textContent).toBe("Needed");
    expect([".aui-form__icon", ".aui-form__note", ".aui-form__badge", ".aui-form__hint"].map((s) => c.q(s))).toEqual([null, null, null, null]);
  });

  it("the agent's note is the line under the title when there is no subtitle", () => {
    const d = data();
    delete d.subtitle;
    expect(chat({ data: d }).q(".aui-form__subtitle").textContent).toBe(d.note);
  });

  it("a press opens the control with the focus in it; it stays open, also while the user clears it or types the old value back", () => {
    const c = chat();
    click(c.row("amount"));
    expect(document.activeElement).toBe(c.control("amount"));
    expect(c.control("amount").value).toBe("48000");
    const input = c.control("amount");
    for (const v of ["", "48", "48000"]) { c.type("amount", v); expect(c.control("amount")).toBe(input); }
    c.handle.update({ labels: { save: "Go" } });
    expect(c.open()).toEqual(["amount", "close"]);
  });

  it("approve sends every value, the ones in lines too; a wrong one opens with its message and the focus", () => {
    const onSubmit = vi.fn();
    const d = full();
    d.fields.find((f) => f.id === "contact")!.value = "not an address";
    const c = chat({ data: d, onSubmit });
    c.submit();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(c.error("contact")).toBe("Enter a valid email");
    expect(document.activeElement).toBe(c.control("contact"));
    c.type("contact", VALUES.contact);
    c.submit();
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ approved: true, values: VALUES });
  });

  it("wide and narrow again: what was typed and the field the user is in stay open; the rest are lines", () => {
    const c = chat({ size: "full" });
    c.type("name", "Mine");
    c.control("stage").focus();
    const stage = c.control("stage");
    c.handle.update({ size: "compact" });
    expect(c.open()).toEqual(["name", "stage", "close"]);
    expect([c.control("stage") === stage, document.activeElement === stage, c.control("name").value]).toEqual([true, true, "Mine"]);
  });

  it("a long form shows every field in a chat: what the user approves is in front of them, with no button and nothing cut; past 12 it says how many more", () => {
    const fields = Array.from({ length: 15 }, (_, i) => ({ id: `f${i}`, label: `F${i}`, value: `v${i}`, required: i === 10 }));
    fields[10]!.value = "";
    const c = chat({ data: { title: "T", fields } });
    expect([c.rows().length, c.open(), c.q(".aui-more__btn"), c.q("[data-open]")]).toEqual([11, ["f10"], null, null]);
    expect(c.q(".aui-pages__rest").textContent).toBe("and 3 more");
  });
});

describe("FormApproval: the app's answer about single fields", () => {
  const refused = { status: "failed" as const, message: "Two things to fix.", fields: { contact: "Dana already has a deal.", amount: "Over your limit.", team: "Your team has no pipeline." } };

  it.each(["compact", "full"] as const)("%s: each message on its field, the focus on the first, everything else kept; gone as the user edits that field", async (size) => {
    const c = mount({ data: full(), size, onSubmit: vi.fn().mockResolvedValueOnce(refused).mockResolvedValueOnce(undefined) });
    if (size === "full") c.type("name", "Mine");
    c.q(".aui-form__submit").focus();
    c.submit();
    await tick();
    expect([c.error("amount"), c.error("contact")]).toEqual(["Over your limit.", "Dana already has a deal."]);
    expect(document.activeElement).toBe(c.field("amount").querySelector("[data-field-error]"));
    expect(c.control("amount").getAttribute("aria-describedby")).toContain(document.activeElement!.id);
    expect(c.control("amount").getAttribute("aria-invalid")).toBe("true");
    expect(c.q(".aui-form__error").textContent).toBe("Two things to fix.");
    expect(c.el.textContent, "one for a field the form doesn't have").toContain("Your team has no pipeline.");
    if (size === "full") expect(c.control("name").value).toBe("Mine");
    c.type("amount", "100");
    expect([c.error("amount"), c.error("contact")]).toEqual([null, "Dana already has a deal."]);
    c.submit();
    await tick();
    expect(c.phase()).toBe("done");
  });

  it("a rejection can carry them too; a save that gets no answer isn't a failure", async () => {
    const c = mount({ data: full(), onSubmit: () => Promise.reject(Object.assign(new Error("No."), { fields: { name: "Taken." } })) });
    c.submit();
    await tick();
    expect(c.error("name")).toBe("Taken.");
    const t = mount({ data: full(), onCheck: () => ({ status: "done" }), onSubmit: () => Promise.reject(Object.assign(new Error("timeout"), { name: "TimeoutError" })) });
    t.submit();
    await tick();
    expect(t.el.textContent).toContain("We don't know if it went through");
    click(t.all("button").find((b) => b.textContent === "Check for me")!);
    await tick();
    expect(t.phase()).toBe("done");
  });

  it("cancelled after a save that failed: it doesn't say that nothing was saved", async () => {
    const c = mount({ data: full(), onSubmit: () => { throw new Error("no"); } });
    c.submit();
    c.cancel();
    expect(c.el.textContent).toBe("Cancelled.");
  });
});

describe("FormApproval: what the agent is told", () => {
  it("what the user changed and what is missing: the names in the sentence, the values by field, never a sensitive one", () => {
    const d = data();
    d.fields.find((f) => f.id === "contact")!.sensitive = true;
    const c = mount({ data: d });
    expect(c.handle.screen()).toEqual({ component: "FormApproval", phase: "ready", text: 'The user is checking "New deal". Still to fill in or correct: Close date.' });
    c.type("amount", "52000");
    c.type("contact", "secret@acme.example");
    const now = c.handle.screen();
    expect(now.text).toBe('The user is checking "New deal". They changed: Amount, Primary contact. Still to fill in or correct: Close date.');
    expect(now.edited).toEqual({ amount: { from: 48000, to: 52000 } });
    expect(JSON.stringify(now)).not.toContain("secret@");
  });

  it("approved, with the values; cancelled", async () => {
    const c = mount({ data: full() });
    c.submit();
    await tick();
    expect(c.handle.screen()).toMatchObject({ phase: "done", text: 'The user approved "New deal".', selected: VALUES });
    expect(mount({ answer: { approved: false } }).handle.screen()).toEqual({ component: "FormApproval", phase: "cancelled", text: 'The user cancelled "New deal".' });
  });
});

describe("FormApproval: a choice with more than 8 options", () => {
  const LANDS = ["Austria", "Belgium", "Canada", "Denmark", "Estonia", "Finland", "Germany", "Hungary", "Iceland", "Japan"].map((label) => ({ value: label.slice(0, 2).toLowerCase(), label }));
  it("is a field to search in; the answer has the option's value", async () => {
    const onSubmit = vi.fn();
    const el = document.body.appendChild(document.createElement("div"));
    FormApproval.mount(el, { data: { title: "T", fields: [{ id: "land", label: "Country", type: "select", required: true, options: LANDS }] }, theme: { motion: "none" }, locale: "en-US", onSubmit });
    const input = el.querySelector<HTMLInputElement>("[data-field=land] input")!;
    expect(input.getAttribute("role")).toBe("combobox");
    input.focus();
    input.value = "jap";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    expect(onSubmit).not.toHaveBeenCalled(); // Enter took the option, it didn't send the form
    el.querySelector<HTMLButtonElement>(".aui-form__submit")!.click();
    expect(onSubmit.mock.calls[0]![0].values).toEqual({ land: "ja" });
  });
});
