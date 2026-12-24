// <aui-confirm>, <aui-onboarding-canvas> and <aui-onboarding-canvas-card>: registered with the rest, JSON attributes, events with the callback's detail.
import { describe, expect, it, vi } from "vitest";
import { fixtures as confirmFixtures } from "../../src/components/confirm/fixtures.ts";
import { fixtures as onboardingFixtures } from "../../src/components/onboarding-canvas/fixtures.ts";
import { click, tick } from "./helpers.ts";

describe("elements: Confirm and OnboardingCanvas", () => {
  it("both tags are registered by /elements", async () => {
    await import("../../src/elements/index.ts");
    expect(customElements.get("aui-confirm")).toBeDefined();
    expect(customElements.get("aui-onboarding-canvas")).toBeDefined();
  });

  it("<aui-onboarding-canvas> renders from a JSON attribute; aui-step-click carries { step }; the tick is an aui-data-change", async () => {
    await import("../../src/elements/index.ts");
    const el = document.createElement("aui-onboarding-canvas");
    el.setAttribute("default-data", JSON.stringify({ ...onboardingFixtures.default, current: "project" }));
    el.setAttribute("size", "full");
    const steps: unknown[] = [];
    const changes: { reason: string }[] = [];
    el.addEventListener("aui-step-click", (e) => { e.preventDefault(); steps.push((e as CustomEvent).detail); });
    el.addEventListener("aui-data-change", (e) => changes.push((e as CustomEvent).detail));
    document.body.append(el);
    expect(el.querySelectorAll(".aui-onboarding__step")).toHaveLength(5);
    click(el.querySelector(".aui-onboarding__cta"));
    expect(steps).toEqual([{ step: onboardingFixtures.default.steps[3] }]);
    click(el.querySelector(".aui-onboarding__markDone"));
    expect(changes.map((c) => c.reason)).toEqual(["step-done"]);
    expect(el.querySelector('[data-step="project"]')!.getAttribute("data-state")).toBe("done");
  });

  it("<aui-confirm>: aui-submit with { confirmed: true } once; an async onSubmit set through update() keeps it busy", async () => {
    await import("../../src/elements/index.ts");
    const el = document.createElement("aui-confirm") as HTMLElement & { data?: unknown; update(p: object): void };
    el.data = structuredClone(confirmFixtures.default);
    const submits: unknown[] = [];
    el.addEventListener("aui-submit", (e) => submits.push((e as CustomEvent).detail));
    document.body.append(el);
    let resolve!: () => void;
    const onSubmit = vi.fn(() => new Promise<void>((r) => { resolve = r; }));
    el.update({ onSubmit });
    const go = el.querySelector<HTMLButtonElement>(".aui-confirm__confirm")!;
    click(go);
    click(go);
    expect(submits).toEqual([{ confirmed: true }]);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(go.disabled).toBe(true);
    resolve();
    await tick();
    expect(el.querySelector(".aui-confirm__done")).not.toBeNull();
  });
  it("<aui-confirm answer>: a JSON attribute or a property (also set before the tag is defined), with no event; taking it away asks again", async () => {
    await import("../../src/elements/index.ts");
    const heard: string[] = [];
    for (const n of ["aui-ready", "aui-submit", "aui-cancel", "aui-track"]) document.addEventListener(n, () => heard.push(n));
    const el = document.createElement("aui-confirm") as HTMLElement & { data?: unknown; answer?: unknown };
    el.data = structuredClone(confirmFixtures.default);
    el.setAttribute("answer", '{"confirmed":true}');
    document.body.append(el);
    const phase = (x: Element) => x.querySelector(".aui-confirm__card")!.getAttribute("data-phase");
    expect(phase(el)).toBe("done");
    expect(el.querySelectorAll("button")).toHaveLength(0);
    expect(el.answer).toEqual({ confirmed: true });
    el.answer = { confirmed: false };
    expect(phase(el)).toBe("cancelled");
    await tick();
    expect(heard).toEqual([]);
    el.removeAttribute("answer");
    expect(phase(el)).toBe("idle");

    const { createElementClass } = await import("../../src/elements/index.ts");
    const { Confirm } = await import("../../src/index.ts");
    const early = document.createElement("x-confirm-early") as HTMLElement & { data?: unknown; answer?: unknown };
    early.data = structuredClone(confirmFixtures.default);
    early.answer = { confirmed: true };
    document.body.append(early);
    customElements.define("x-confirm-early", createElementClass(Confirm));
    customElements.upgrade(early);
    expect(phase(early)).toBe("done");
  });

  it("answer is the input cards' own: the other tags have no such property or attribute", async () => {
    const { components } = await import("../../src/elements/index.ts");
    for (const C of components) {
      const El = customElements.get(C.tag)!;
      const own = ["Confirm", "FormApproval", "Wizard", "Comparison", "AskUserQuestion", "Picker", "FileUpload", "Checklist"].includes(C.name);
      expect("answer" in El.prototype, C.tag).toBe(own);
      expect((El as unknown as { observedAttributes: string[] }).observedAttributes.includes("answer"), C.tag).toBe(own);
    }
  });

  it("<aui-onboarding-canvas-card> is its own tag: the small box for a chat, from a JSON attribute, with aui-ready", async () => {
    await import("../../src/elements/index.ts");
    expect(customElements.get("aui-onboarding-canvas-card")).toBeDefined();
    const el = document.createElement("aui-onboarding-canvas-card");
    el.setAttribute("data", JSON.stringify({ ...onboardingFixtures.default, current: "project" }));
    el.setAttribute("size", "full"); // the card stays a card on any surface
    const ready: unknown[] = [];
    el.addEventListener("aui-ready", (e) => ready.push((e as CustomEvent).detail));
    document.body.append(el);
    expect(el.querySelector(".aui-canvas-card__line")!.textContent).toBe("2 of 5 done");
    expect(el.querySelector(".aui-onboarding__step")).toBeNull(); // not the guide page
    expect(el.querySelector("button")).toBeNull(); // no open attribute: nothing to open
    await tick(); // ready fires in a microtask, once
    expect(ready).toHaveLength(1);
    el.remove();
  });
});

describe("elements: flow events", () => {
  it("<aui-onboarding-canvas> fires aui-track; redact is a property; removing the element fires left on the document", async () => {
    await import("../../src/elements/index.ts");
    const seen: { event: string; values?: unknown }[] = [];
    const listen = (e: Event) => seen.push((e as CustomEvent).detail);
    document.addEventListener("aui-track", listen);
    const el = document.createElement("aui-onboarding-canvas") as HTMLElement & { redact?: (d: { event: string }) => unknown };
    el.setAttribute("default-data", JSON.stringify({ ...onboardingFixtures.default, current: "project" }));
    el.setAttribute("size", "full");
    el.redact = (d) => (d.event === "step_opened" ? null : d);
    document.body.append(el);
    await tick();
    el.remove();
    await tick();
    document.removeEventListener("aui-track", listen);
    expect(seen.map((d) => d.event)).toEqual(["shown", "left"]);
  });
});
