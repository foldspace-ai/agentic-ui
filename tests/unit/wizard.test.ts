// Wizard, the input card for a short setup: steps, the checks before each next one, the review with Edit, one submit.
// What the user answered outlives going back, a failed save, an update from the app and a surface switch.
import { afterEach, describe, expect, it, vi } from "vitest";
import { validate, Wizard, type WizardData, type WizardProps } from "../../src/index.ts";
import { fixtures } from "../../src/components/wizard/fixtures.ts";
import { captureWarnings, click, tick } from "./helpers.ts";

const data = (): WizardData => structuredClone(fixtures.default);
const URL_ = "https://api.example.com/hooks/deals";
const VALUES = { name: "Deal sync", url: URL_, events: ["deal.created", "deal.stage_changed"], format: "json", retries: "3", sign: true };

type Control = HTMLInputElement & HTMLSelectElement & HTMLTextAreaElement;
function mount(props: Partial<WizardProps> = {}) {
  const el = document.body.appendChild(document.createElement("div"));
  const events: [string, unknown][] = [];
  for (const n of ["submit", "cancel", "ready", "track"]) el.addEventListener(`aui-${n}`, (e) => events.push([n, (e as CustomEvent).detail]));
  const handle = Wizard.mount(el, { data: data(), theme: { motion: "none" }, locale: "en-US", ...props });
  const q = <T extends Element = HTMLElement>(sel: string) => el.querySelector<T>(sel)!;
  const field = (id: string) => q(`[data-field="${id}"]`);
  const control = (id: string) => field(id).querySelector<Control>("input, select, textarea")!;
  const open = () => q('.aui-wizard__step[data-active="true"]');
  const c = {
    el, handle, events, q, field, control, open,
    all: (sel: string) => [...el.querySelectorAll<HTMLElement>(sel)],
    heading: () => open().querySelector(".aui-wizard__stepTitle")!.textContent,
    type(id: string, value: string) { const x = control(id); x.value = value; x.dispatchEvent(new Event("input", { bubbles: true })); },
    pick(id: string, value: string, on = true) {
      const x = [...field(id).querySelectorAll<HTMLInputElement>("input")].find((i) => i.value === value)!;
      x.checked = on;
      x.dispatchEvent(new Event("change", { bubbles: true }));
    },
    error: (id: string) => field(id).querySelector(".aui-wizard__fieldError")?.textContent ?? null,
    next: () => click(q(".aui-wizard__next, .aui-wizard__submit")),
    back: () => click(q(".aui-wizard__back")),
    cancel: () => click(q(".aui-wizard__close")),
    phase: () => q(".aui-wizard__card")?.getAttribute("data-phase"),
    /** Fills in the URL and goes to the review. */
    review() { c.type("url", URL_); c.next(); c.next(); c.next(); return c; },
  };
  return c;
}
function deferred<T = void>() {
  let resolve!: (v: T) => void, reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
}
afterEach(() => { document.body.innerHTML = ""; });

describe("Wizard: what it draws", () => {
  it("the first step: the title, Step 1 of 4, its fields, Next and no Back; the other steps are hidden from everyone", () => {
    const c = mount();
    expect(c.q(".aui-wizard__title").textContent).toBe("New webhook");
    expect(c.q(".aui-wizard__count").textContent).toBe("Step 1 of 4");
    expect(c.heading()).toBe("Endpoint");
    expect(c.open().querySelector(".aui-wizard__stepDescription")!.textContent).toBe("Where we send the events.");
    expect(c.q(".aui-wizard__next").textContent).toBe("Next");
    expect(c.q(".aui-wizard__back")).toBeNull();
    expect(c.q(".aui-wizard__close").getAttribute("aria-label")).toBe("Cancel the webhook setup");
    expect(c.all(".aui-wizard__step").map((s) => s.getAttribute("aria-hidden"))).toEqual([null, "true", "true", "true"]);
    expect(c.all(".aui-wizard__seg").map((s) => s.getAttribute("data-state"))).toEqual(["current", "todo", "todo", "todo"]);
  });

  it("each kind of field: a labelled control with the right role, and its group's name", () => {
    const c = mount();
    expect(c.control("url").type).toBe("url");
    expect(c.control("url").classList.contains("aui-input--mono")).toBe(true);
    const events = c.field("events");
    expect(events.tagName).toBe("FIELDSET");
    expect(events.querySelector("legend")!.textContent).toBe("Events to send *");
    expect([...events.querySelectorAll("input")].map((x) => [x.type, x.value, x.checked])).toEqual([
      ["checkbox", "deal.created", true], ["checkbox", "deal.stage_changed", true], ["checkbox", "deal.won", false], ["checkbox", "contact.created", false],
    ]);
    expect(events.querySelector("label")!.getAttribute("for")).toBe(events.querySelector("input")!.id);
    expect(c.field("format").getAttribute("role")).toBe("radiogroup");
    expect(new Set([...c.field("format").querySelectorAll("input")].map((x) => `${x.type} ${x.name}`)).size).toBe(1);
    expect(c.q('[data-field="format"] .aui-wizard__segments')).not.toBeNull(); // short options: one segmented row
    expect(c.q('[data-field="events"] .aui-wizard__cards')).not.toBeNull(); // with descriptions: cards
    const sign = c.field("sign").querySelector("[role=switch]")!;
    expect(sign.getAttribute("aria-checked")).toBe("true");
    expect(sign.textContent).toContain("Sign each request");
  });
});

describe("Wizard: going through the steps", () => {
  it("Next checks the step: the message, the focus on the field, how many are announced; fixed, it goes on with the focus on the heading", () => {
    const c = mount();
    c.next();
    expect(c.heading()).toBe("Endpoint");
    expect(c.error("url")).toBe("Endpoint URL is required");
    expect(document.activeElement).toBe(c.control("url"));
    expect(c.q(".aui-wizard__live").textContent).toBe("1 field needs attention.");
    c.type("url", "example.com");
    expect(c.error("url")).toBe("Enter a full URL, starting with https://");
    c.type("url", URL_);
    expect(c.error("url")).toBeNull();
    c.next();
    expect(c.heading()).toBe("Events");
    expect(c.q(".aui-wizard__count").textContent).toBe("Step 2 of 4");
    expect(document.activeElement).toBe(c.open().querySelector(".aui-wizard__stepTitle"));
    expect(c.all(".aui-wizard__seg").map((s) => s.getAttribute("data-state"))).toEqual(["done", "current", "todo", "todo"]);
    c.back();
    expect(c.heading()).toBe("Endpoint");
    expect(c.control("url").value).toBe(URL_);
  });

  it("Enter in a one-line field is Next; the second click of a double-click never skips a step nor submits", () => {
    const onSubmit = vi.fn();
    const c = mount({ onSubmit });
    c.type("url", URL_);
    c.control("url").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    expect(c.heading()).toBe("Events");
    c.next();
    c.next();
    expect(c.heading()).toBe("Review");
    c.q(".aui-wizard__submit").dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 2 }));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("several choices: at least one when required, kept in the options' order; one choice; a switch", () => {
    const onSubmit = vi.fn();
    const c = mount({ onSubmit });
    c.type("url", URL_);
    c.next();
    c.pick("events", "deal.created", false);
    c.pick("events", "deal.stage_changed", false);
    c.next();
    expect(c.error("events")).toBe("Choose at least one");
    c.pick("events", "contact.created");
    c.pick("events", "deal.created");
    expect(c.error("events")).toBeNull();
    c.next();
    c.pick("format", "form");
    click(c.field("sign").querySelector("[role=switch]"));
    c.next();
    c.next();
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ approved: true, values: { ...VALUES, events: ["deal.created", "contact.created"], format: "form", sign: false } });
  });

  it("a pattern: the whole value has to match; its message; a pattern that isn't one is ignored", () => {
    const step = (f: object) => ({ data: { title: "T", steps: [{ id: "s", title: "S", fields: [{ id: "a", label: "Code", ...f }] }] } });
    const c = mount(step({ pattern: "[A-Z]{3}", patternMessage: "Three capitals" }));
    c.type("a", "ABCD");
    c.next();
    expect(c.error("a")).toBe("Three capitals");
    c.type("a", "ABC");
    c.next();
    expect(c.heading()).toBe("Review");
    const plain = mount(step({ pattern: "x", value: "y" }));
    plain.next();
    expect(plain.error("a")).toBe("Check the format");
    const bad = mount(step({ pattern: "(", value: "y" }));
    bad.next();
    expect(bad.heading()).toBe("Review");
  });

  it("the review: every answer in words, an empty one as Not set; Edit goes to its step, then back to the review", () => {
    const d = data();
    d.steps[0]!.fields.push({ id: "note", label: "Note" });
    const c = mount({ data: d }).review();
    expect(c.heading()).toBe("Review");
    expect(c.open().querySelector(".aui-wizard__stepDescription")!.textContent).toBe("Check your answers. Nothing is created until you confirm.");
    expect(c.all(".aui-wizard__group dt").map((x) => x.textContent)).toEqual(["Name", "Endpoint URL", "Note", "Events to send", "Payload format", "Retries", "Sign each request"]);
    expect(c.all(".aui-wizard__group dd").map((x) => x.textContent)).toEqual(["Deal sync", URL_, "Not set", "Deal created, Stage changed", "JSON", "3 times over 1 hour", "On"]);
    const edit = c.all(".aui-wizard__edit");
    expect(edit.map((b) => b.getAttribute("aria-label"))).toEqual(["Edit Endpoint", "Edit Events", "Edit Delivery"]);
    click(edit[1]!);
    expect(c.heading()).toBe("Events");
    expect(c.q(".aui-wizard__next").textContent).toBe("Back to review");
    c.pick("events", "deal.won");
    c.next();
    expect(c.heading()).toBe("Review");
    expect(c.el.textContent).toContain("Deal created, Stage changed, Deal won");
    expect(c.q(".aui-wizard__submit").textContent).toBe("Create webhook");
  });
});

describe("Wizard: submit and cancel", () => {
  it("onSubmit once with { approved, values }, aui-submit with the same detail, then the receipt", async () => {
    const onSubmit = vi.fn();
    const c = mount({ onSubmit }).review();
    c.next();
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ approved: true, values: VALUES });
    expect(c.events.filter(([n]) => n === "submit").map(([, d]) => d)).toEqual([onSubmit.mock.calls[0]![0]]);
    await tick();
    expect(c.phase()).toBe("done");
    expect(c.q("[role=status]").textContent).toContain("Webhook created");
    expect(c.q(".aui-wizard__receipt").textContent).toBe(`Deal sync · ${URL_} · Deal created, Stage changed`);
    expect(c.q("a.aui-wizard__link").getAttribute("href")).toBe("/settings/webhooks/wh_31/deliveries");
    expect(c.all("button, input")).toHaveLength(0);
  });

  it("busy while it runs: everything off, also the close button; a failure keeps the review and every answer, and the next press saves", async () => {
    const first = deferred();
    const onSubmit = vi.fn().mockReturnValueOnce(first.promise).mockResolvedValueOnce({ url: "/w/1" });
    const c = mount({ onSubmit }).review();
    c.next();
    c.next();
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(c.q(".aui-wizard__submit").textContent).toBe("Creating…");
    expect(c.all("button, input, select").every((x) => (x as HTMLInputElement).disabled)).toBe(true);
    first.reject(new Error("The endpoint didn't answer."));
    await tick();
    expect(c.q(".aui-wizard__error").textContent).toBe("The endpoint didn't answer.");
    expect(c.heading()).toBe("Review");
    c.next();
    await tick();
    expect(onSubmit).toHaveBeenLastCalledWith({ approved: true, values: VALUES });
    expect(c.q("a.aui-wizard__link").getAttribute("href")).toBe("/w/1");
  });

  it("submit checks every step again: an update that broke one opens it at the field", () => {
    const onSubmit = vi.fn();
    const c = mount({ onSubmit }).review();
    const d = data();
    d.steps[0]!.fields.push({ id: "secret", label: "Secret", required: true });
    c.handle.update({ data: d });
    expect(c.heading()).toBe("Review");
    c.next();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(c.heading()).toBe("Endpoint");
    expect(c.error("secret")).toBe("Secret is required");
    expect(document.activeElement).toBe(c.control("secret"));
    c.type("secret", "x");
    c.next();
    expect(c.heading()).toBe("Review"); // it came from there
  });

  it("cancel: the close button, also from the error state; onCancel once, then one line", async () => {
    const onCancel = vi.fn();
    const c = mount({ onCancel });
    c.cancel();
    await tick();
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(c.el.textContent).toBe("Cancelled. Nothing was created.");
    const e = mount({ onCancel, state: { kind: "error", text: "x" } });
    expect(e.q(".aui-wizard__cancel").textContent).toBe("Cancel the webhook setup");
    click(e.q(".aui-wizard__cancel"));
    await tick();
    expect(onCancel).toHaveBeenCalledTimes(2);
    expect(e.phase()).toBe("cancelled");
  });
});

describe("Wizard: what the user answered is never lost", () => {
  it("an update from the app keeps the step, the same nodes, and what the user changed; the rest takes the new values", () => {
    const c = mount();
    c.type("url", URL_);
    c.next();
    c.pick("events", "deal.won");
    const url = c.control("url");
    const d = data();
    d.steps[0]!.fields[0]!.value = "Renamed";
    d.steps[0]!.fields[1]!.value = "https://other.example";
    (d.steps[1]!.fields[0]!).value = [];
    d.steps[2]!.fields[1]!.value = "8";
    d.steps.unshift({ id: "intro", title: "Intro", fields: [{ id: "x", label: "X" }] });
    d.steps.pop();
    c.handle.update({ data: d, size: "compact" });
    expect(c.heading()).toBe("Events"); // the same step, now the third
    expect(c.q(".aui-wizard__count").textContent).toBe("Step 3 of 4");
    expect(c.control("url")).toBe(url);
    expect([c.control("name").value, url.value]).toEqual(["Renamed", URL_]);
    expect([...c.field("events").querySelectorAll("input")].map((x) => x.checked)).toEqual([true, true, true, false]);
  });

  it("loading and back: the step and the answers are there", () => {
    const c = mount();
    c.type("url", URL_);
    c.next();
    c.handle.update({ state: "loading" });
    c.handle.update({ state: "ready" });
    expect(c.heading()).toBe("Events");
    expect(c.control("url").value).toBe(URL_);
  });

  it("the open step is taken away: the nearest one left opens", () => {
    const c = mount();
    c.type("url", URL_);
    c.next();
    const d = data();
    d.steps.splice(1, 1);
    c.handle.update({ data: d });
    expect(c.heading()).toBe("Delivery");
  });
});

describe("Wizard: answer, flow events, labels, states, bad data", () => {
  it("answer: the receipt with its values, or the cancelled line; no button, callback or event", async () => {
    const onReady = vi.fn();
    const c = mount({ onReady, answer: { approved: true, values: { name: "Saved", url: URL_, events: ["deal.won"] } } });
    expect(c.q(".aui-wizard__receipt").textContent).toBe(`Saved · ${URL_} · Deal won`);
    await tick();
    expect([c.events, c.all("button"), onReady.mock.calls]).toEqual([[], [], []]);
    c.handle.update({ answer: { approved: false } });
    expect(c.el.textContent).toBe("Cancelled. Nothing was created.");
    c.handle.update({ answer: undefined });
    expect(c.phase()).toBe("idle");
  });

  it("flow events: each finished step once with its values, then submitted with all; never one marked sensitive, nor why it failed", async () => {
    const d = data();
    Object.assign(d.steps[0]!.fields[1]!, { sensitive: true });
    const c = mount({ data: d, onSubmit: () => Promise.reject(new Error("secret reason")) });
    await tick();
    c.type("url", URL_);
    c.next();
    c.back();
    c.next();
    c.next();
    c.next();
    c.next();
    await tick();
    const log = c.events.filter(([n]) => n === "track").map(([, x]) => x as { event: string; step?: string; stepIndex?: number; values?: object });
    expect(log.map((x) => [x.event, x.step, x.stepIndex, x.values])).toEqual([
      ["shown", undefined, undefined, undefined],
      ["step_done", "endpoint", 0, { name: "Deal sync" }],
      ["step_done", "events", 1, { events: VALUES.events }],
      ["step_done", "delivery", 2, { format: "json", retries: "3", sign: true }],
      ["submitted", undefined, undefined, { name: "Deal sync", events: VALUES.events, format: "json", retries: "3", sign: true }],
      ["failed", undefined, undefined, undefined],
    ]);
    expect(JSON.stringify(log)).not.toMatch(/api\.example|secret reason/);
  });

  it("every word can be changed", () => {
    const d = data();
    for (const k of ["reviewTitle", "submitLabel", "cancelLabel"] as const) delete d[k];
    const c = mount({ data: d, labels: { step: "Paso {step} de {steps}", next: "Siguiente", back: "Atrás", review: "Revisar", edit: "Editar", editStep: "Editar {step}", on: "Sí", submit: "Crear", cancel: "Cancelar", reviewText: "Mira." } });
    expect(c.q(".aui-wizard__count").textContent).toBe("Paso 1 de 4");
    expect(c.q(".aui-wizard__close").getAttribute("aria-label")).toBe("Cancelar");
    c.review();
    expect(c.heading()).toBe("Revisar");
    expect(c.q(".aui-wizard__edit").getAttribute("aria-label")).toBe("Editar Endpoint");
    expect(c.all("dd").at(-1)!.textContent).toBe("Sí");
    expect(c.q(".aui-wizard__submit").textContent).toBe("Crear");
    expect(c.q(".aui-wizard__back").textContent).toBe("Atrás");
  });

  it("loading: bones, no control; bad data draws without throwing, at most 8 steps of 12 fields, and it says how many more", async () => {
    const l = mount({ state: "loading" });
    expect(l.all("button, input")).toHaveLength(0);
    expect(l.q("[role=status]").textContent).toContain("Loading…");
    await captureWarnings(() => {
      for (const d of [undefined, null, {}, { title: 1, steps: "x" }, { title: "T", steps: [null, { id: "a" }, { title: "b" }] }, { title: "T", steps: [{ id: "a", title: "A", fields: 4 }, { id: "a", title: "Again" }] }]) {
        expect(mount({ data: d as never }).q(".aui").getAttribute("data-state")).toBe("ready");
      }
      const field = (i: number) => ({ id: `f${i}`, label: `F${i}` });
      const many = mount({ data: { title: "T", steps: Array.from({ length: 9 }, (_, i) => ({ id: `s${i}`, title: `S${i}`, fields: Array.from({ length: 40 }, (_, j) => field(i * 100 + j)) })) } });
      expect(many.all(".aui-wizard__step")).toHaveLength(9);
      expect(many.all("[data-field]")).toHaveLength(96);
      expect(many.q(".aui-wizard__count").textContent).toBe("Step 1 of 9");
      expect(many.all(".aui-more__rest").map((x) => x.textContent)).toEqual([...Array(8).fill("and 28 more"), "and 1 more"]);
      const odd = mount({ data: { title: "T", steps: [{ id: "s", title: "S", fields: [{ id: "c", label: "C", type: "checks", value: "x", options: [{ value: "x", label: "X" }, { value: "x", label: "Y" }] }, { id: "t", label: "T", type: "toggle", value: "yes" }, { id: "o", label: "O", type: "choice", value: "gone", options: "no" }] as never }] } });
      expect(odd.all('[data-field="c"] input')).toHaveLength(1);
      odd.next();
      expect(odd.all("dd").map((x) => x.textContent)).toEqual(["None", "Off", "Not set"]);
    });
  });

  it("its data validates, and its reports say what to pass on", () => {
    expect(validate("Wizard", data())).toEqual([]);
    expect(Wizard.def.reports.map((r) => [r.from, r.means])).toEqual([["onSubmit", "submitted"], ["onCancel", "cancelled"]]);
  });
});

describe("Wizard: the app's answer about single fields", () => {
  const refuse = (fields: Record<string, string>) => vi.fn<NonNullable<WizardProps["onSubmit"]>>().mockResolvedValueOnce({ status: "failed", message: "Two things to fix.", fields }).mockResolvedValueOnce(undefined);

  it("opens the first step with one, the focus on the message; Next goes to the next one, then back to the review", async () => {
    const onSubmit = refuse({ retries: "Your plan allows 3 hours at most.", url: "This endpoint answered 404." });
    const c = mount({ onSubmit }).review();
    c.q(".aui-wizard__submit").focus();
    c.next();
    await tick();
    expect(c.heading()).toBe("Endpoint");
    expect(c.error("url")).toBe("This endpoint answered 404.");
    expect(document.activeElement).toBe(c.field("url").querySelector("[data-field-error]"));
    expect(c.q(".aui-wizard__error").textContent).toBe("Two things to fix.");
    c.type("url", `${URL_}/2`);
    expect(c.error("url")).toBeNull();
    c.next();
    expect([c.heading(), c.error("retries")]).toEqual(["Delivery", "Your plan allows 3 hours at most."]);
    c.next();
    expect(c.heading()).toBe("Review");
    expect(c.q(".aui-wizard__review").textContent, "left as it is: the review says so too").toContain("Your plan allows 3 hours at most.");
    c.next();
    await tick();
    expect(onSubmit).toHaveBeenLastCalledWith({ approved: true, values: { ...VALUES, url: `${URL_}/2` } });
    expect(c.phase()).toBe("done");
  });

  it("on choices and a switch too; one for a field it doesn't have shows below the review", async () => {
    const c = mount({ onSubmit: refuse({ events: "deal.won needs the Pro plan.", sign: "Signing is off.", team: "Your team is full." }) }).review();
    c.next();
    await tick();
    expect([c.heading(), c.error("events"), c.error("sign")]).toEqual(["Events", "deal.won needs the Pro plan.", "Signing is off."]);
    expect(c.el.textContent).toContain("Your team is full.");
    c.pick("events", "deal.won");
    click(c.field("sign").querySelector("[role=switch]")!);
    expect([c.error("events"), c.error("sign")]).toEqual([null, null]);
  });

  it("no answer isn't a failure; and cancelled after a failure it doesn't say that nothing was created", async () => {
    const t = mount({ onSubmit: () => Promise.reject(Object.assign(new Error("timeout"), { name: "TimeoutError" })) }).review();
    t.next();
    await tick();
    expect(t.el.textContent).toContain("We don't know if it went through");
    const c = mount({ onSubmit: () => { throw new Error(""); } }).review();
    c.next();
    expect(c.q(".aui-wizard__error").textContent).toBe("Couldn't save. Try again.");
    c.cancel();
    expect(c.el.textContent).toBe("Cancelled.");
  });
});

describe("Wizard: what the agent is told", () => {
  it("the step the user is on, what they changed and what is missing, never a value in the sentence nor a sensitive one at all", async () => {
    const d = data();
    Object.assign(d.steps[0]!.fields[1]!, { sensitive: true });
    const c = mount({ data: d });
    expect(c.handle.screen()).toEqual({ component: "Wizard", phase: "ready", shown: { step: "endpoint" }, text: 'The user is on step 1 of 4, "Endpoint", of "New webhook". Still to fill in or correct: Endpoint URL.' });
    c.type("name", "Mine");
    c.review();
    const now = c.handle.screen();
    expect(now.text).toBe('The user is checking every answer of "New webhook" before it is sent. They changed: Name, Endpoint URL.');
    expect(now).toMatchObject({ shown: { step: "review" }, edited: { name: { from: "Deal sync", to: "Mine" } } });
    expect(JSON.stringify(now)).not.toContain("api.example");
    c.next();
    await tick();
    expect(c.handle.screen()).toMatchObject({ phase: "done", text: 'The user approved "New webhook".' });
  });
});

describe("Wizard: the height of a step", () => {
  const height = (props: Partial<WizardProps> = {}) => mount(props).q(".aui-wizard__stage").getAttribute("data-height");
  it("the same for all by default, so the buttons stay in place; stepHeight \"own\" gives each its own; anything else is the default", () => {
    expect([height(), height({ stepHeight: "tallest" }), height({ stepHeight: "own" }), height({ stepHeight: "x" as never })]).toEqual([null, null, "own", null]);
  });
  it("can be changed while it is open, and keeps what was typed", () => {
    const w = mount();
    w.type("url", URL_);
    w.handle.update({ stepHeight: "own" });
    expect([w.q(".aui-wizard__stage").getAttribute("data-height"), w.control("url").value]).toEqual(["own", URL_]);
  });
  it("on the tag it is a plain word: step-height=\"own\"", async () => {
    await import("../../src/elements/index.ts");
    const el = document.createElement("aui-wizard") as HTMLElement & { props: WizardProps };
    el.setAttribute("step-height", "own");
    document.body.append(el);
    expect(el.props.stepHeight).toBe("own");
  });
});

describe("Wizard: a step the user can skip", () => {
  const optional = () => {
    const d = data();
    d.steps[1]!.optional = true;
    d.steps[1]!.fields[0]!.required = true;
    return d;
  };
  const skip = (c: ReturnType<typeof mount>) => c.q<HTMLButtonElement>(".aui-wizard__skip");

  it("has a Skip button, only there; what was in it is not sent, and the review says Skipped", async () => {
    const onSubmit = vi.fn();
    const c = mount({ data: optional(), onSubmit });
    expect(skip(c)).toBeNull();
    c.type("url", URL_);
    c.next();
    expect([c.heading(), skip(c)!.textContent, c.q(".aui-wizard__optional").textContent]).toEqual([data().steps[1]!.title, "Skip", "Optional"]);
    click(skip(c)!);
    expect(c.heading()).toBe(data().steps[2]!.title);
    c.next();
    expect(c.all(".aui-wizard__group")[1]!.querySelector(".aui-wizard__skipped")!.textContent).toBe("Skipped");
    c.next();
    await tick();
    const { values } = onSubmit.mock.calls[0]![0];
    for (const f of data().steps[1]!.fields) expect(values).not.toHaveProperty(f.id);
    expect(values).toHaveProperty("url", URL_);
    expect(c.events.filter(([n, x]) => n === "track" && (x as { event: string }).event === "step_skipped")).toHaveLength(1);
  });

  it("Next still checks the step; going back and filling it in takes it up again", async () => {
    const onSubmit = vi.fn();
    const d = optional();
    delete d.steps[1]!.fields[0]!.value;
    const c = mount({ data: d, onSubmit });
    c.type("url", URL_);
    c.next();
    c.next();
    expect(c.heading()).toBe(d.steps[1]!.title);
    click(skip(c)!);
    c.back();
    c.pick("events", "deal.created");
    c.next();
    c.next();
    c.next();
    await tick();
    expect(onSubmit.mock.calls[0]![0].values.events).toEqual(["deal.created"]);
  });
});

describe("Wizard: a choice with more than 8 options", () => {
  const LANDS = ["Austria", "Belgium", "Canada", "Denmark", "Estonia", "Finland", "Germany", "Hungary", "Iceland", "Japan"].map((label) => ({ value: label.slice(0, 2).toLowerCase(), label }));
  it("is a field to search in, and the review says the option's name", () => {
    const d: WizardData = { title: "T", steps: [{ id: "a", title: "A", fields: [{ id: "land", label: "Country", type: "select", required: true, options: LANDS }] }] };
    const c = mount({ data: d });
    const input = c.control("land");
    expect(input.getAttribute("role")).toBe("combobox");
    input.focus();
    input.value = "Japan";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.blur();
    c.next();
    expect(c.q(".aui-wizard__values dd").textContent).toBe("Japan");
  });
});
