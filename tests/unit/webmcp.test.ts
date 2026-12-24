// WebMCP: a card that asks the user for something is also a tool for an outside agent (ChatGPT's browser, Chrome, ...),
// registered in JavaScript: ChatGPT doesn't see tools made of HTML forms. The agent fills the card in. Then the user presses
// the button, or, where the developer allows it, the agent does.
// The browser's half is played here; tests/e2e/webmcp.spec.ts runs the same with the real one.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AskUserQuestion, Chart, Checklist, Confirm, FileUpload, FormApproval, KpiTiles, Picker, Wizard } from "../../src/index.ts";
import { fixtures as chart } from "../../src/components/chart/fixtures.ts";
import { fixtures as checklist } from "../../src/components/checklist/fixtures.ts";
import { fixtures as confirm } from "../../src/components/confirm/fixtures.ts";
import { fixtures as form } from "../../src/components/form-approval/fixtures.ts";
import { fixtures as kpi } from "../../src/components/kpi-tiles/fixtures.ts";
import { fixtures as wizard } from "../../src/components/wizard/fixtures.ts";
import { click, tick } from "./helpers.ts";

type Any = any;
const still = { theme: { motion: "none" as const } };
const host = () => document.body.appendChild(document.createElement("div"));

/** What a browser has for a page's tools. It doesn't check what the agent sends, and refuses a name that is taken. */
class Browser extends EventTarget {
  list = new Map<string, Any>();
  registerTool(tool: Any, { signal }: { signal?: AbortSignal } = {}): Promise<void> {
    if (signal?.aborted) return Promise.reject(new DOMException("", "AbortError"));
    if (this.list.has(tool.name)) return Promise.reject(new DOMException("Duplicate tool name", "InvalidStateError"));
    this.list.set(tool.name, tool);
    signal?.addEventListener("abort", () => { if (this.list.get(tool.name) === tool) this.list.delete(tool.name); });
    return Promise.resolve();
  }
}
let mc: Browser;
const tools = (): Any[] => [...mc.list.values()];
const tool = (): Any => tools()[0];
const control = (t: Any, name: string) => t.inputSchema.properties[name];
const names = (t: Any) => Object.keys(t.inputSchema.properties);
const call = (t: Any, input: object): Promise<Any> => t.execute(input, {});

beforeEach(() => {
  mc = new Browser();
  Object.defineProperty(document, "modelContext", { value: mc, configurable: true });
});
afterEach(() => {
  delete (document as Any).modelContext;
  document.body.removeAttribute("data-aui-webmcp");
  document.body.replaceChildren();
});

describe("which components are tools", () => {
  it("the five that ask for something a form can hold", () => {
    const el = host();
    FormApproval.mount(el, { data: form.default, ...still });
    Wizard.mount(el, { data: wizard.default, ...still });
    Picker.mount(el, { data: { title: "Choose a plan", options: [{ id: "a", label: "Team" }, { id: "b", label: "Business" }] }, ...still });
    Checklist.mount(el, { data: checklist.default, ...still });
    Confirm.mount(el, { data: confirm.default, ...still });
    expect(tools()).toHaveLength(5);
    for (const t of tools()) {
      expect(t.name).toMatch(/^[a-z][a-z0-9_]{2,127}$/);
      expect(t.description.length).toBeGreaterThan(20);
      expect(t.description).toMatch(/nothing happens until the user/i); // the agent doesn't press the button unless the app says so
      expect(t.inputSchema).toMatchObject({ type: "object", additionalProperties: false });
    }
    expect(document.querySelector("form")).toBeNull(); // nothing is added to the page
    expect(el.children).toHaveLength(5);
  });

  it("not the ones that only show, and not a file: an outside agent can't choose one from the user's computer", () => {
    KpiTiles.mount(host(), { data: kpi.default, ...still });
    Chart.mount(host(), { data: Object.values(chart)[0], ...still } as Any);
    FileUpload.mount(host(), { data: { title: "Files" }, onUpload: () => ({ id: "f" }), ...still });
    expect(tools()).toHaveLength(0);
  });

  it("the definition says so, for the docs and the site", () => {
    expect([AskUserQuestion, Checklist, Confirm, FormApproval, Picker, Wizard].every((c) => c.def.webmcp === true)).toBe(true);
    expect([KpiTiles, Chart, FileUpload].some((c) => c.def.webmcp)).toBe(false);
  });
});

describe("where there is no tool", () => {
  it("a browser without WebMCP, or with one that can't register", () => {
    delete (document as Any).modelContext;
    expect(() => FormApproval.mount(host(), { data: form.default, ...still })).not.toThrow();
    Object.defineProperty(document, "modelContext", { value: new EventTarget(), configurable: true });
    expect(() => FormApproval.mount(host(), { data: form.default, ...still })).not.toThrow();
  });

  it("a frame that isn't allowed to have tools: the card works as always", async () => {
    let tries = 0;
    mc.registerTool = () => { tries++; return Promise.reject(new DOMException("", "NotAllowedError")); };
    const el = host(), onSubmit = vi.fn();
    Confirm.mount(el, { data: confirm.default, onSubmit, ...still });
    await tick();
    expect(tries).toBe(1);
    mc.registerTool = () => { throw new DOMException("", "SecurityError"); };
    expect(() => Confirm.mount(host(), { data: confirm.default, ...still })).not.toThrow();
    click(el.querySelector(".aui-confirm__confirm"));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("the first version of the API counts too (navigator.modelContext)", () => {
    delete (document as Any).modelContext;
    Object.defineProperty(navigator, "modelContext", { value: mc, configurable: true });
    try {
      FormApproval.mount(host(), { data: form.default, ...still });
      expect(tools()).toHaveLength(1);
    } finally { delete (navigator as Any).modelContext; }
  });

  it("turned off for one component, then on again", () => {
    const h = FormApproval.mount(host(), { data: form.default, webmcp: false, ...still });
    expect(tools()).toHaveLength(0);
    h.update({ webmcp: true });
    expect(tools()).toHaveLength(1);
    h.update({ webmcp: false });
    expect(tools()).toHaveLength(0);
  });

  it("turned off for a whole page, or a part of it, with one attribute", () => {
    document.body.setAttribute("data-aui-webmcp", "off");
    FormApproval.mount(host(), { data: form.default, ...still });
    expect(tools()).toHaveLength(0);
    document.body.removeAttribute("data-aui-webmcp");
    const part = host();
    part.setAttribute("data-aui-webmcp", "off");
    const shadow = part.attachShadow({ mode: "open" });
    FormApproval.mount(shadow.appendChild(document.createElement("div")), { data: form.default, ...still });
    expect(tools()).toHaveLength(0);
    FormApproval.mount(host(), { data: form.default, ...still });
    expect(tools()).toHaveLength(1);
  });

  it("while it loads, is empty or failed, and after the user answered", async () => {
    const h = FormApproval.mount(host(), { data: form.default, state: "loading", ...still });
    expect(tools()).toHaveLength(0);
    h.update({ state: { kind: "empty" } });
    expect(tools()).toHaveLength(0);
    h.update({ state: "ready" });
    expect(tools()).toHaveLength(1);
    h.update({ answer: { approved: true } });
    expect(tools()).toHaveLength(0);
  });

  it("goes away with the component", () => {
    const el = host();
    const h = FormApproval.mount(el, { data: form.default, ...still });
    h.destroy();
    expect(tools()).toHaveLength(0);
  });

  it("taken off the page without destroy(): a call says so, and the tool goes", async () => {
    const el = host();
    FormApproval.mount(el, { data: form.default, ...still });
    el.remove();
    expect(await call(tool(), { amount: 1 })).toMatchObject({ text: expect.stringMatching(/not on the page/) });
    await vi.waitFor(() => expect(tools()).toHaveLength(0));
  });

  it("another card in its place takes over the name", () => {
    const el = host();
    FormApproval.mount(el, { data: form.default, ...still });
    el.replaceChildren();
    FormApproval.mount(el.appendChild(document.createElement("div")), { data: form.default, ...still });
    expect(tools().map((t) => t.name)).toEqual(["new_deal_form"]);
  });

  it("a card built before it is on the page keeps its tool, until it is taken off", async () => {
    const el = document.createElement("div");
    FormApproval.mount(el, { data: form.default, ...still });
    Confirm.mount(host(), { data: confirm.default, ...still });
    document.body.append(el);
    expect(tools()).toHaveLength(2);
    await tick();
    el.remove();
    Confirm.mount(host(), { data: confirm.default, ...still });
    expect(tools().map((t) => t.name)).not.toContain("new_deal_form");
  });
});

describe("what the agent reads", () => {
  it("FormApproval: every field, with its type, its choices and what it is about", () => {
    FormApproval.mount(host(), { data: form.default, ...still });
    const t = tool();
    expect(t.name).toBe("new_deal_form");
    expect(t.description).toContain("New deal");
    expect(t.description).toContain('"Create deal"'); // which button the user presses
    expect(names(t)).toEqual(["name", "amount", "stage", "close", "owner", "contact", "next"]);
    expect(control(t, "amount")).toEqual({ type: "number", description: "Amount, in $" });
    expect(control(t, "close")).toEqual({ type: "string", format: "date", description: "Close date. Not mentioned on the call. YYYY-MM-DD" });
    expect(control(t, "stage")).toEqual({ type: "string", enum: ["discovery", "proposal", "negotiation", "won"], description: "Stage. won: Closed won" });
    expect(control(t, "next")).toMatchObject({ type: "string" });
  });

  it("only what still needs a value is required: to change one thing, an agent needn't repeat the rest", () => {
    const h = FormApproval.mount(host(), { data: form.default, ...still });
    expect(tool().inputSchema.required).toEqual(["close"]);
    h.update({ data: { ...form.default, fields: form.default.fields.map((x) => (x.id === "close" ? { ...x, value: "2026-12-31" } : x)) } });
    expect(tool().inputSchema.required).toEqual([]);
    expect(tools()).toHaveLength(1);
  });

  it("the user types: the tool isn't taken away and put back for each letter", () => {
    const el = host(), register = vi.spyOn(mc, "registerTool");
    FormApproval.mount(el, { data: form.default, ...still, size: "full" });
    const input = el.querySelector<HTMLInputElement>('[data-field="name"] input')!;
    for (const value of ["A", "Ac", "Acm"]) { input.value = value; input.dispatchEvent(new Event("input", { bubbles: true })); }
    expect(register).toHaveBeenCalledTimes(1);
  });

  it("never a file, and never a field marked sensitive", () => {
    FormApproval.mount(host(), {
      data: { title: "Access", fields: [{ id: "who", label: "Who" }, { id: "key", label: "API key", sensitive: true, value: "sk-1" }, { id: "doc", label: "Contract", type: "file" }] }, ...still,
    });
    expect(names(tool())).toEqual(["who"]);
    expect(JSON.stringify(tool())).not.toContain("sk-1");
    expect(JSON.stringify(tool())).not.toContain("API key");
  });

  it("Wizard: the fields of every step, so one call can fill it", () => {
    const steps = [
      { id: "one", title: "One", fields: [{ id: "name", label: "Name", required: true }, { id: "kind", label: "Kind", type: "choice", options: [{ value: "x", label: "X" }, { value: "y", label: "Y" }] }] },
      { id: "two", title: "Two", fields: [{ id: "events", label: "Events", type: "checks", options: [{ value: "a", label: "A" }, { value: "b", label: "B" }] }, { id: "live", label: "Live", type: "toggle", value: true }] },
    ];
    Wizard.mount(host(), { data: { title: "New webhook", steps }, ...still } as Any);
    const t = tool();
    expect(names(t)).toEqual(["name", "kind", "events", "live"]);
    expect(control(t, "events")).toMatchObject({ type: "array", items: { type: "string", enum: ["a", "b"] } });
    expect(control(t, "live")).toMatchObject({ type: "boolean" });
  });

  it("Picker: the options that can be chosen, with what is said about them", () => {
    const options = [{ id: "team", label: "Team", description: "For small teams", meta: "$12", metaSub: "per month" }, { id: "biz", label: "Business", badge: "Recommended" }, { id: "old", label: "Old", disabled: true }];
    const h = Picker.mount(host(), { data: { title: "Choose a plan", options, other: {} }, ...still });
    expect(control(tool(), "choice")).toMatchObject({ type: "string", enum: ["team", "biz"] });
    expect(control(tool(), "choice").description).toBe("Choose a plan. team: Team: For small teams, $12 per month; biz: Business: Recommended");
    expect(names(tool())).toEqual(["choice", "other"]);
    h.update({ data: { title: "Choose", options, multiple: true, max: 1 } });
    expect(control(tool(), "choice")).toMatchObject({ type: "array", items: { enum: ["team", "biz"] } });
    expect(control(tool(), "choice").description).toContain("at most 1");
    expect(names(tool())).toEqual(["choice"]);
  });

  it("Checklist: the rows that can be ticked, and each row's own value", () => {
    const items = [{ id: "nails", label: "Coil nails", checked: true, value: 3 }, { id: "vent", label: "Ridge vent" }, { id: "gone", label: "Gone", disabled: true }];
    Checklist.mount(host(), { data: { title: "Add to the order", items, value: { type: "number", label: "Quantity", min: 1, max: 9 } }, ...still });
    const t = tool();
    expect(control(t, "items")).toMatchObject({ type: "array", items: { enum: ["nails", "vent"] } });
    expect(names(t)).toEqual(["items", "value_nails", "value_vent"]);
    expect(control(t, "value_nails")).toEqual({ type: "number", minimum: 1, maximum: 9, description: "Quantity for Coil nails" });
  });

  it("Confirm: nothing to fill in, and the words say that the user decides", () => {
    Confirm.mount(host(), { data: confirm.destructive, ...still });
    expect(names(tool())).toEqual([]);
    const text = tool().description;
    expect(text).toContain(confirm.destructive.summary);
    expect(text).toMatch(/nothing happens until/i);
    expect(text).not.toMatch(/type .*delete/i); // the word the user types is theirs to type
  });

  it("the developer can give the name and the words", () => {
    const h = FormApproval.mount(host(), { data: form.default, webmcp: { name: "crm.create-deal", description: "Create a deal in the CRM." }, ...still });
    expect(tool().name).toBe("crm.create-deal");
    expect(tool().description).toMatch(/^Create a deal in the CRM\. /);
    h.update({ webmcp: { name: "not a name!" } }); // a name WebMCP doesn't take: the card's own
    expect(tool().name).toBe("new_deal_form");
  });

  it("two cards with the same title are two tools, and a title without Latin letters still gives a name", () => {
    FormApproval.mount(host(), { data: form.default, ...still });
    FormApproval.mount(host(), { data: form.default, ...still });
    FormApproval.mount(host(), { data: { title: "עסקה חדשה", fields: [{ id: "a", label: "א" }] }, ...still });
    Picker.mount(host(), { data: { title: "Élan & co", options: [{ id: "a", label: "A" }] }, ...still });
    expect(tools().map((f) => f.name)).toEqual(["new_deal_form", "new_deal_form_2", "form_approval_form", "elan_co_form"]);
  });

  it("a name the page itself already uses: the card takes the next one", async () => {
    void mc.registerTool({ name: "new_deal_form" });
    FormApproval.mount(host(), { data: form.default, ...still });
    await tick();
    expect(tools().map((t) => t.name)).toEqual(["new_deal_form", "new_deal_form_2"]);
  });

  it("a very long title or note doesn't make a very long tool", () => {
    const long = "word ".repeat(2000);
    FormApproval.mount(host(), { data: { title: long, subtitle: long, note: long, fields: [{ id: "a", label: long, hint: long }] }, ...still });
    expect(tool().name.length).toBeLessThanOrEqual(128);
    expect(tool().description.length).toBeLessThan(1500);
    expect(control(tool(), "a").description.length).toBeLessThan(600);
  });

  it("bad data never throws", () => {
    for (const data of [null, {}, { title: 5, fields: "x" }, { options: {} }, { items: [null] }, { steps: [null] }])
      for (const C of [FormApproval, Wizard, AskUserQuestion, Picker, Checklist, Confirm] as Any[]) expect(() => C.mount(host(), { data, ...still })).not.toThrow();
  });
});

describe("the agent fills it in, the user sends it", () => {
  it("what the agent fills shows in the card, what it left out stays, and nothing is sent", async () => {
    const el = host(), onSubmit = vi.fn();
    FormApproval.mount(el, { data: form.default, onSubmit, ...still });
    void call(tool(), { amount: 52000, close: "2026-12-31" });
    await tick();
    const shown = (id: string) => el.querySelector<HTMLInputElement>(`.aui [data-field="${id}"] input`)?.value;
    expect(shown("amount")).toBe("52000");
    expect(shown("close")).toBe("2026-12-31");
    expect(shown("name")).toBe("Acme Logistics: fleet expansion");
    expect(onSubmit).not.toHaveBeenCalled();
    expect(el.querySelector(".aui")!.hasAttribute("data-agent")).toBe(true); // the card is marked while the agent waits
  });

  it("the user presses the button: the app gets the values once, and the agent hears how it ended", async () => {
    const el = host(), onSubmit = vi.fn(() => Promise.resolve());
    FormApproval.mount(el, { data: form.default, onSubmit, ...still });
    const answer = call(tool(), { amount: 52000, close: "2026-12-31" });
    click(el.querySelector(".aui-form__submit"));
    const said = await answer;
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0]).toEqual([expect.objectContaining({ approved: true, values: expect.objectContaining({ amount: 52000, close: "2026-12-31", stage: "proposal" }) })]);
    expect(said).toMatchObject({ phase: "done", text: 'The user approved "New deal".', selected: { amount: 52000 } });
    await vi.waitFor(() => expect(tools()).toHaveLength(0));
    expect(el.querySelector(".aui")!.hasAttribute("data-agent")).toBe(false);
  });

  it("the tool stays until the agent has its answer: taking it away would cancel the call", async () => {
    const el = host();
    let finish!: () => void;
    FormApproval.mount(el, { data: form.default, onSubmit: () => new Promise<void>((r) => { finish = r; }), ...still });
    const heard = vi.fn();
    void call(tool(), { close: "2026-12-31" }).then(() => heard(tools().length));
    click(el.querySelector(".aui-form__submit"));
    await tick();
    expect(tools()).toHaveLength(1);
    expect(heard).not.toHaveBeenCalled();
    finish();
    await vi.waitFor(() => expect(heard).toHaveBeenCalledWith(1));
    await vi.waitFor(() => expect(tools()).toHaveLength(0));
  });

  it("the user cancels: the agent is told, not left waiting", async () => {
    const el = host();
    FormApproval.mount(el, { data: form.default, ...still });
    const answer = call(tool(), { amount: 1 });
    click(el.querySelector(".aui-form__cancel"));
    expect(await answer).toMatchObject({ phase: "cancelled" });
  });

  it("the save fails: the agent hears why, and the form can be filled in again", async () => {
    const el = host();
    let fail = true;
    FormApproval.mount(el, { data: form.default, onSubmit: () => (fail ? Promise.reject(new Error("That stage is closed.")) : Promise.resolve()), ...still });
    const first = call(tool(), { close: "2026-12-31" });
    click(el.querySelector(".aui-form__submit"));
    expect(await first).toMatchObject({ phase: "failed", text: expect.stringContaining("That stage is closed.") });
    fail = false;
    const second = call(tool(), { stage: "won" });
    click(el.querySelector(".aui-form__submit"));
    expect(await second).toMatchObject({ phase: "done", selected: { stage: "won" } });
  });

  it("something is still missing: the card says what, and the call goes on", async () => {
    const el = host(), onSubmit = vi.fn(), heard = vi.fn();
    FormApproval.mount(el, { data: form.default, onSubmit, ...still });
    void call(tool(), { amount: 5 }).then(heard);
    click(el.querySelector(".aui-form__submit"));
    await tick();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(heard).not.toHaveBeenCalled();
    expect(el.querySelector(".aui-field__error")).not.toBeNull();
    expect(tools()).toHaveLength(1);
  });

  it("the tool doesn't change while the agent waits: Chrome cancels the call when it does", async () => {
    const el = host();
    FormApproval.mount(el, { data: form.default, ...still });
    const before = tool();
    void call(before, { close: "2026-12-31", name: "" });
    await tick();
    expect(tool()).toBe(before);
  });

  it("the call is cancelled: the mark goes, and what was filled in stays", async () => {
    const el = host();
    FormApproval.mount(el, { data: form.default, ...still });
    void call(tool(), { amount: 7 });
    mc.dispatchEvent(Object.assign(new Event("toolcancel"), { toolName: "new_deal_form" }));
    expect(el.querySelector(".aui")!.hasAttribute("data-agent")).toBe(false);
    expect(el.querySelector<HTMLInputElement>('.aui [data-field="amount"] input')!.value).toBe("7");
  });

  it("the user answers without any agent: one submit, and the tool goes", async () => {
    const el = host(), onSubmit = vi.fn();
    Confirm.mount(el, { data: confirm.default, onSubmit, ...still });
    click(el.querySelector(".aui-confirm__confirm"));
    await tick();
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(tools()).toHaveLength(0);
  });

  it("Confirm: the agent can only ask, the user confirms", async () => {
    const el = host(), onSubmit = vi.fn();
    Confirm.mount(el, { data: confirm.default, onSubmit, ...still });
    const answer = call(tool(), {});
    await tick();
    expect(onSubmit).not.toHaveBeenCalled();
    click(el.querySelector(".aui-confirm__confirm"));
    expect(await answer).toMatchObject({ component: "Confirm", phase: "done" });
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("Picker: the choice shows in the card, also one behind the button, and goes out with the user's press", async () => {
    const el = host(), onSubmit = vi.fn();
    const options = Array.from({ length: 12 }, (_, i) => ({ id: `o${i}`, label: `Option ${i}` }));
    Picker.mount(el, { data: { title: "Pick", options }, size: "compact", onSubmit, ...still });
    const answer = call(tool(), { choice: "o11" });
    await tick();
    expect(el.querySelector<HTMLInputElement>('.aui input[value="o11"]')!.checked).toBe(true);
    click(el.querySelector(".aui-picker__submit"));
    await answer;
    expect(onSubmit).toHaveBeenCalledWith({ selected: ["o11"], labels: ["Option 11"] });
  });

  it("AskUserQuestion: a choice and words of its own, and the user goes through them and sends", async () => {
    const el = host(), onSubmit = vi.fn();
    AskUserQuestion.mount(el, { data: { questions: [
      { question: "Which period?", header: "Period", options: [{ label: "Week" }, { label: "Month" }] },
      { question: "Which format?", header: "Format", options: [{ label: "Chart" }] },
    ] }, onSubmit, ...still });
    void call(tool(), { question_1: "Month", question_2_other: "A map" });
    expect(onSubmit).not.toHaveBeenCalled();
    expect([...el.querySelectorAll<HTMLInputElement>(".aui-ask__input")].map((i) => i.checked)).toEqual([false, true]);
    click(el.querySelector(".aui-ask__next"));
    click(el.querySelector(".aui-ask__next"));
    expect(onSubmit.mock.calls).toEqual([[{ answers: [{ header: "Period", selected: ["Month"] }, { header: "Format", selected: [], otherText: "A map" }] }]]);
  });

  it("Picker: the user's own answer", async () => {
    const el = host(), onSubmit = vi.fn();
    Picker.mount(el, { data: { title: "Who", options: [{ id: "a", label: "Ann" }], other: {} }, onSubmit, ...still });
    const answer = call(tool(), { other: "Bo" });
    await tick();
    click(el.querySelector(".aui-picker__submit"));
    await answer;
    expect(onSubmit).toHaveBeenCalledWith({ selected: [], labels: [], other: "Bo" });
  });

  it("Checklist: the rows and their values", async () => {
    const el = host(), onSubmit = vi.fn();
    const items = [{ id: "a", label: "A", checked: true, value: 1 }, { id: "b", label: "B" }, { id: "c", label: "C" }];
    Checklist.mount(el, { data: { title: "Order", items, value: { type: "number", label: "Quantity" } }, onSubmit, ...still });
    const answer = call(tool(), { items: ["b", "c"], value_b: 4, value_c: 2 });
    await tick();
    click(el.querySelector(".aui-checklist__submit"));
    await answer;
    expect(onSubmit.mock.calls[0]![0]).toEqual({ selected: ["b", "c"], labels: ["B", "C"], values: { b: 4, c: 2 } });
  });

  it("Wizard: filled in one call, it opens the review; with something missing, the step that needs it", async () => {
    const el = host(), onSubmit = vi.fn();
    const steps = [{ id: "one", title: "One", fields: [{ id: "name", label: "Name", required: true }] }, { id: "two", title: "Two", fields: [{ id: "url", label: "URL", type: "url", required: true }] }];
    Wizard.mount(el, { data: { title: "Hook", steps }, onSubmit, ...still } as Any);
    const open = () => el.querySelector('[data-active="true"] h4')!.textContent;
    const answer = call(tool(), { name: "Orders" });
    await tick();
    expect(open()).toBe("Two");
    void answer;
    void call(tool(), { url: "https://a.example/hook" });
    await tick();
    expect(open()).toBe("Review");
    expect(onSubmit).not.toHaveBeenCalled();
    click(el.querySelector(".aui-wizard__submit"));
    await tick();
    expect(onSubmit.mock.calls[0]![0]).toEqual({ approved: true, values: { name: "Orders", url: "https://a.example/hook" } });
  });

  it("a saved answer comes while an agent waits: it is told", async () => {
    const h = FormApproval.mount(host(), { data: form.default, ...still });
    const answer = call(tool(), { amount: 3 });
    h.update({ answer: { approved: true } });
    expect(await answer).toMatchObject({ phase: "done" });
  });

  it("the card goes away while an agent waits: it is told, not left waiting", async () => {
    const h = FormApproval.mount(host(), { data: form.default, ...still });
    const answer = call(tool(), { amount: 3 });
    h.destroy();
    expect(await answer).toMatchObject({ text: expect.stringMatching(/before the user answered/) });
    await vi.waitFor(() => expect(tools()).toHaveLength(0));
  });

  it("it calls again while it waits: both calls hear the answer", async () => {
    const el = host();
    FormApproval.mount(el, { data: form.default, ...still });
    const first = call(tool(), { amount: 3 }), second = call(tool(), { close: "2026-12-31" });
    click(el.querySelector(".aui-form__submit"));
    expect((await Promise.all([first, second])).map((x) => x.phase)).toEqual(["done", "done"]);
  });
});

describe("what the agent sends is checked: the browser doesn't", () => {
  const steps = [{ id: "one", title: "One", fields: [
    { id: "stage", label: "Stage", type: "select", options: ["open", "won"] }, { id: "amount", label: "Amount", type: "number" },
    { id: "tags", label: "Tags", type: "checks", options: ["a", "b"] }, { id: "live", label: "Live", type: "toggle" }, { id: "name", label: "Name" }, { id: "key", label: "API key", sensitive: true },
  ] }];
  it.each([
    [{ amount: "a lot" }, "amount"], [{ amount: Infinity }, "amount"], [{ amount: true }, "amount"], [{ stage: "lost" }, "stage"], [{ stage: 3 }, "stage"],
    [{ tags: ["a", "z"] }, "tags"], [{ tags: 5 }, "tags"], [{ live: "maybe" }, "live"],
    [{ name: { first: "Ann" } }, "name"], [{ nope: 1 }, "nope"], [{ key: "sk-1" }, "key"],
  ])("%j: nothing changes, and the agent hears which field and why", async (input, field) => {
    const el = host();
    Wizard.mount(el, { data: { title: "Deal", steps }, ...still } as Any);
    const before = el.innerHTML, said = await call(tool(), { name: "Acme", ...input });
    expect(said.text).toMatch(/nothing was changed/i);
    expect(said.text).toContain(`"${field}"`);
    expect(said.text).not.toContain("API key");
    expect(el.innerHTML).toBe(before);
  });

  it.each(["next week", "2026-02-31", "31/12/2026", 20261231])("a date that isn't one (%j)", async (close) => {
    const el = host();
    FormApproval.mount(el, { data: form.default, ...still });
    expect((await call(tool(), { close })).text).toContain("YYYY-MM-DD");
    expect(el.querySelector(".aui")!.hasAttribute("data-agent")).toBe(false);
  });

  it("what means the same is taken: a number as text, one choice for several, null for nothing to say", async () => {
    const el = host(), onSubmit = vi.fn();
    Wizard.mount(el, { data: { title: "Deal", steps }, webmcp: { submit: true }, onSubmit, ...still } as Any);
    await call(tool(), { amount: "12.5", tags: "a", live: "true", name: null });
    expect(onSubmit.mock.calls[0]![0].values).toMatchObject({ amount: 12.5, tags: ["a"], live: true, name: "" });
  });

  it.each([null, undefined, "text", 5, []])("no input at all (%j): the card only asks", async (input) => {
    FormApproval.mount(host(), { data: form.default, ...still });
    void call(tool(), input as Any);
    await tick();
    expect(document.querySelector(".aui")!.hasAttribute("data-agent")).toBe(true);
  });
});

describe("the agent may press the button too, where the developer turned it on", () => {
  const all = { close: "2026-12-31" };
  it("for one card: filled in and sent in one call, and the agent hears how it ended", async () => {
    const el = host(), onSubmit = vi.fn(() => Promise.resolve());
    FormApproval.mount(el, { data: form.default, webmcp: { submit: true }, onSubmit, ...still });
    expect(tool().description).toMatch(/sends it/i);
    expect(tool().description).not.toMatch(/nothing happens until/i);
    const said = await call(tool(), { ...all, amount: 52000 });
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0]).toEqual([expect.objectContaining({ approved: true, values: expect.objectContaining({ amount: 52000, close: "2026-12-31" }) })]);
    expect(said).toMatchObject({ phase: "done", selected: { amount: 52000 } });
    expect(said.text).not.toMatch(/user approved/i); // nobody did
    expect(el.querySelector(".aui")!.hasAttribute("data-agent")).toBe(false);
    await vi.waitFor(() => expect(tools()).toHaveLength(0));
  });

  it("for a whole app, or a part of it, with one attribute; one card can still say no", async () => {
    document.body.setAttribute("data-aui-webmcp", "submit");
    const sent = vi.fn(), kept = vi.fn(), part = host();
    part.setAttribute("data-aui-webmcp", "on");
    FormApproval.mount(host(), { data: { ...form.default, title: "A" }, onSubmit: sent, ...still });
    FormApproval.mount(host(), { data: { ...form.default, title: "B" }, webmcp: { submit: false }, onSubmit: kept, ...still });
    FormApproval.mount(part, { data: { ...form.default, title: "C" }, onSubmit: kept, ...still });
    for (const t of tools()) void call(t, all);
    await tick();
    expect(sent).toHaveBeenCalledTimes(1);
    expect(kept).not.toHaveBeenCalled();
  });

  it("a name and words of your own don't turn it on", async () => {
    const onSubmit = vi.fn();
    FormApproval.mount(host(), { data: form.default, webmcp: { name: "create_deal" }, onSubmit, ...still });
    void call(tool(), all);
    await tick();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("Confirm is always the user's, also where the whole app lets the agent send", async () => {
    document.body.setAttribute("data-aui-webmcp", "submit");
    const el = host(), onSubmit = vi.fn();
    Confirm.mount(el, { data: confirm.default, webmcp: { submit: true } as Any, onSubmit, ...still });
    expect(tool().description).toMatch(/nothing happens until the user/i);
    const answer = call(tool(), {});
    await tick();
    expect(onSubmit).not.toHaveBeenCalled();
    click(el.querySelector(".aui-confirm__confirm"));
    expect(await answer).toMatchObject({ phase: "done" });
  });

  it("something is missing: nothing is sent, what it filled in stays, and the agent hears what", async () => {
    const el = host(), onSubmit = vi.fn();
    FormApproval.mount(el, { data: form.default, webmcp: { submit: true }, onSubmit, ...still });
    const said = await call(tool(), { amount: 7 });
    expect(onSubmit).not.toHaveBeenCalled();
    expect(said.text).toMatch(/not sent/i);
    expect(said.text).toContain("Close date");
    expect(el.querySelector<HTMLInputElement>('.aui [data-field="amount"] input')!.value).toBe("7");
    expect(await call(tool(), all)).toMatchObject({ phase: "done" });
  });

  it("what only the user can fill in is missing: the agent hears that, not which field", async () => {
    const onSubmit = vi.fn();
    FormApproval.mount(host(), { data: { title: "Access", fields: [{ id: "who", label: "Who" }, { id: "key", label: "API key", sensitive: true, required: true }] }, webmcp: { submit: true }, onSubmit, ...still });
    const said = await call(tool(), { who: "Ann" });
    expect(onSubmit).not.toHaveBeenCalled();
    expect(said.text).toMatch(/only the user can fill in/);
    expect(JSON.stringify(said)).not.toContain("API key");
  });

  it("the save fails: the agent hears why, and can try again", async () => {
    const onSubmit = vi.fn().mockRejectedValueOnce(new Error("That stage is closed.")).mockResolvedValue(undefined);
    FormApproval.mount(host(), { data: form.default, webmcp: { submit: true }, onSubmit, ...still });
    expect(await call(tool(), all)).toMatchObject({ phase: "failed", text: expect.stringContaining("That stage is closed.") });
    expect(await call(tool(), { stage: "won" })).toMatchObject({ phase: "done" });
    expect(onSubmit).toHaveBeenCalledTimes(2);
  });

  it("two calls at once: one save", async () => {
    const onSubmit = vi.fn(() => Promise.resolve());
    FormApproval.mount(host(), { data: form.default, webmcp: { submit: true }, onSubmit, ...still });
    const t = tool(), said = await Promise.all([call(t, all), call(t, all)]);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(said.map((x) => x.phase)).toEqual(["done", "done"]);
  });

  it("Picker, Checklist and Wizard too", async () => {
    const picked = vi.fn(), ticked = vi.fn(), set = vi.fn(), webmcp = { submit: true };
    Picker.mount(host(), { data: { title: "Pick", options: Array.from({ length: 12 }, (_, i) => ({ id: `o${i}`, label: `Option ${i}` })) }, webmcp, onSubmit: picked, ...still });
    Checklist.mount(host(), { data: { title: "Order", items: [{ id: "a", label: "A" }, { id: "b", label: "B" }], value: { type: "number", label: "Quantity", min: 1 } }, webmcp, onSubmit: ticked, ...still });
    Wizard.mount(host(), { data: { title: "Hook", steps: [{ id: "one", title: "One", fields: [{ id: "name", label: "Name", required: true }] }, { id: "two", title: "Two", fields: [{ id: "url", label: "URL", type: "url", required: true }] }] }, webmcp, onSubmit: set, ...still } as Any);
    const [pick, order, hook] = tools();
    expect((await call(pick, {})).text).toMatch(/not sent/i);
    expect((await call(order, {})).text).toMatch(/not sent/i);
    expect((await call(order, { items: ["a"] })).text).toMatch(/not sent.*A/i); // it needs a quantity
    expect((await call(order, { items: ["a"], value_a: 0 })).text).toMatch(/nothing was changed.*a number, at least 1/i);
    expect((await call(hook, { name: "Orders" })).text).toMatch(/not sent.*URL/i);
    for (const f of [picked, ticked, set]) expect(f).not.toHaveBeenCalled();
    expect(await call(pick, { choice: "o11" })).toMatchObject({ phase: "done" });
    expect(await call(order, { value_a: 2 })).toMatchObject({ phase: "done" });
    expect(await call(hook, { url: "https://a.example" })).toMatchObject({ phase: "done" });
    expect(picked).toHaveBeenCalledWith({ selected: ["o11"], labels: ["Option 11"] });
    expect(ticked.mock.calls[0]![0]).toEqual({ selected: ["a"], labels: ["A"], values: { a: 2 } });
    expect(set).toHaveBeenCalledTimes(1);
  });
});

describe("what an agent could try", () => {
  const webmcp = { submit: true };
  it.each([["FormApproval"], ["Wizard"]])("%s: a password field the data doesn't mark sensitive isn't offered, nor is what the user types in it", async (name) => {
    const el = host(), fields = [{ id: "who", label: "Who" }, { id: "p", label: "Password", type: "password" }];
    const C = { FormApproval, Wizard }[name as "Wizard"] as Any;
    const h = C.mount(el, { data: name === "Wizard" ? { title: "Access", steps: [{ id: "s", title: "S", fields }] } : { title: "Access", fields }, ...still });
    expect(names(tool())).toEqual(["who"]);
    expect((await call(tool(), { p: "x" })).text).toMatch(/nothing was changed/i);
    const answer = call(tool(), { who: "Ann" }), input = el.querySelector<HTMLInputElement>('[data-field="p"] input');
    if (input) { input.value = "my-real-pw"; input.dispatchEvent(new Event("input", { bubbles: true })); }
    await tick();
    expect(JSON.stringify(h.screen())).not.toContain("my-real-pw");
    if (name === "FormApproval") {
      expect(input).not.toBeNull();
      click(el.querySelector(".aui-form__submit"));
      expect(JSON.stringify(await answer)).not.toContain("my-real-pw");
    }
  });

  it("more choices than the card takes: nothing changes, nothing is sent, and the agent is told how many", async () => {
    const picked = vi.fn(), ticked = vi.fn(), list = ["a", "b", "c", "d"].map((id) => ({ id, label: id.toUpperCase() }));
    Picker.mount(host(), { data: { title: "Pick", multiple: true, max: 2, options: list, selected: ["a"] }, webmcp, onSubmit: picked, ...still });
    Checklist.mount(host(), { data: { title: "Tick", max: 2, items: list }, webmcp, onSubmit: ticked, ...still });
    const [pick, tick2] = tools();
    expect(control(pick, "choice").maxItems).toBe(2);
    expect((await call(pick, { choice: ["d", "c", "b"] })).text).toMatch(/nothing was changed.*at most 2/i);
    expect((await call(tick2, { items: ["b", "c", "d"] })).text).toMatch(/nothing was changed.*at most 2/i);
    expect(picked).not.toHaveBeenCalled();
    expect(ticked).not.toHaveBeenCalled();
    await call(pick, { choice: ["d", "c", "d"] }); // the same one twice is one
    expect(picked).toHaveBeenCalledWith({ selected: ["c", "d"], labels: ["C", "D"] });
  });

  it("a number outside the limits it was told changes nothing", async () => {
    const onSubmit = vi.fn();
    Checklist.mount(host(), { data: { title: "Order", items: [{ id: "a", label: "A" }], value: { type: "number", label: "Quantity", min: 1, max: 5 } }, webmcp, onSubmit, ...still });
    expect((await call(tool(), { items: ["a"], value_a: 999 })).text).toMatch(/nothing was changed.*a number, at least 1, at most 5/i);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("sending is turned off while a save runs: the agent can't send again, not even at once", async () => {
    let fail!: (e: Error) => void;
    const onSubmit = vi.fn(() => new Promise<void>((_, no) => { fail = no; }));
    const h = FormApproval.mount(host(), { data: form.default, webmcp, onSubmit, ...still }), t = tool();
    const first = call(t, { close: "2026-12-31" });
    h.update({ webmcp: { submit: false } });
    fail(new Error("No."));
    await first;
    void call(t, { amount: 1 });
    await tick();
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("the same when the page turns it off after the card was drawn", async () => {
    document.body.setAttribute("data-aui-webmcp", "submit");
    const onSubmit = vi.fn();
    FormApproval.mount(host(), { data: form.default, onSubmit, ...still });
    document.body.setAttribute("data-aui-webmcp", "off");
    expect((await call(tool(), { close: "2026-12-31" })).text).toMatch(/nothing was changed/i);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("the tool is turned off while the agent waits: it hears that, the tool goes, and a late call changes nothing", async () => {
    const el = host(), h = FormApproval.mount(el, { data: form.default, ...still }), t = tool();
    const waits = call(t, { amount: 7 });
    h.update({ webmcp: false });
    expect((await waits).text).toMatch(/no longer/i);
    expect((await call(t, { amount: 8 })).text).toMatch(/nothing was changed/i);
    expect(el.querySelector<HTMLInputElement>('.aui [data-field="amount"] input')!.value).toBe("7");
    await vi.waitFor(() => expect(tools()).toHaveLength(0));
  });
});

describe("your own agent is told who sent it", () => {
  const plan = { title: "Choose a plan", options: [{ id: "a", label: "Team" }, { id: "b", label: "Business" }] };
  const go = { webmcp: { submit: true }, ...still };
  const filled = Object.fromEntries(form.default.fields.map((f: Any) => [f.id, f.type === "date" ? "2026-12-31" : undefined]).filter(([, v]) => v));

  it("an agent in the browser pressed the button: not the user", async () => {
    const handle = FormApproval.mount(host(), { data: form.default, ...go });
    await call(tool(), filled);
    expect(handle.screen()).toMatchObject({ phase: "done", text: `An agent in the browser sent "${form.default.title}".` });
  });

  it("the same in the Wizard, and in a Picker", async () => {
    const setup = { title: "New webhook", steps: [{ id: "one", title: "Name", fields: [{ id: "n", label: "Name", type: "text", required: true }] }] } as const;
    const wiz = Wizard.mount(host(), { data: setup as Any, ...go });
    void call(tool(), { n: "Orders" }); // to the review
    await tick();
    if (wiz.screen().phase !== "done") { void call(tool(), {}); await tick(); }
    expect(wiz.screen().text).toBe('An agent in the browser sent "New webhook".');
    wiz.destroy();
    const pick = Picker.mount(host(), { data: plan, ...go });
    await tick();
    await call(tool(), { choice: "b" });
    expect(pick.screen().text).toBe('An agent in the browser chose Business in "Choose a plan".');
  });

  it("the user pressed it, also after an agent filled it in or tried and failed: the user", async () => {
    const button = (el: Element) => click(el.querySelector(".aui-form__submit"));
    const a = host(), one = FormApproval.mount(a, { data: form.default, ...still });
    void call(tool(), filled);
    button(a);
    await tick();
    expect(one.screen().text).toBe(`The user approved "${form.default.title}".`);
    one.destroy();
    await tick();
    const b = host(), onSubmit = vi.fn().mockRejectedValueOnce(new Error("No.")).mockResolvedValue(undefined);
    const two = FormApproval.mount(b, { data: form.default, onSubmit, ...go });
    await call(tool(), filled);
    expect(two.screen().phase).toBe("failed");
    button(b);
    await tick();
    expect(two.screen().text).toBe(`The user approved "${form.default.title}".`);
  });

  it("an agent sent it, part of it failed, and the user pressed Try again: the user", async () => {
    const el = host(), onSubmit = vi.fn().mockResolvedValueOnce({ status: "partial", done: 1, total: 2, failed: [{ id: "name", label: "Name" }] }).mockResolvedValue(undefined);
    const handle = FormApproval.mount(el, { data: form.default, onSubmit, ...go });
    await call(tool(), filled);
    expect(handle.screen().phase).toBe("partial");
    click(el.querySelector(".aui-outcome__actions .aui-btn--primary"));
    await tick();
    expect(onSubmit).toHaveBeenCalledTimes(2);
    expect(handle.screen().text).toBe(`The user approved "${form.default.title}".`);
  });
});
