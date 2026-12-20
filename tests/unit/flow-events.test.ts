// The user goes through each component's flow with an app listening to aui-track / onTrack. Each
// flow event fires once, in order, with one flowId, timing and (where there are fields) values; never a password or a
// field marked sensitive (tests/unit/track.test.ts). With nobody listening, nothing is sent anywhere.
import { afterEach, describe, expect, it, vi } from "vitest";
import { Confirm, KpiTiles, OnboardingCanvas, type OnboardingCanvasData, type TrackDetail } from "../../src/index.ts";
import { fixtures as confirmFixtures } from "../../src/components/confirm/fixtures.ts";
import { fixtures as kpiFixtures } from "../../src/components/kpi-tiles/fixtures.ts";
import { fixtures as onbFixtures } from "../../src/components/onboarding-canvas/fixtures.ts";
import { click, tick } from "./helpers.ts";

const host = () => { const el = document.createElement("div"); document.body.append(el); return el; };
const q = <T extends Element = HTMLElement>(el: Element, sel: string) => el.querySelector<T>(sel)!;
const still = { motion: "none" as const };
const names = (log: TrackDetail[]) => log.map((d) => `${d.event}${d.step ? `:${d.step}` : ""}`);
/** event:step@stepIndex/surface, to check where each event happened. */
const where = (log: TrackDetail[]) => log.map((d) => `${d.event}${d.step ? `:${d.step}@${d.stepIndex}` : ""}/${d.surface}`);
const type = (input: HTMLInputElement, value: string) => {
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
};
const open = vi.spyOn(window, "open").mockImplementation(() => null);
afterEach(() => { open.mockClear(); });

/** Every flow event that reaches the document, as an app listening with addEventListener sees it. */
function listen() {
  const seen: TrackDetail[] = [];
  const fn = (e: Event) => seen.push((e as CustomEvent<TrackDetail>).detail);
  document.addEventListener("aui-track", fn);
  return { seen, stop: () => document.removeEventListener("aui-track", fn) };
}

describe("KpiTiles: shown, link_clicked", () => {
  it("defines its flow events with a meaning each", () => {
    expect(Object.keys(KpiTiles.def.tracks!)).toEqual(["shown", "link_clicked"]);
    for (const t of Object.values(KpiTiles.def.tracks!)) expect(t.doc.length).toBeGreaterThan(10);
  });

  it("fires shown, then link_clicked once (even when the app handles the link)", async () => {
    const el = host();
    const log: TrackDetail[] = [];
    KpiTiles.mount(el, { data: structuredClone(kpiFixtures.default), theme: still, onTrack: (d) => { log.push(d); }, onLinkClick: () => false });
    await tick();
    click(q(el, ".aui-kpi__link"));
    click(q(el, ".aui-kpi__link"));
    expect(names(log)).toEqual(["shown", "link_clicked"]);
    expect(log[0]!.component).toBe("KpiTiles");
    expect(log.map((d) => d.surface)).toEqual(["card", "card"]);
    expect(log[1]!.flowId).toBe(log[0]!.flowId);
    expect(log[1]!.outcome).toBeUndefined();
  });
});

describe("Confirm: shown, confirmed / cancelled, failed", () => {
  it("defines its flow events; confirmed and cancelled end the flow", () => {
    const t = Confirm.def.tracks!;
    expect(Object.keys(t)).toEqual(["shown", "confirmed", "failed", "unconfirmed", "partial", "cancelled"]);
    expect(t.confirmed!.ends && t.cancelled!.ends).toBe(true);
    expect([t.failed!.ends, t.unconfirmed!.ends, t.partial!.ends], "the card stays open").toEqual([undefined, undefined, undefined]);
    expect([t.confirmed!.perAttempt, t.failed!.perAttempt, t.cancelled!.perAttempt]).toEqual([true, true, undefined]);
  });

  /** A card whose save the test settles: press Confirm, then ok() or no(reason). */
  const attempts = async (props: object = {}) => {
    const el = host(), log: TrackDetail[] = [];
    let ok!: (v?: unknown) => void, no!: (reason?: unknown) => void;
    const handle = Confirm.mount(el, {
      data: structuredClone(confirmFixtures.default), theme: still, onTrack: (d) => { log.push(d); },
      onSubmit: () => new Promise<any>((a, b) => { ok = a; no = b; }), ...props,
    });
    await tick();
    const press = () => click(q(el, ".aui-confirm__confirm"));
    return { el, log, handle, press, ok: async () => { ok(); await tick(); }, no: async (reason?: unknown) => { no(reason); await tick(); } };
  };

  it("a rejected save: failed, after its confirmed; again for each attempt; none for the one that goes through", async () => {
    const c = await attempts();
    const { seen, stop } = listen();
    for (let i = 0; i < 2; i++) {
      c.press();
      expect(names(c.log).at(-1), "not before the save is rejected").toBe("confirmed");
      await c.no(new Error("No"));
    }
    expect(names(c.log)).toEqual(["shown", "confirmed", "failed", "confirmed", "failed"]);
    c.press();
    await c.ok();
    c.handle.destroy();
    stop();
    expect(names(c.log)).toEqual(["shown", "confirmed", "failed", "confirmed", "failed", "confirmed"]);
    expect(seen).toEqual(c.log.slice(1)); // aui-track: the same details
    expect(new Set(c.log.map((d) => d.flowId)).size).toBe(1);
    expect(c.log.filter((d) => d.event === "failed").map((d) => d.outcome)).toEqual([undefined, undefined]);
  });

  it("a callback that throws at once: the same", async () => {
    const c = await attempts({ onSubmit: () => { throw new Error("No"); } });
    c.press(); c.press();
    expect(names(c.log)).toEqual(["shown", "confirmed", "failed", "confirmed", "failed"]);
  });

  it("never says why: not the error's text, whatever the app rejects with", async () => {
    const why = "Card of Dana Example was declined";
    const fields = ["component", "flowId", "event", "at", "msSinceShown", "surface"];
    for (const reason of [new Error(why), why, { message: why, reason: why }, undefined]) {
      const c = await attempts({ data: structuredClone(confirmFixtures.destructive) });
      type(q<HTMLInputElement>(c.el, ".aui-confirm__input"), "delete");
      c.press();
      await c.no(reason);
      const failed = c.log.at(-1)!;
      expect(failed.event).toBe("failed");
      expect(Object.keys(failed)).toEqual(fields);
      expect(JSON.stringify(c.log)).not.toMatch(/Dana|declined|"delete"/);
    }
  });

  it("removed, or answered by the app, while the save runs: nothing more, however it ends", async () => {
    for (const end of ["ok", "no"] as const) {
      for (const change of [(h: Awaited<ReturnType<typeof attempts>>["handle"]) => h.destroy(), (h) => h.update({ answer: { confirmed: true } }), (h) => h.update({ answer: { confirmed: false } })] as ((h: Awaited<ReturnType<typeof attempts>>["handle"]) => void)[]) {
        const c = await attempts();
        c.press();
        change(c.handle);
        await c[end](new Error("No"));
        expect(names(c.log)).toEqual(["shown", "confirmed"]);
      }
    }
  });

  it("a rejected cancel isn't a failed save: no failed; confirming after it is one", async () => {
    const c = await attempts({ onCancel: () => Promise.reject(new Error("No")) });
    click(q(c.el, ".aui-confirm__cancel"));
    await tick();
    expect(names(c.log)).toEqual(["shown", "cancelled"]);
    c.press();
    await c.no(new Error("No"));
    expect(names(c.log)).toEqual(["shown", "cancelled", "confirmed", "failed"]);
  });

  it("redact sees it like the others: null drops it, a change is what listeners get", async () => {
    const c = await attempts({ redact: (d: TrackDetail) => (d.event === "failed" ? null : d) });
    const { seen, stop } = listen();
    c.press(); await c.no("No");
    expect(names(c.log)).toEqual(["shown", "confirmed"]);
    const other = await attempts({ redact: (d: TrackDetail) => ({ ...d, flowId: "x" }) });
    other.press(); await other.no("No");
    stop();
    expect(names(seen)).toEqual(["confirmed", "shown", "confirmed", "failed"]);
    expect(seen.at(-1)!.flowId).toBe("x");
  });

  it("shown → confirmed, with the time to decide (msSinceShown) and outcome; the typed confirmation word is not sent", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const el = host();
      const { seen, stop } = listen();
      const onTrack = vi.fn();
      Confirm.mount(el, { data: structuredClone(confirmFixtures.destructive), theme: still, onTrack });
      await Promise.resolve(); await Promise.resolve();
      vi.setSystemTime(Date.now() + 4200);
      type(q<HTMLInputElement>(el, ".aui-confirm__input"), "delete");
      click(q(el, ".aui-confirm__confirm"));
      await Promise.resolve();
      stop();
      expect(names(seen)).toEqual(["shown", "confirmed"]);
      expect(onTrack.mock.calls.map((c) => c[0])).toEqual(seen);
      const confirmed = seen[1]!;
      expect(confirmed).toMatchObject({ component: "Confirm", event: "confirmed", outcome: "confirmed", surface: "card" });
      expect(confirmed.msSinceShown).toBeGreaterThanOrEqual(4200);
      expect(confirmed.values).toBeUndefined();
      expect(JSON.stringify(seen)).not.toContain("delete\"");
    } finally { vi.useRealTimers(); }
  });

  it("shown → cancelled, once; no left after it ends", async () => {
    const el = host();
    const log: TrackDetail[] = [];
    const handle = Confirm.mount(el, { data: structuredClone(confirmFixtures.default), theme: still, onTrack: (d) => { log.push(d); } });
    await tick();
    click(q(el, ".aui-confirm__cancel"));
    await tick();
    handle.destroy();
    expect(names(log)).toEqual(["shown", "cancelled"]);
    expect(log[1]!.outcome).toBe("cancelled");
  });
});

describe("OnboardingCanvas: shown, step_opened, step_done, cta_clicked, finished, left", () => {
  const guide = (): OnboardingCanvasData => ({ ...structuredClone(onbFixtures.default), current: "project" });

  it("defines its flow events; step events are per step; finished and left end the flow; the Card has only shown and left", () => {
    const t = OnboardingCanvas.def.tracks!;
    expect(Object.keys(t)).toEqual(["shown", "step_opened", "step_done", "cta_clicked", "finished", "left"]);
    expect([t.step_opened!.perStep, t.step_done!.perStep, t.cta_clicked!.perStep]).toEqual([true, true, true]);
    expect([t.finished!.ends, t.left!.ends]).toEqual([true, true]);
    expect(Object.keys(OnboardingCanvas.Card.def.tracks!)).toEqual(["shown", "left"]);
  });

  it("goes through the whole guide: every event once, in order, with one flowId", async () => {
    const el = host();
    const log: TrackDetail[] = [];
    const handle = OnboardingCanvas.mount(el, {
      data: guide(), size: "full", theme: still,
      onTrack: (d) => { log.push(d); },
      onDataChange: ({ data }) => handle.update({ data }), // controlled: the app passes the tick back
      onStepClick: () => false,
    });
    await tick();
    expect(names(log)).toEqual(["shown", "step_opened:project"]);
    // The user reads another step, then closes it (nothing new), then reads it again (already opened).
    const toggle = (id: string) => click(q(el, `.aui-onboarding__step[data-step="${id}"] .aui-onboarding__toggle`));
    toggle("notify"); toggle("notify"); toggle("notify"); toggle("notify");
    toggle("project");
    click(q(el, '.aui-onboarding__step[data-step="project"] .aui-onboarding__cta'));
    click(q(el, '.aui-onboarding__step[data-step="project"] .aui-onboarding__markDone'));
    click(q(el, '.aui-onboarding__step[data-step="notify"] .aui-onboarding__markDone'));
    // calendar (auto) is now current; the app sees the user did it and sets done.
    const d = handle.props.data!;
    handle.update({ data: { ...d, steps: d.steps.map((s) => ({ ...s, done: true })), current: null } });
    handle.destroy();
    expect(names(log)).toEqual([
      "shown", "step_opened:project", "step_opened:notify", "cta_clicked:project", "step_done:project",
      "step_done:notify", "step_opened:calendar", "step_done:calendar", "finished",
    ]);
    expect(new Set(log.map((x) => x.flowId)).size).toBe(1);
    // stepIndex: the step's 0-based position; the desktop guide is the canvas.
    expect(where(log).slice(1, 4)).toEqual(["step_opened:project@3/canvas", "step_opened:notify@4/canvas", "cta_clicked:project@3/canvas"]);
    expect(log.every((x) => x.surface === "canvas" && x.component === "OnboardingCanvas")).toBe(true);
    expect(log.at(-1)!.outcome).toBe("finished");
    expect(log.slice(0, -1).every((x) => x.outcome === undefined)).toBe(true);
    for (let i = 1; i < log.length; i++) expect(log[i]!.at).toBeGreaterThanOrEqual(log[i - 1]!.at);
  });

  it("steps already done when the data comes are not step_done (the data set after mount, or replaced by the app)", async () => {
    const el = host();
    const log: TrackDetail[] = [];
    const handle = OnboardingCanvas.mount(el, { size: "full", onTrack: (d) => { log.push(d); } });
    await tick();
    handle.update({ data: guide() }); // profile and invite are done already
    await tick();
    const other = { ...guide(), steps: [...guide().steps, { id: "extra", title: "Extra", detail: "", done: true }] };
    handle.update({ data: other }); // a new step, already done
    expect(names(log)).toEqual(["shown", "step_opened:project"]);
  });

  it("left when removed unfinished", async () => {
    const el = host();
    const log: TrackDetail[] = [];
    const handle = OnboardingCanvas.mount(el, { data: guide(), size: "full", onTrack: (d) => { log.push(d); } });
    await tick();
    handle.destroy();
    expect(names(log)).toEqual(["shown", "step_opened:project", "left"]);
    expect(log.at(-1)!.outcome).toBe("left");
  });

  it("no room for a while keeps the flow: no second shown, no step is opened there, and what the app sets done counts", async () => {
    const el = host();
    const log: TrackDetail[] = [];
    const handle = OnboardingCanvas.mount(el, { data: guide(), size: "full", onTrack: (d) => { log.push(d); } });
    await tick();
    handle.update({ size: "compact" });
    const d = guide();
    handle.update({ data: { ...d, steps: d.steps.map((s) => (s.id === "project" ? { ...s, done: true } : s)), current: "notify" } });
    expect(where(log)).toEqual(["shown/canvas", "step_opened:project@3/canvas", "step_done:project@3/card"]);
    handle.update({ size: "full" });
    expect(where(log).at(-1)).toBe("step_opened:notify@4/canvas");
    expect(new Set(log.map((x) => x.flowId)).size).toBe(1);
  });

  it("OnboardingCanvas.Card on its own: shown, then left, under the canvas's name", async () => {
    const el = host();
    const log: TrackDetail[] = [];
    const handle = OnboardingCanvas.Card.mount(el, { data: guide(), onTrack: (d) => { log.push(d); } });
    await tick();
    handle.destroy();
    expect(where(log)).toEqual(["shown/card", "left/card"]);
    expect(log.every((x) => x.component === "OnboardingCanvas")).toBe(true);
  });
});

describe("nobody listening", () => {
  it("every flow runs and nothing is sent anywhere: no fetch, sendBeacon, XHR, WebSocket or image request", async () => {
    const fetchSpy = vi.fn(() => Promise.resolve(new Response("")));
    const beacon = vi.fn(() => true);
    const xhrOpen = vi.spyOn(XMLHttpRequest.prototype, "open");
    const ws = vi.fn();
    const imgSrc = vi.fn();
    const imgProto = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src");
    vi.stubGlobal("fetch", fetchSpy);
    vi.stubGlobal("WebSocket", ws);
    Object.defineProperty(navigator, "sendBeacon", { value: beacon, configurable: true, writable: true });
    Object.defineProperty(HTMLImageElement.prototype, "src", { configurable: true, set: imgSrc, get: () => "" });
    try {
      const k = KpiTiles.mount(host(), { data: structuredClone(kpiFixtures.default), theme: still, onLinkClick: () => false });
      const c1el = host();
      const c1 = Confirm.mount(c1el, { data: structuredClone(confirmFixtures.destructive), theme: still });
      const c2el = host();
      const c2 = Confirm.mount(c2el, { data: structuredClone(confirmFixtures.default), theme: still });
      const oel = host();
      const o = OnboardingCanvas.mount(oel, { defaultData: { ...structuredClone(onbFixtures.default), current: "project" }, size: "full", onStepClick: () => false });
      await tick();
      click(document.querySelector(".aui-kpi__link"));
      type(q<HTMLInputElement>(c1el, ".aui-confirm__input"), "delete");
      click(q(c1el, ".aui-confirm__confirm"));
      click(q(c2el, ".aui-confirm__cancel"));
      click(q(oel, ".aui-onboarding__cta"));
      click(q(oel, ".aui-onboarding__markDone"));
      await tick();
      for (const h of [k, c1, c2, o]) h.destroy();
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(beacon).not.toHaveBeenCalled();
      expect(xhrOpen).not.toHaveBeenCalled();
      expect(ws).not.toHaveBeenCalled();
      expect(imgSrc).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
      xhrOpen.mockRestore();
      delete (navigator as { sendBeacon?: unknown }).sendBeacon;
      if (imgProto) Object.defineProperty(HTMLImageElement.prototype, "src", imgProto);
    }
  });
});
