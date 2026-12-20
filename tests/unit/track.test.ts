// Flow events, the core part: ComponentDef.tracks + ctx.track(name, extra). Each event fires as a bubbling,
// composed, not cancelable aui-track DOM event and onTrack(detail), with the same detail object:
// { component, flowId, event, at, msSinceShown, step?, outcome?, values? }.
// Uses a small test-only component ("Wizard") with form fields, so values and the sensitive rules are covered here.
import { describe, expect, it, vi } from "vitest";
import { defineComponent } from "../../src/core/define.ts";
import { h, patch } from "../../src/core/dom.ts";
import type { BaseProps, TrackDetail } from "../../src/core/types.ts";
import { captureWarnings, click, tick } from "./helpers.ts";

interface Field { id: string; label: string; type?: "text" | "password"; sensitive?: boolean }
interface WizardData { title: string; fields: Field[] }
type WizardProps = BaseProps<WizardData>;

const Wizard = defineComponent<WizardData, never, WizardProps>({
  name: "Wizard", tag: "aui-wizard", block: "wizard", kind: "input",
  meta: { title: "Wizard", whenToUse: "", whenNotToUse: "", mobile: "same" },
  parts: ["field", "next"],
  labels: {},
  events: {},
  tracks: {
    shown: { doc: "First shown with its data." },
    step_opened: { doc: "A step was opened.", perStep: true },
    submitted: { doc: "The user submitted.", ends: true },
    cancelled: { doc: "The user cancelled.", ends: true },
    tried: { doc: "The user tried.", perAttempt: true },
    left: { doc: "Removed before it ended.", ends: true },
  },
  reports: [],
  render(ctx) {
    if (ctx.view !== "ready") return;
    patch(ctx.root,
      h("h3", {}, ctx.data.title),
      ctx.data.fields.map((f) => h("input", { key: f.id, name: f.id, type: f.type ?? "text", class: ctx.part("field") })),
      h("button", { type: "button", class: "open-a", onclick: () => ctx.track("step_opened", { step: "a", stepIndex: 0 }) }, "a"),
      h("button", { type: "button", class: "open-b", onclick: () => ctx.track("step_opened", { step: "b", stepIndex: 1 }) }, "b"),
      h("button", { type: "button", class: "submit", onclick: () => ctx.track("submitted", { values: true }) }, "Submit"),
      h("button", { type: "button", class: "submit-explicit", onclick: () => ctx.track("submitted", { values: { company: "Acme", ssn: "123", pw: "x" } }) }, "Submit"),
      h("button", { type: "button", class: "try", onclick: () => ctx.track("tried") }, "Try"),
      h("button", { type: "button", class: "cancel", onclick: () => ctx.track("cancelled") }, "Cancel"),
      h("button", { type: "button", class: "bogus", onclick: () => ctx.track("not_listed") }, "?"));
  },
});

const data = (): WizardData => ({
  title: "Sign up",
  fields: [
    { id: "company", label: "Company" },
    { id: "pw", label: "Password", type: "password" },
    { id: "ssn", label: "SSN", sensitive: true },
  ],
});
const host = () => { const el = document.createElement("div"); document.body.append(el); return el; };
const fill = (el: HTMLElement, name: string, value: string) => { el.querySelector<HTMLInputElement>(`input[name="${name}"]`)!.value = value; };

/** Mounts with onTrack and a document listener; returns both logs. */
function mountLogged(props: Partial<WizardProps> = {}) {
  const el = host();
  const calls: TrackDetail[] = [];
  const events: CustomEvent<TrackDetail>[] = [];
  const listen = (e: Event) => events.push(e as CustomEvent<TrackDetail>);
  document.addEventListener("aui-track", listen);
  const handle = Wizard.mount(el, { data: data(), onTrack: (d) => { calls.push(d); }, ...props });
  return { el, handle, calls, events, stop: () => document.removeEventListener("aui-track", listen) };
}

describe("ctx.track: the detail", () => {
  it("shown fires once, after mount (a listener added right after mount hears it), with component, flowId, at, msSinceShown 0", async () => {
    const { calls, events, stop } = mountLogged();
    expect(calls).toEqual([]); // not during mount
    await tick();
    stop();
    expect(calls.map((c) => c.event)).toEqual(["shown"]);
    const d = calls[0]!;
    expect(d.component).toBe("Wizard");
    expect(typeof d.flowId).toBe("string");
    expect(d.flowId.length).toBeGreaterThanOrEqual(16);
    expect(Math.abs(d.at - Date.now())).toBeLessThan(1000);
    expect(d.msSinceShown).toBe(0);
    expect(d.surface).toBe("card"); // not a canvas: always a card
    expect(events).toHaveLength(1);
  });

  it("aui-track bubbles, is composed, is not cancelable; onTrack gets the very same detail object", async () => {
    const { el, calls, events, stop } = mountLogged();
    await tick();
    click(el.querySelector(".cancel"));
    stop();
    const e = events.at(-1)!;
    expect(e.type).toBe("aui-track");
    expect(e.bubbles).toBe(true);
    expect(e.composed).toBe(true);
    expect(e.cancelable).toBe(false);
    expect(calls.at(-1)).toBe(e.detail);
  });

  it("msSinceShown counts from shown", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const { el, calls } = mountLogged();
      await Promise.resolve();
      await Promise.resolve();
      vi.setSystemTime(Date.now() + 1500);
      click(el.querySelector(".cancel"));
      expect(calls.at(-1)!.event).toBe("cancelled");
      expect(calls.at(-1)!.msSinceShown).toBeGreaterThanOrEqual(1500);
      expect(calls.at(-1)!.msSinceShown).toBeLessThan(1600);
    } finally { vi.useRealTimers(); }
  });

  it("one flowId per mounted instance: stable across update() and surface switches; another mount gets another", async () => {
    const { el, handle, calls } = mountLogged();
    await tick();
    handle.update({ data: { ...data(), title: "Changed" }, size: "compact" });
    handle.update({ size: "full" });
    click(el.querySelector(".open-a"));
    expect(new Set(calls.map((c) => c.flowId)).size).toBe(1);
    const other = mountLogged();
    await tick();
    expect(other.calls[0]!.flowId).not.toBe(calls[0]!.flowId);
  });

  it("an ending event carries outcome (its name); others don't; step and stepIndex are passed through", async () => {
    const { el, calls } = mountLogged();
    await tick();
    click(el.querySelector(".open-a"));
    click(el.querySelector(".cancel"));
    expect(calls[1]).toMatchObject({ event: "step_opened", step: "a", stepIndex: 0 });
    expect(calls[1]!.outcome).toBeUndefined();
    expect("stepIndex" in calls[2]!).toBe(false);
    expect(calls[2]).toMatchObject({ event: "cancelled", outcome: "cancelled" });
  });
});

describe("ctx.track: once per flow", () => {
  it("each event fires at most once per flow; a perStep event once per step", async () => {
    const { el, calls } = mountLogged();
    await tick();
    click(el.querySelector(".open-a"));
    click(el.querySelector(".open-a"));
    click(el.querySelector(".open-b"));
    click(el.querySelector(".open-b"));
    click(el.querySelector(".cancel"));
    click(el.querySelector(".cancel"));
    expect(calls.map((c) => `${c.event}${c.step ? `:${c.step}` : ""}`)).toEqual(["shown", "step_opened:a", "step_opened:b", "cancelled"]);
  });

  it("a perAttempt event fires each time, with the same detail as the others", async () => {
    const { el, calls } = mountLogged();
    await tick();
    for (let i = 0; i < 3; i++) click(el.querySelector(".try"));
    expect(calls.map((c) => c.event)).toEqual(["shown", "tried", "tried", "tried"]);
    expect(Object.keys(calls[3]!).sort()).toEqual(Object.keys(calls[0]!).sort());
  });

  it("an event not in the definition's tracks: a dev warning, and nothing fires", async () => {
    const { el, calls } = mountLogged();
    await tick();
    const warnings = await captureWarnings(() => click(el.querySelector(".bogus")));
    expect(warnings.some((w) => w.includes("Wizard") && w.includes("not_listed") && w.includes("tracks"))).toBe(true);
    expect(calls.map((c) => c.event)).toEqual(["shown"]);
  });

  it("left fires on destroy when the flow was shown and didn't end; it reaches a document listener even once the element is detached", async () => {
    const { el, handle, calls, events, stop } = mountLogged();
    await tick();
    el.remove(); // an SPA removes the host first (React does), then destroys
    handle.destroy();
    stop();
    expect(calls.map((c) => c.event)).toEqual(["shown", "left"]);
    expect(calls[1]!.outcome).toBe("left");
    expect(events.map((e) => e.detail.event)).toEqual(["shown", "left"]);
  });

  it("no left after an ending event, and none when it was never shown (destroyed before the first microtask)", async () => {
    const a = mountLogged();
    await tick();
    click(a.el.querySelector(".submit"));
    a.handle.destroy();
    expect(a.calls.map((c) => c.event)).toEqual(["shown", "submitted"]);
    const b = mountLogged();
    b.handle.destroy();
    await tick();
    expect(b.calls).toEqual([]);
  });

  it("not shown in loading: shown waits for the first ready", async () => {
    const { handle, calls } = mountLogged({ state: "loading" });
    await tick();
    expect(calls).toEqual([]);
    handle.update({ state: "ready" });
    await tick();
    expect(calls.map((c) => c.event)).toEqual(["shown"]);
  });

  it("shown waits for data: mounted without it (a web component before its data property), shown fires when the data comes", async () => {
    const { handle, calls } = mountLogged({ data: undefined });
    await tick();
    expect(calls).toEqual([]);
    handle.update({ data: data() });
    await tick();
    expect(calls.map((c) => c.event)).toEqual(["shown"]);
  });

  it("an onTrack that throws doesn't break the component (dev warning)", async () => {
    const el = host();
    const warnings = await captureWarnings(async () => {
      Wizard.mount(el, { data: data(), onTrack: () => { throw new Error("boom"); } });
      await tick();
      click(el.querySelector(".cancel"));
    });
    expect(warnings.some((w) => w.includes("onTrack") && w.includes("boom"))).toBe(true);
  });
});

describe("values", () => {
  it("values: true collects the fields the user entered, never a password field or a field the data marks sensitive", async () => {
    const { el, calls } = mountLogged();
    await tick();
    fill(el, "company", "Acme");
    fill(el, "pw", "hunter2");
    fill(el, "ssn", "123-45-6789");
    click(el.querySelector(".submit"));
    expect(calls.at(-1)!.values).toEqual({ company: "Acme" });
    expect(JSON.stringify(calls)).not.toContain("hunter2");
    expect(JSON.stringify(calls)).not.toContain("123-45-6789");
  });

  it("explicit values go through the same rules", async () => {
    const { el, calls } = mountLogged();
    await tick();
    click(el.querySelector(".submit-explicit"));
    expect(calls.at(-1)!.values).toEqual({ company: "Acme" });
  });

  it("no values key when there is nothing to send", async () => {
    const { el, calls } = mountLogged({ data: { title: "x", fields: [{ id: "pw", label: "P", type: "password" }] } });
    await tick();
    click(el.querySelector(".submit"));
    expect("values" in calls.at(-1)!).toBe(false);
  });
});

describe("redact(detail)", () => {
  it("changes what is sent: the DOM event and onTrack both get the redacted detail", async () => {
    const { el, calls, events, stop } = mountLogged({
      redact: (d) => ({ ...d, values: d.values ? { company: "[company]" } : undefined }),
    });
    await tick();
    fill(el, "company", "Acme");
    click(el.querySelector(".submit"));
    stop();
    expect(calls.at(-1)!.values).toEqual({ company: "[company]" });
    expect(events.at(-1)!.detail).toBe(calls.at(-1));
  });

  it("returning null drops the event (no DOM event, no onTrack); the event still counts as fired", async () => {
    const { el, calls, events, stop } = mountLogged({ redact: (d) => (d.event === "cancelled" ? null : d) });
    await tick();
    click(el.querySelector(".cancel"));
    stop();
    expect(calls.map((c) => c.event)).toEqual(["shown"]);
    expect(events.map((e) => e.detail.event)).toEqual(["shown"]);
  });

  it("a redact that throws drops the event (never send what the app wanted changed)", async () => {
    const { el, calls } = mountLogged({ redact: (d) => { if (d.event === "cancelled") throw new Error("x"); return d; } });
    await tick();
    await captureWarnings(() => click(el.querySelector(".cancel")));
    expect(calls.map((c) => c.event)).toEqual(["shown"]);
  });
});

describe("no tracks", () => {
  it("a definition without tracks fires no aui-track at all", async () => {
    const Plain = defineComponent<{ t: string }, never, BaseProps<{ t: string }>>({
      name: "Plain", tag: "aui-plain", kind: "read-only", meta: { title: "", whenToUse: "", whenNotToUse: "", mobile: "same" },
      parts: [], labels: {}, events: {}, reports: [], render(ctx) { patch(ctx.root, h("p", {}, ctx.data.t)); },
    });
    const seen = vi.fn();
    document.addEventListener("aui-track", seen);
    const handle = Plain.mount(host(), { data: { t: "x" } });
    await tick();
    handle.destroy();
    document.removeEventListener("aui-track", seen);
    expect(seen).not.toHaveBeenCalled();
  });
});

// The holes an independent check found in the values filter, with a component that has every kind of secret field.
describe("values: what is never sent", () => {
  interface AccountData { title: string; fields: { id?: string; label: string; sensitive?: boolean }[] }
  const Account = defineComponent<AccountData, never, BaseProps<AccountData>>({
    name: "Account", tag: "aui-account", kind: "input",
    meta: { title: "Account", whenToUse: "", whenNotToUse: "", mobile: "same" },
    parts: [], labels: {}, events: {},
    tracks: { shown: { doc: "Shown." }, submitted: { doc: "Submitted.", ends: true } },
    reports: [],
    render(ctx) {
      if (ctx.view !== "ready") return;
      patch(ctx.root,
        h("input", { key: "pw", name: "pw", type: "password" }),
        h("button", { type: "button", class: "show", onclick: () => { ctx.root.querySelector<HTMLInputElement>('[name="pw"]')!.type = "text"; } }, "Show password"),
        h("input", { key: "company", name: "company", type: "text" }),
        h("input", { key: "otp", name: "otp", type: "text", autocomplete: "one-time-code" }),
        h("input", { key: "card", name: "card", type: "text", autocomplete: "billing cc-number" }),
        h("input", { key: "newpw", name: "newpw", type: "text", autocomplete: "new-password" }),
        h("input", { key: "note", name: "note", type: "text", "data-sensitive": "" }),
        // Fields drawn from the data: keyed by label, the way some components do.
        ctx.data.fields.map((f) => h("input", { key: f.label, name: f.id ?? f.label, type: "text" })),
        h("button", { type: "button", class: "submit", onclick: () => ctx.track("submitted", { values: true }) }, "Save"),
        h("button", { type: "button", class: "nested", onclick: () => ctx.track("submitted", { values: { company: "Acme", account: { pw: "hunter2", ssn: "123-45-6789", plan: "pro", deep: { ssn: "x" } } } }) }, "Save"));
    },
  });
  const fill = (el: HTMLElement, name: string, value: string) => { el.querySelector<HTMLInputElement>(`input[name="${name}"]`)!.value = value; };

  async function run(data: AccountData, act: (el: HTMLElement) => void) {
    const el = host();
    const log: TrackDetail[] = [];
    Account.mount(el, { data, onTrack: (d) => { log.push(d); } });
    await tick();
    for (const n of ["pw", "company", "otp", "card", "newpw", "note"]) fill(el, n, `${n}-secret`);
    for (const f of data.fields) fill(el, f.id ?? f.label, `${f.label}-value`);
    act(el);
    return log.at(-1)!;
  }

  it("(A) a password field the user switched to text (show password) is still never sent; nor autocomplete current-password / new-password / one-time-code / cc-*, nor data-sensitive", async () => {
    const d = await run({ title: "x", fields: [] }, (el) => {
      click(el.querySelector(".show"));
      expect(el.querySelector<HTMLInputElement>('[name="pw"]')!.type).toBe("text");
      click(el.querySelector(".submit"));
    });
    expect(d.values).toEqual({ company: "company-secret" });
  });

  it("(B) nested values are filtered at every depth, by key and by path", async () => {
    const d = await run({ title: "x", fields: [{ id: "ssn", label: "SSN", sensitive: true }] }, (el) => click(el.querySelector(".nested")));
    expect(d.values).toEqual({ company: "Acme", account: { plan: "pro", deep: {} } });
    expect(JSON.stringify(d)).not.toContain("hunter2");
    expect(JSON.stringify(d)).not.toContain("123-45-6789");
  });

  it("(C) a field marked sensitive: true without an id, name, key or field is never sent, however the component keys it", async () => {
    const warnings = await captureWarnings(async () => {
      const d = await run({ title: "x", fields: [{ label: "Tax number", sensitive: true }, { label: "Team" }] }, (el) => click(el.querySelector(".submit")));
      expect(JSON.stringify(d)).not.toContain("Tax number-value");
    });
    expect(warnings.some((w) => w.includes("Account") && w.includes("sensitive"))).toBe(true);
  });
});
