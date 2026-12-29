// FormCanvas and FormCanvas.Card: a long form the user and the agent fill in together. What the user typed is never lost:
// not on new values from the app, a failed submit, a surface switch, or when the canvas is removed.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FormCanvas, validate, type FormCanvasData, type FormCanvasProps } from "../../src/index.ts";
import { fixtures } from "../../src/components/form-canvas/fixtures.ts";
import { captureWarnings, click } from "./helpers.ts";

const data = (): FormCanvasData => structuredClone(fixtures.default);
type Control = HTMLInputElement & HTMLSelectElement & HTMLTextAreaElement;
/** controlled: the test is the app and passes every change back. */
function mount(props: Partial<FormCanvasProps> & { controlled?: boolean } = {}, C: { mount: typeof FormCanvas.mount } = FormCanvas) {
  const { controlled, ...rest } = props;
  const el = document.body.appendChild(document.createElement("div"));
  const changes: { data: FormCanvasData; reason: string }[] = [];
  const tracks: { event: string; step?: string; values?: object }[] = [];
  el.addEventListener("aui-track", (e) => tracks.push((e as CustomEvent).detail));
  const handle = C.mount(el, {
    ...(controlled ? { data: data() } : "data" in rest ? {} : { defaultData: data() }), size: "full", theme: { motion: "none" }, locale: "en-US",
    onDataChange: (d) => { changes.push(d); if (controlled) handle.update({ data: structuredClone(d.data) }); }, ...rest,
  });
  const q = <T extends Element = HTMLElement>(sel: string) => el.querySelector<T>(sel)!;
  const field = (id: string) => q(`[data-field="${id}"]`);
  const control = (id: string) => field(id).querySelector<Control>("input, select, textarea")!;
  const c = {
    el, handle, changes, tracks, q, field, control,
    all: (sel: string) => [...el.querySelectorAll<HTMLElement>(sel)],
    texts: (sel: string) => [...el.querySelectorAll(sel)].map((x) => x.textContent),
    type(id: string, value: string) { const x = control(id); x.focus(); x.value = value; x.dispatchEvent(new Event("input", { bubbles: true })); },
    leave: (id: string) => control(id).blur(),
    error: (id: string) => field(id).querySelector(".aui-form-canvas__fieldError")?.textContent ?? null,
    mark: (id: string) => field(id).querySelector(".aui-form-canvas__mark")?.textContent ?? null,
    /** New values from the app (the agent filled them in). */
    agent(values: Record<string, string>) {
      const now = handle.props.data ?? data();
      handle.update({ data: { ...now, values: { ...now.values, ...values } } });
    },
    fill() { for (const [k, x] of Object.entries(REST)) c.type(k, x); return c; },
    submit: () => click(q(".aui-form-canvas__submit")),
  };
  return c;
}
const REST = { taxId: "GB123", remitEmail: "pay@harborline.example", category: "Logistics", dataAccess: "None" };
function deferred<T = void>() {
  let resolve!: (v: T) => void, reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
}
const settle = () => vi.advanceTimersByTimeAsync(0);
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { document.body.innerHTML = ""; vi.useRealTimers(); });

describe("FormCanvas: what it draws", () => {
  it("the header, the note about what the agent filled in, the sections with their counts, the progress", () => {
    const c = mount();
    expect(c.q(".aui-form-canvas__eyebrow").textContent).toBe("Form");
    expect(c.q("h2").textContent).toBe("New vendor onboarding");
    expect(c.q(".aui-form-canvas__note").textContent).toContain("7 fields were filled in by the agent. Check them before you submit.");
    expect(c.texts(".aui-form-canvas__sectionTitle")).toEqual(["Company", "Primary contact", "Payment", "Risk and compliance"]);
    expect(c.texts(".aui-form-canvas__section .aui-form-canvas__count")).toEqual(["2 of 3 required", "Complete", "2 of 3 required", "0 of 2 required"]);
    expect(c.all(".aui-form-canvas__navItem").map((b) => b.getAttribute("aria-label"))[0]).toBe("Company: 2 of 3 required fields filled in");
    const bar = c.q("[role=progressbar]");
    expect([bar.getAttribute("aria-valuenow"), bar.getAttribute("aria-valuemax"), bar.getAttribute("aria-valuetext")]).toEqual(["6", "10", "6 of 10"]);
    expect([c.mark("legalName"), c.mark("contactRole"), c.mark("taxId")]).toEqual(["Suggested", null, null]);
    expect(c.control("country").value).toBe("United Kingdom");
    expect(c.el.querySelector("form")).toBeNull();
  });

  it("a section button moves the focus to its heading and marks it as the current one", () => {
    const c = mount();
    click(c.all(".aui-form-canvas__navItem")[2]);
    expect(document.activeElement!.textContent).toBe("Payment");
    expect(c.all(".aui-form-canvas__navItem").map((b) => b.getAttribute("aria-current"))).toEqual([null, null, "true", null]);
    c.control("notes").focus();
    expect(c.all(".aui-form-canvas__navItem")[3]!.getAttribute("aria-current")).toBe("true");
  });

  it("Review goes through the fields the agent filled in, one by one, and starts over", () => {
    const d = data();
    d.suggested = ["website", "terms"];
    const c = mount({ data: d });
    const seen = [1, 2, 3].map(() => { click(c.q(".aui-form-canvas__review")); return (document.activeElement as Control).name; });
    expect(seen).toEqual(["website", "terms", "website"]);
  });
});

describe("FormCanvas: typing and the app", () => {
  it("hands the values over 600 ms after the typing stops, or at once when the user leaves the field; no timer is left", () => {
    const c = mount();
    c.type("taxId", "GB1");
    vi.advanceTimersByTime(400);
    c.type("taxId", "GB12");
    vi.advanceTimersByTime(599);
    expect(c.changes).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(c.changes.map((x) => [x.reason, x.data.values!.taxId, x.data.values!.currency, x.data.title])).toEqual([["values", "GB12", "GBP", "New vendor onboarding"]]);
    c.type("notes", "Hi");
    c.leave("notes");
    expect(c.changes.at(-1)!.data.values!.notes).toBe("Hi");
    vi.advanceTimersByTime(250); // onScreenChange has had its turn
    expect(vi.getTimerCount()).toBe(0);
    c.control("notes").focus();
    c.leave("notes");
    expect(c.changes).toHaveLength(2);
  });

  it("removed in the middle of typing: the last keystrokes are handed over, and no timer is left", () => {
    const c = mount();
    c.type("taxId", "GB12");
    c.handle.destroy();
    expect(c.changes.map((x) => x.data.values!.taxId)).toEqual(["GB12"]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("the user changes what the agent filled in: Edited, with the agent's value in its tooltip; the note counts the rest", () => {
    const c = mount();
    c.type("terms", "net60");
    expect(c.mark("terms")).toBe("Edited");
    expect(c.field("terms").querySelector(".aui-form-canvas__mark")!.getAttribute("title")).toBe("The agent suggested: Net 30");
    expect(c.q(".aui-form-canvas__note").textContent).toContain("6 fields were");
    c.leave("terms");
    expect(c.changes[0]!.data.suggested).not.toContain("terms");
  });

  it("new values from the agent: shown in place and marked Suggested, read out, a choice by its label; a left-out key keeps its value", () => {
    const c = mount({ controlled: true });
    c.type("taxId", "GB12");
    c.leave("taxId");
    const node = c.control("remitEmail");
    c.handle.update({ data: { ...data(), values: { remitEmail: "pay@harborline.example", terms: "Net 45" } } });
    expect(c.control("remitEmail")).toBe(node);
    expect([node.value, c.control("terms").value, c.control("taxId").value, c.control("legalName").value]).toEqual(["pay@harborline.example", "net45", "GB12", "Harbor Line Logistics Ltd."]);
    expect(c.mark("remitEmail")).toBe("Suggested");
    expect(c.q("[aria-live=polite]").textContent).toBe("The agent filled in Payment terms, Remittance email.");
    vi.advanceTimersByTime(600);
    expect(c.changes.at(-1)!.data.values).toMatchObject({ taxId: "GB12", remitEmail: "pay@harborline.example" });
    expect(c.changes.at(-1)!.data.suggested).toContain("remitEmail");
    const n = c.changes.length;
    vi.advanceTimersByTime(5000);
    expect([c.changes.length, vi.getTimerCount()]).toEqual([n, 0]); // no ping-pong with the app
  });

  it("what the user is typing wins over a value the agent sends for the same field meanwhile; the caret stays", () => {
    const c = mount({ controlled: true });
    c.type("contactRole", "Account lead");
    c.control("contactRole").setSelectionRange(3, 3);
    c.agent({ contactRole: "Director", taxId: "GB9" });
    expect([c.control("contactRole").value, c.control("contactRole").selectionStart, c.control("taxId").value]).toEqual(["Account lead", 3, "GB9"]);
    expect(document.activeElement).toBe(c.control("contactRole"));
    expect(c.mark("contactRole")).toBe("Edited");
    vi.advanceTimersByTime(600);
    expect(c.changes.at(-1)!.data.values!.contactRole).toBe("Account lead");
  });

  it("the agent changes the text the caret is in (nothing typed): the new text, the caret where it was", () => {
    const c = mount({ controlled: true });
    c.control("contactName").focus();
    c.control("contactName").setSelectionRange(5, 5);
    c.agent({ contactName: "Priya K. Raman" });
    expect([c.control("contactName").value, c.control("contactName").selectionStart]).toEqual(["Priya K. Raman", 5]);
    c.agent({ contactName: "Pri" });
    expect([c.control("contactName").value, c.control("contactName").selectionStart]).toEqual(["Pri", 3]);
  });

  it("an app that answers late (an older value comes back) never takes the typing back", () => {
    const c = mount({ data: data() });
    c.type("taxId", "A");
    vi.advanceTimersByTime(600);
    c.type("taxId", "AB");
    vi.advanceTimersByTime(600);
    c.handle.update({ size: "full" }); // a redraw with the app's old data
    expect(c.control("taxId").value).toBe("AB");
    for (const change of [...c.changes]) {
      c.handle.update({ data: structuredClone(change.data) });
      expect([c.control("taxId").value, c.mark("taxId")]).toEqual(["AB", null]);
    }
  });

  it("the agent sets a value the user once had, after the app answered late: it is the agent's, not an echo of the typing", () => {
    const c = mount({ data: data() });
    c.type("taxId", "A");
    vi.advanceTimersByTime(600);
    c.type("category", "Logistics"); // handed over again, with the tax ID the app hasn't passed back yet
    vi.advanceTimersByTime(600);
    c.handle.update({ data: structuredClone(c.changes.at(-1)!.data) });
    c.leave("category");
    c.agent({ taxId: "B" });
    c.agent({ taxId: "A" });
    expect(c.control("taxId").value).toBe("A");
  });

  it("no room for a while keeps what was typed, shared or not", () => {
    const c = mount();
    c.type("taxId", "GB12");
    c.handle.update({ size: "compact" });
    expect(c.el.querySelector("input")).toBeNull();
    c.handle.update({ size: "full" });
    expect(c.control("taxId").value).toBe("GB12");
  });

  it("new sections from the app keep the node the user types in", () => {
    const c = mount({ controlled: true });
    c.type("contactRole", "Lead");
    const node = c.control("contactRole");
    const d = data();
    d.sections.unshift({ id: "why", title: "Why", fields: [{ id: "reason", label: "Reason" }] });
    c.handle.update({ data: d });
    expect(c.control("contactRole")).toBe(node);
    expect([node.value, document.activeElement === node]).toEqual(["Lead", true]);
  });
});

describe("FormCanvas: submit", () => {
  it("a wrong format shows when the user leaves the field, an empty required one only after submit, which goes to the first", () => {
    const onSubmit = vi.fn();
    const c = mount({ onSubmit });
    c.type("remitEmail", "pay@");
    expect(c.error("remitEmail")).toBeNull();
    c.leave("remitEmail");
    expect(c.error("remitEmail")).toBe("Enter an email, like name@company.com");
    expect(c.error("taxId")).toBeNull();
    c.submit();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(c.error("taxId")).toBe("Tax ID is required");
    expect(document.activeElement).toBe(c.control("taxId"));
    expect(c.q(".aui-form-canvas__attention").textContent).toBe("4 fields need attention");
    expect(c.texts(".aui-form-canvas__section .aui-form-canvas__count")).toEqual(["1 to fix", "Complete", "1 to fix", "2 to fix"]);
    c.type("taxId", "GB12");
    expect(c.error("taxId")).toBeNull();
  });

  it("Enter in a one-line field doesn't send the form", () => {
    const onSubmit = vi.fn();
    const c = mount({ onSubmit }).fill();
    c.control("taxId").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("onSubmit once with { values }, numbers as numbers; busy while it runs; then the last screen, and the data says submitted", async () => {
    const save = deferred<{ url: string }>();
    const onSubmit = vi.fn(() => save.promise), onFinish = vi.fn();
    const c = mount({ onSubmit, onFinish }).fill();
    c.type("spend", "1200.5");
    c.submit();
    c.submit();
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ values: expect.objectContaining({ spend: 1200.5, terms: "net30", taxId: "GB123", notes: "" }) });
    expect(c.q(".aui-form-canvas__submit").textContent).toBe("Submitting…");
    expect(c.all("input, select, textarea, .aui-form-canvas__submit").every((x) => (x as Control).disabled)).toBe(true);
    save.resolve({ url: "/vendors/31" });
    await settle();
    expect(c.q("h2").textContent).toBe("Vendor submitted");
    expect(document.activeElement).toBe(c.q("h2"));
    expect(c.texts("dd")).toEqual(["Harbor Line Logistics Ltd.", "United Kingdom", "Net 30", "Logistics"]);
    expect(c.q("a").getAttribute("href")).toBe("/vendors/31");
    expect(c.changes.at(-1)).toMatchObject({ reason: "submitted", data: { suggested: [], submitted: { url: "/vendors/31", at: expect.stringMatching(/^\d{4}-/) } } });
    click(c.q(".aui-form-canvas__finish"));
    expect(onFinish).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(250); // onScreenChange has had its turn
    expect(vi.getTimerCount()).toBe(0);
  });

  it("a failure keeps the form and every answer, also new ones from the app meanwhile; the next press sends", async () => {
    const first = deferred();
    const onSubmit = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(undefined);
    const c = mount({ controlled: true, onSubmit }).fill();
    c.submit();
    c.agent({ notes: "From the thread" });
    expect(c.control("notes").value).toBe("");
    first.reject(new Error("The vendor system is down."));
    await settle();
    expect(c.q(".aui-form-canvas__error").textContent).toBe("The vendor system is down.");
    expect([c.control("taxId").value, c.control("notes").value]).toEqual(["GB123", "From the thread"]);
    c.submit();
    await settle();
    expect(c.q("h2").textContent).toBe("Vendor submitted");
  });

  it("opened again after it was sent: the last screen at once; the app takes submitted away: a new start", () => {
    const d = { ...data(), submitted: { at: "2026-05-01T10:00:00Z", url: "javascript:alert(1)" } };
    const c = mount({ data: d });
    expect(c.q("h2").textContent).toBe("Vendor submitted");
    expect(c.el.querySelector("a, input")).toBeNull();
    expect(document.activeElement).toBe(document.body);
    c.handle.update({ data: { ...data(), values: {}, suggested: [] } });
    expect([c.control("legalName").value, c.mark("legalName")]).toEqual(["", null]);
  });
});

describe("FormCanvas: flow events, labels, the card, states, bad data", () => {
  it("section_done once per section, submitted with the values, never a sensitive one, nor why it failed", async () => {
    const d = data();
    Object.assign(d.sections[0]!.fields[3]!, { sensitive: true }); // Tax ID
    const c = mount({ data: d, onSubmit: () => Promise.reject(new Error("the reason")) });
    await settle();
    for (const v of ["SECRET-1", "SECRET-2"]) { c.type("taxId", v); c.leave("taxId"); }
    c.fill();
    c.submit();
    await settle();
    expect(c.tracks.map((t) => [t.event, t.step])).toEqual([
      ["shown", undefined], ["section_done", "company"], ["section_done", "payment"], ["section_done", "contact"], ["section_done", "risk"], ["submitted", undefined], ["failed", undefined],
    ]);
    expect(c.tracks[1]!.values).toEqual({ legalName: "Harbor Line Logistics Ltd.", website: "harborline.example", country: "United Kingdom", size: "" });
    expect(JSON.stringify(c.tracks)).not.toMatch(/SECRET|GB123|the reason/);
  });

  it("every word can be changed", () => {
    const d = data();
    delete d.submitLabel;
    const c = mount({ data: d, labels: { eyebrow: "Formular", submit: "Senden", complete: "Fertig", suggested: "Vorschlag", countRequired: "{done} von {total}", filledIn: "{count} Felder", sectionProgress: "{section}, {done}/{total}" } });
    expect(c.q(".aui-form-canvas__eyebrow").textContent).toBe("Formular");
    expect(c.q(".aui-form-canvas__submit").textContent).toBe("Senden");
    expect(c.texts(".aui-form-canvas__section .aui-form-canvas__count").slice(0, 2)).toEqual(["2 von 3", "Fertig"]);
    expect(c.mark("country")).toBe("Vorschlag");
    expect(c.q(".aui-form-canvas__note").textContent).toContain("7 Felder");
    expect(c.q(".aui-form-canvas__navItem").getAttribute("aria-label")).toBe("Company, 2/3");
  });

  it("the card: how far it is; after the submit: Submitted", () => {
    const c = mount({}, FormCanvas.Card);
    expect([c.q("h3").textContent, c.q(".aui-canvas-card__line").textContent]).toEqual(["New vendor onboarding", "6 of 10 required fields filled in"]);
    c.handle.update({ data: { ...data(), submitted: { at: "2026-05-01" } } });
    expect(c.q(".aui-canvas-card__line").textContent).toBe("Submitted");
  });

  it("loading, then the data comes: the values are the app's start, not the agent's change", () => {
    const c = mount({ data: undefined, state: "loading" });
    expect(c.el.querySelector("input, button")).toBeNull();
    expect(c.q("[role=status]").textContent).toContain("Loading the form…");
    c.handle.update({ data: { ...data(), suggested: [] }, state: "ready" });
    expect(c.el.querySelector(".aui-form-canvas__mark")).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
    expect(mount({ state: { kind: "error", title: "No form" } }).q(".aui-error").textContent).toContain("No form");
  });

  it("bad data draws without throwing; any number of sections and fields is drawn", async () => {
    await captureWarnings(() => {
      for (const d of [null, {}, { title: 1, sections: "x", values: 3, suggested: "y" }, { title: "T", sections: [null, { id: "a" }, { id: "b", title: "B", fields: [null, { id: "__proto__", label: "P" }, { id: "constructor", label: "C" }] }], values: { b: {} } }]) {
        const c = mount({ data: d as never });
        expect(c.q(".aui").getAttribute("data-state")).toBe("ready");
        c.handle.update({ size: "compact" });
        expect(c.q(".aui").getAttribute("data-state")).toBe("ready");
      }
      const many = mount({ data: { title: "T", sections: Array.from({ length: 20 }, (_, i) => ({ id: `s${i}`, title: "S", fields: Array.from({ length: 40 }, (_, j) => ({ id: `f${i}-${j}`, label: "F" })) })) } });
      expect([many.all("section").length, many.all("[data-field]").length]).toEqual([20, 20 * 40]);
      expect(many.q(".aui-more__rest")).toBeNull();
      const none = mount({ data: { title: "T", sections: [{ id: "s", title: "S", fields: [{ id: "a", label: "A" }] }] } });
      expect(none.texts(".aui-form-canvas__section .aui-form-canvas__count")).toEqual(["Optional"]);
    });
  });

  it("its data validates; what it reports, what the agent may change, and what it is", () => {
    expect(validate("FormCanvas", data())).toEqual([]);
    const { reports, owners, canvas, kind } = FormCanvas.def;
    expect(reports.map((r) => [r.from, r.means])).toEqual([["onDataChange", "changed"], ["onSubmit", "submitted"]]);
    expect([kind, canvas, owners]).toEqual(["canvas", { role: "form", editable: true }, { suggested: "app", submitted: "user" }]);
  });
});

describe("FormCanvas: honest results, in the canvas that stays open", () => {
  const timeout = () => Promise.reject(Object.assign(new Error("timeout"), { name: "TimeoutError" }));
  const buttons = (c: ReturnType<typeof mount>) => c.all(".aui-form-canvas__footer button:not([hidden])").map((b) => b.textContent);
  const press = async (c: ReturnType<typeof mount>, text: string) => { click(c.all("button").find((b) => b.textContent === text)!); await settle(); };

  it("the app's message per field: on the field, the focus on the first, everything kept; gone as the user edits that field", async () => {
    const onSubmit = vi.fn<NonNullable<FormCanvasProps["onSubmit"]>>()
      .mockResolvedValueOnce({ status: "failed", message: "Two things to fix.", fields: { remitEmail: "This address bounced.", taxId: "Already used by Harbor BV.", team: "Your team is full." } })
      .mockResolvedValueOnce(undefined);
    const c = mount({ onSubmit }).fill();
    c.q(".aui-form-canvas__submit").focus();
    c.submit();
    await settle();
    expect([c.error("taxId"), c.error("remitEmail")]).toEqual(["Already used by Harbor BV.", "This address bounced."]);
    expect(document.activeElement).toBe(c.field("taxId").querySelector("[data-field-error]"));
    expect(c.q(".aui-form-canvas__attention").textContent).toBe("2 fields need attention");
    expect(c.texts('.aui-form-canvas__navMeta[data-state="bad"]')).toEqual(["1 to fix", "1 to fix"]);
    expect(c.q(".aui-form-canvas__footer").textContent).toContain("Two things to fix.");
    expect(c.q(".aui-form-canvas__footer").textContent, "one for a field the form doesn't have").toContain("Your team is full.");
    expect(c.control("category").value).toBe("Logistics");
    c.type("taxId", "GB456");
    expect([c.error("taxId"), c.error("remitEmail")]).toEqual([null, "This address bounced."]);
    c.agent({ remitEmail: "new@harborline.example" });
    expect(c.error("remitEmail"), "the agent fixed it").toBeNull();
    c.submit();
    await settle();
    expect(c.q("h2").textContent).toBe("Vendor submitted");
  });

  it("no answer: it says so in the canvas, above the form with every answer, and never offers a plain second try", async () => {
    const onCheck = vi.fn<NonNullable<FormCanvasProps["onCheck"]>>().mockResolvedValueOnce({ status: "unknown" }).mockResolvedValueOnce({ status: "done", url: "/vendors/1" });
    const c = mount({ onSubmit: timeout, onCheck }).fill();
    c.q(".aui-form-canvas__submit").focus();
    c.submit();
    await settle();
    expect(c.q(".aui-form-canvas__footer").textContent).toContain("We don't know if it went throughThere was no answer. Check before you try again, so it isn't done twice.");
    expect(buttons(c)).toEqual(["Check for me"]);
    expect(document.activeElement).toBe(c.q(".aui-form-canvas__footer .aui-receipt"));
    expect([c.control("taxId").value, c.control("taxId").disabled]).toEqual(["GB123", true]);
    expect(c.handle.screen().phase).toBe("unknown");
    expect(c.tracks.map((t) => t.event)).toContain("unconfirmed");
    await press(c, "Check for me");
    expect(c.q(".aui-form-canvas__footer").textContent).toContain("Still no answer.");
    await press(c, "Check for me");
    expect(onCheck.mock.calls[0]![0].values.taxId).toBe("GB123");
    expect(c.q("h2").textContent).toBe("Vendor submitted");
    expect(c.handle.props.defaultData ?? c.changes.at(-1)!.data).toBeTruthy();
    expect(c.changes.at(-1)!.reason).toBe("submitted");
  });

  it("the check says that it didn't go through: the form is the user's again", async () => {
    const c = mount({ onSubmit: timeout, onCheck: () => ({ status: "failed", message: "It never arrived." }) }).fill();
    c.submit();
    await settle();
    await press(c, "Check for me");
    expect(c.q(".aui-form-canvas__error").textContent).toBe("It never arrived.");
    expect(buttons(c)).toEqual(["Submit vendor"]);
    expect(c.control("taxId").disabled).toBe(false);
  });

  it("partly done: what failed and why, a second try of only that, or leaving it out; then the last screen says how many", async () => {
    const onSubmit = vi.fn<NonNullable<FormCanvasProps["onSubmit"]>>()
      .mockResolvedValueOnce({ status: "partial", done: 2, total: 4, failed: [{ id: "bank", label: "Bank details", reason: "The bank is offline." }, { id: "review", label: "Security review" }] })
      .mockResolvedValueOnce({ status: "partial", done: 1, total: 2, failed: [{ id: "review", label: "Security review", reason: "No reviewer." }] });
    const c = mount({ onSubmit }).fill();
    c.submit();
    await settle();
    expect(c.q(".aui-form-canvas__footer").textContent).toContain("2 of 4 done2 didn't go through.Bank detailsThe bank is offline.Security review");
    expect(buttons(c)).toEqual(["Leave them out", "Try these 2 again"]);
    expect(c.handle.screen()).toMatchObject({ phase: "partial" });
    await press(c, "Try these 2 again");
    expect(onSubmit).toHaveBeenLastCalledWith({ ...onSubmit.mock.calls[0]![0], retry: true, only: ["bank", "review"] });
    expect(c.q(".aui-form-canvas__footer").textContent).toContain("3 of 4 done1 didn't go through.Security reviewNo reviewer.");
    const leave = c.all("button").find((b) => b.textContent === "Leave it out")!;
    leave.focus();
    click(leave);
    expect([c.q("h2").textContent, c.q(".aui-form-canvas__finishedText").textContent]).toEqual(["3 of 4 done", "1 was left out."]);
    expect(document.activeElement).toBe(c.q("h2"));
    expect(c.changes.at(-1)!.reason).toBe("submitted");
  });

  it("a second try that gets no answer is not confirmed too; the check is about that try, and the list comes back if it didn't happen", async () => {
    const failed = [{ id: "bank", label: "Bank details" }];
    const onSubmit = vi.fn<NonNullable<FormCanvasProps["onSubmit"]>>().mockResolvedValueOnce({ status: "partial", done: 3, total: 4, failed }).mockImplementation(timeout);
    const onCheck = vi.fn<NonNullable<FormCanvasProps["onCheck"]>>().mockResolvedValueOnce({ status: "failed", message: "It never arrived." });
    const c = mount({ onSubmit, onCheck }).fill();
    c.submit();
    await settle();
    const again = buttons(c).find((b) => b?.startsWith("Try"))!;
    await press(c, again);
    expect(c.q(".aui-form-canvas__footer").textContent).toContain("We don't know if it went through");
    expect(buttons(c)).toEqual(["Check for me"]);
    await press(c, "Check for me");
    expect(onCheck.mock.calls[0]![0]).toMatchObject({ retry: true, only: ["bank"] });
    expect(buttons(c)).toContain(again);
  });

  it("no room for a while: what became of the answer, and its buttons, are there again when there is", async () => {
    const c = mount({ onSubmit: timeout, onCheck: () => ({ status: "done" }) }).fill();
    c.submit();
    await settle();
    c.handle.update({ size: "compact" });
    expect(c.el.querySelector("button")).toBeNull();
    c.handle.update({ size: "full" });
    expect(c.el.textContent).toContain("We don't know if it went through");
    await press(c, "Check for me");
    expect(c.q(".aui-form-canvas__finishedTitle")).not.toBeNull();
  });
});

describe("FormCanvas: what the agent is told, and the maximums", () => {
  it("how far the form is, what the user changed and what is missing; never a value in the sentence, nor a sensitive one", async () => {
    const d = data();
    Object.assign(d.sections[0]!.fields.find((f) => f.id === "taxId")!, { sensitive: true });
    const c = mount({ data: undefined, defaultData: d });
    expect(c.handle.screen()).toEqual({
      component: "FormCanvas", phase: "ready", shown: { section: "company" },
      text: 'The user is filling in "New vendor onboarding": 6 of 10 required fields are right. Still to fill in or correct: Tax ID, Remittance email, Category, Access to your data.',
    });
    c.type("legalName", "Harbor Ltd.");
    c.type("taxId", "GB-SECRET");
    const now = c.handle.screen();
    expect(now.text).toContain("They changed: Legal name, Tax ID. Still to fill in or correct: Remittance email");
    expect(now.edited).toEqual({ legalName: { from: "Harbor Line Logistics Ltd.", to: "Harbor Ltd." } });
    expect(JSON.stringify(now)).not.toContain("SECRET");
    c.fill().submit();
    await settle();
    expect(c.handle.screen()).toMatchObject({ phase: "done", text: 'The user submitted "New vendor onboarding".', selected: { terms: "net30" } });
  });

  it("the card tells how far it is", () => {
    const c = mount({}, FormCanvas.Card);
    expect(c.handle.screen().text).toBe('The card of "New vendor onboarding" shows how far it is: 6 of 10 required fields are right. Still to fill in or correct: Tax ID, Remittance email, Category, Access to your data.');
  });

  it("412 fields in 5 sections: every one is drawn, checked and sent", async () => {
    const onSubmit = vi.fn();
    const sizes = [120, 100, 90, 60, 42];
    const sections = sizes.map((n, i) => ({ id: `s${i}`, title: `S${i}`, fields: Array.from({ length: n }, (_, j) => ({ id: `f${i}_${j}`, label: `F${j}`, required: i === 4 && j === 41 })) }));
    const c = mount({ data: undefined, defaultData: { title: "Filters", sections, values: { f4_41: "last", f0_0: "first" } }, onSubmit });
    expect([c.all("section").length, c.all("[data-field]").length]).toEqual([5, 412]);
    expect(c.q(".aui-more__rest")).toBeNull();
    click(c.q(".aui-form-canvas__submit"));
    await vi.advanceTimersByTimeAsync(0);
    expect(onSubmit.mock.calls[0]![0].values).toMatchObject({ f0_0: "first", f4_41: "last" });
  });
});

describe("FormCanvas.Card beside an open form", () => {
  const small = (props: object = {}) => {
    const el = document.body.appendChild(document.createElement("div")), onOpen = vi.fn(), heard = vi.fn();
    el.addEventListener("aui-open", heard);
    const handle = FormCanvas.Card.mount(el, { data: data(), onOpen, locale: "en-US", theme: { motion: "none" }, ...props });
    return { el, handle, onOpen, heard, line: () => el.querySelector(".aui-canvas-card__line")!.textContent, button: () => el.querySelector<HTMLButtonElement>(".aui-canvas-card button")! };
  };

  it("with onOpen it is one small card: the title, how far it is, and Open, which asks the app", () => {
    const { el, onOpen, heard, line, button } = small();
    expect([el.querySelector("h3")!.textContent, line(), button().textContent]).toEqual(["New vendor onboarding", "6 of 10 required fields filled in", "Open"]);
    expect(el.querySelector("ul")).toBeNull();
    click(button());
    expect([onOpen.mock.calls.length, heard.mock.calls.length]).toEqual([1, 1]);
  });

  it("open, closed again and done: the same button, the line says where it is", () => {
    const { handle, onOpen, line, button } = small({ open: true });
    const before = button();
    expect([line(), before.textContent]).toEqual(["Open beside the chat", "Opened"]);
    click(before);
    expect(onOpen).not.toHaveBeenCalled();
    expect(handle.screen()).toMatchObject({ shown: { open: true }, text: 'The form "New vendor onboarding" is open beside the chat.' });
    handle.update({ open: false });
    expect([button() === before, line()]).toEqual([true, "6 of 10 required fields filled in"]);
    expect(handle.screen().text).toContain("The user hasn't opened the form.");
    handle.update({ data: { ...data(), submitted: { at: "2026-05-01" } } });
    expect(line()).toBe("Submitted");
  });

  it("loading has bones; one that failed says so; its words are labels", () => {
    expect(small({ state: "loading" }).el.querySelector(".aui-canvas-card .aui-bone")).not.toBeNull();
    expect(small({ state: { kind: "error", text: "No answer" } }).el.querySelector(".aui-error")).not.toBeNull();
    expect(small({ labels: { open: "Öffnen" } }).button().textContent).toBe("Öffnen");
  });
});

const LANDS = ["Austria", "Belgium", "Canada", "Denmark", "Estonia", "Finland", "Germany", "Hungary", "Iceland", "Japan"].map((label) => ({ value: label.slice(0, 2).toLowerCase(), label }));
const lands = (): FormCanvasData => ({
  title: "T", values: { land: "ge" }, sections: [
    { id: "a", title: "Company", fields: [{ id: "land", label: "Country", type: "select", required: true, options: LANDS }, { id: "size", label: "Size", type: "select", options: LANDS.slice(0, 8) }] },
  ],
});

describe("FormCanvas: a choice with more than 8 options", () => {
  const typeIn = (input: HTMLInputElement, text: string) => { input.focus(); input.value = text; input.dispatchEvent(new Event("input", { bubbles: true })); };
  it("is a field to search in: the name shows, the value is handed over; 8 options stay a plain select", async () => {
    const c = mount({ defaultData: lands() });
    const input = c.control("land");
    expect([input.getAttribute("role"), input.value, input.dataset.value, c.control("size").tagName]).toEqual(["combobox", "Germany", "ge", "SELECT"]);
    expect(input.getAttribute("aria-label") ?? c.el.querySelector(`label[for="${input.id}"]`)!.textContent).toContain("Country");
    typeIn(input, "fin");
    const options = [...c.field("land").querySelectorAll<HTMLElement>("[role=option]")];
    expect(options.map((o) => o.textContent)).toEqual(["Finland"]);
    click(options[0]!);
    await vi.advanceTimersByTimeAsync(700);
    expect([c.control("land").value, c.changes.at(-1)!.data.values!.land]).toEqual(["Finland", "fi"]);
  });

  it("half a name is no choice; an emptied required one is missing; the agent's new value shows", async () => {
    const c = mount({ defaultData: lands() });
    typeIn(c.control("land"), "fin");
    c.control("land").blur();
    expect(c.control("land").value).toBe("Germany");
    typeIn(c.control("land"), "");
    c.control("land").blur();
    c.submit();
    expect(c.error("land")).toBe("Country is required");
    const other = mount({ defaultData: lands() });
    other.handle.update({ data: { ...lands(), values: { land: "ja" } } });
    expect(other.control("land").value).toBe("Japan");
  });
});

describe("FormCanvas: finding a field", () => {
  const search = (c: ReturnType<typeof mount>, text: string) => { const x = c.q<HTMLInputElement>(".aui-form-canvas__search input"); x.value = text; x.dispatchEvent(new Event("input", { bubbles: true })); return x; };
  const seen = (c: ReturnType<typeof mount>) => c.all("[data-field]").filter((f) => !f.closest("[hidden]")).map((f) => f.dataset.field);
  const missing = (c: ReturnType<typeof mount>) => c.q<HTMLButtonElement>(".aui-form-canvas__onlyMissing");

  it("the search leaves the fields with that text in their name, in every section; sections without one go, also from the buttons", () => {
    const c = mount();
    const all = seen(c).length;
    const box = search(c, "TAX");
    expect(box.getAttribute("aria-label")).toBe(`Find one of ${all} fields`);
    expect(seen(c)).toEqual(["taxId"]);
    expect(c.all(".aui-form-canvas__section").filter((s) => !s.hidden)).toHaveLength(1);
    expect(c.all(".aui-form-canvas__nav li").filter((s) => !s.hidden)).toHaveLength(1);
    box.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(c.control("taxId"));
    search(c, "zzz");
    expect(c.q(".aui-form-canvas__noMatch").textContent).toContain("No field is called “zzz”.");
    click(c.q(".aui-form-canvas__noMatch button"));
    expect(seen(c)).toHaveLength(all);
  });

  it("what is typed in a hidden field stays, and a submit brings a field with a problem back in sight", () => {
    const c = mount();
    c.type("taxId", "GB9");
    search(c, "country");
    expect(seen(c)).not.toContain("taxId");
    c.submit();
    expect(c.q<HTMLInputElement>(".aui-form-canvas__search input").value).toBe("");
    expect(c.control("taxId").value).toBe("GB9");
    expect(document.activeElement).toBe(c.control("remitEmail"));
  });

  it("only what is missing: the empty required fields and the wrong ones; one that is filled in now stays until the switch is used again", () => {
    const c = mount();
    c.type("contactEmail", "nope");
    c.leave("contactEmail");
    click(missing(c));
    expect(missing(c).getAttribute("aria-checked")).toBe("true");
    expect(seen(c).sort()).toEqual(["category", "contactEmail", "dataAccess", "remitEmail", "taxId"]);
    c.type("taxId", "GB123");
    c.leave("taxId");
    expect(seen(c)).toContain("taxId");
    click(missing(c));
    expect(seen(c).length).toBeGreaterThan(5);
    click(missing(c));
    expect(seen(c)).not.toContain("taxId");
    expect(c.handle.screen()).toMatchObject({ shown: { onlyMissing: true } });
  });

  it("nothing is missing: it says so, and shows every field again on a press", () => {
    const c = mount().fill();
    click(missing(c));
    expect(c.q(".aui-form-canvas__noMatch").textContent).toContain("Nothing is missing.");
    click(c.q(".aui-form-canvas__noMatch button"));
    expect(missing(c).getAttribute("aria-checked")).toBe("false");
  });

  it("a form of 8 fields or fewer has neither", () => {
    const c = mount({ defaultData: lands() });
    expect(c.el.querySelector(".aui-form-canvas__find")).toBeNull();
  });
});
