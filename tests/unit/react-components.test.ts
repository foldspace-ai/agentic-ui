// Confirm and OnboardingCanvas: React 18 and React 19 (this file runs in both projects), StrictMode on.
import { afterEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { Confirm, OnboardingCanvas, ThemeProvider, type OnboardingCanvasData } from "../../src/react/index.ts";
import { fixtures as confirmFixtures } from "../../src/components/confirm/fixtures.ts";
import { fixtures as onboardingFixtures } from "../../src/components/onboarding-canvas/fixtures.ts";
import { click } from "./helpers.ts";
import { OnboardingCanvas as CoreOnboarding } from "../../src/index.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const expected = process.env.REACT_VERSION ?? "19";
const e = React.createElement;
const guide = () => structuredClone(onboardingFixtures.default);

let logs: string[] = [];
const spies = [vi.spyOn(console, "error"), vi.spyOn(console, "warn")];
for (const s of spies) s.mockImplementation((...args: unknown[]) => { logs.push(args.map(String).join(" ")); });
afterEach(() => { logs = []; });

function render(node: React.ReactNode) {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  act(() => root.render(e(React.StrictMode, null, node)));
  return { container, root };
}

describe(`React ${expected}: OnboardingCanvas`, () => {
  it("runs the React version this project is for", () => {
    expect(React.version.split(".")[0]).toBe(expected);
  });

  it("renders once under StrictMode; onStepClick fires once per click; no console warnings", () => {
    const onStepClick = vi.fn((): false => false);
    const { container } = render(e(ThemeProvider, { theme: { motion: "none" } },
      e(OnboardingCanvas, { data: guide(), size: "full", onStepClick })));
    expect(container.querySelectorAll(".aui-onboarding")).toHaveLength(1);
    expect(container.querySelectorAll(".aui-onboarding__step")).toHaveLength(5);
    click(container.querySelector(".aui-onboarding__cta"));
    expect(onStepClick).toHaveBeenCalledTimes(1);
    expect(onStepClick).toHaveBeenCalledWith({ step: guide().steps[2] });
    expect(logs).toEqual([]);
  });

  it("controlled: onDataChange gives the app the tick, the app's state comes back in; an open step stays open", () => {
    let setFromApp!: (d: OnboardingCanvasData) => void;
    const onDataChange = vi.fn();
    function App() {
      const [data, setData] = React.useState<OnboardingCanvasData>({ ...guide(), current: "project" });
      setFromApp = setData;
      return e(OnboardingCanvas, { data, size: "full", onDataChange: (d: { data: typeof data; reason: string }) => { onDataChange(d.reason); setData(d.data); } });
    }
    const { container } = render(e(App));
    act(() => click(container.querySelector(".aui-onboarding__markDone")));
    expect(onDataChange.mock.calls).toEqual([["step-done"]]);
    expect(container.querySelector('[data-step="project"]')!.getAttribute("data-state")).toBe("done");
    expect(container.querySelector('[data-step="notify"]')!.hasAttribute("data-current")).toBe(true);
    act(() => click(container.querySelector('[data-step="profile"] .aui-onboarding__toggle')));
    const next = guide();
    next.steps = next.steps.map((s) => ({ ...s, done: s.id !== "notify" }));
    act(() => setFromApp({ ...next, current: "notify" }));
    expect(container.querySelector('[data-step="calendar"]')!.getAttribute("data-state")).toBe("done");
    expect(container.querySelector('[data-step="profile"]')!.hasAttribute("data-open")).toBe(true);
    expect(logs).toEqual([]);
  });

  it("OnboardingCanvas.Card is there too; nothing is left behind after unmount", () => {
    const { container, root } = render(e(React.Fragment, null,
      e(OnboardingCanvas.Card, { data: guide() }),
      e(OnboardingCanvas, { data: guide(), size: "full" })));
    expect(container.querySelectorAll(".aui-onboarding__card")).toHaveLength(1);
    expect(container.querySelectorAll(".aui-onboarding__page")).toHaveLength(1);
    act(() => root.unmount());
    expect(container.childNodes.length).toBe(0);
    expect(document.body.querySelectorAll(".aui, .aui-host").length).toBe(0);
    expect(logs).toEqual([]);
  });
});

describe(`React ${expected}: Confirm`, () => {
  it("double click under StrictMode: onSubmit once, the done line after it resolves; clean unmount", async () => {
    let resolve!: () => void;
    const onSubmit = vi.fn(() => new Promise<void>((r) => { resolve = r; }));
    const { container, root } = render(e(Confirm, { data: structuredClone(confirmFixtures.default), onSubmit }));
    const go = container.querySelector<HTMLButtonElement>(".aui-confirm__confirm")!;
    click(go);
    click(go);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(go.disabled).toBe(true);
    await act(async () => { resolve(); await Promise.resolve(); });
    expect(container.querySelector(".aui-confirm__done")).not.toBeNull();
    act(() => root.unmount());
    expect(container.childNodes.length).toBe(0);
    expect(logs).toEqual([]);
  });
});

describe(`React ${expected}: Confirm answer (a saved chat)`, () => {
  const phase = (c: Element) => c.querySelector(".aui-confirm__card")!.getAttribute("data-phase");

  it("at mount, and on a live card: the line, no callback; without it the card asks again", async () => {
    const calls = { onReady: vi.fn(), onSubmit: vi.fn(), onCancel: vi.fn(), onTrack: vi.fn() };
    const props = { data: confirmFixtures.default, theme: { motion: "none" as const }, ...calls };
    const show = (answer?: { confirmed: boolean }) => e(React.StrictMode, null, e(Confirm, answer ? { ...props, answer } : props));
    const { container, root } = render(e(Confirm, { ...props, answer: { confirmed: true } }));
    await act(async () => { await Promise.resolve(); });
    expect(phase(container)).toBe("done");
    expect(container.querySelectorAll("button")).toHaveLength(0);
    act(() => root.render(show({ confirmed: false })));
    expect(phase(container)).toBe("cancelled");
    for (const f of Object.values(calls)) expect(f).not.toHaveBeenCalled();
    act(() => root.render(show()));
    expect(phase(container)).toBe("idle");
    act(() => root.render(show({ confirmed: true })));
    expect(phase(container)).toBe("done");
    expect([calls.onSubmit.mock.calls, calls.onCancel.mock.calls, logs]).toEqual([[], [], []]);
  });
});

describe(`React ${expected}: flow events`, () => {
  it("StrictMode: one flow (one shown, no left from the throwaway mount); onTrack and redact as new functions each render don't redraw", async () => {
    const log: { event: string; flowId: string }[] = [];
    const def = CoreOnboarding.def as { render: (ctx: unknown) => unknown };
    const original = def.render;
    let draws = 0;
    def.render = (ctx) => { draws++; return original(ctx); };
    try {
      const data = { ...guide(), current: "project" };
      const node = () => e(OnboardingCanvas, {
        data, size: "full",
        onTrack: (d: { event: string; flowId: string }) => { log.push(d); },
        redact: (d: unknown) => d as never,
      });
      const { root } = render(node());
      await act(async () => {}); // the shown microtask
      const before = draws;
      act(() => root.render(e(React.StrictMode, null, node())));
      expect(draws).toBe(before); // new arrow functions only: no update, no redraw
      expect(log.map((d) => d.event)).toEqual(["shown", "step_opened"]);
      act(() => root.unmount());
      expect(log.map((d) => d.event)).toEqual(["shown", "step_opened", "left"]);
      expect(new Set(log.map((d) => d.flowId)).size).toBe(1);
    } finally { def.render = original; }
  });
});
