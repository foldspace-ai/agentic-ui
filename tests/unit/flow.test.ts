// flow: several components in one action. The code decides the order, the user sees one card at a time, and whoever
// asked gets one answer with what every step gave.
import { afterEach, describe, expect, it, vi } from "vitest";
import { Confirm, EntityCard, Picker, flow } from "../../src/index.ts";
import type { Outcome } from "../../src/core/types.ts";
import { fixtures as pickers } from "../../src/components/picker/fixtures.ts";
import { fixtures as cards } from "../../src/components/entity-card/fixtures.ts";
import { click, tick } from "./helpers.ts";

const still = { theme: { motion: "none" as const }, locale: "en-US" };
const host = () => document.body.appendChild(document.createElement("div"));
const all = (el: Element, sel: string) => [...el.querySelectorAll<HTMLElement>(sel)];
const steps = (el: Element) => all(el, ".aui-flow > .aui-flow__step");
const settled = async () => { for (let i = 0; i < 6; i++) await tick(); };
const lists = { title: "Which list?", options: [{ id: "q4", label: "Q4 webinar list" }, { id: "nl", label: "Newsletter" }] };
const pick = async (el: Element, name: string) => {
  click(all(el, ".aui-picker__option").find((o) => o.textContent!.includes(name))!.querySelector("input")!);
  click(el.querySelector<HTMLElement>(".aui-picker__submit")!);
  await settled();
};

afterEach(() => { document.body.innerHTML = ""; });

describe("flow", () => {
  const importFlow = (extra: { onPicked?: () => Promise<Outcome | undefined> } = {}) => flow(async (step) => {
    const list = await step("list", Picker, { data: lists, ...(extra.onPicked ? { onSubmit: extra.onPicked } : {}) });
    await step("approve", Confirm, { data: { title: `Import 2,988 contacts to ${list.labels[0]}`, summary: "12 rows have no email and are skipped.", confirmLabel: "Import" } });
  });

  it("one card at a time: the next opens under the answered one, and one answer with every step's result comes at the end", async () => {
    const el = host(), onSubmit = vi.fn(), onCancel = vi.fn();
    importFlow().mount(el, { ...still, onSubmit, onCancel });
    await settled();
    expect(steps(el).map((s) => s.getAttribute("data-step"))).toEqual(["list"]);
    await pick(el, "Q4 webinar list");
    expect(onSubmit, "nothing is told before the last step").not.toHaveBeenCalled();
    expect(steps(el).map((s) => s.getAttribute("data-step"))).toEqual(["list", "approve"]);
    expect([steps(el)[0]!.querySelector(".aui-picker__submit"), steps(el)[1]!.querySelector(".aui-confirm__title")!.textContent]).toEqual([null, "Import 2,988 contacts to Q4 webinar list"]);
    click(el.querySelector<HTMLElement>(".aui-confirm__confirm")!);
    await settled();
    expect(onSubmit.mock.calls).toEqual([[{ list: expect.objectContaining({ selected: ["q4"] }), approve: { confirmed: true } }]]);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("Cancel on any card ends the flow: one cancel, no answer, and no later step", async () => {
    const el = host(), onSubmit = vi.fn(), onCancel = vi.fn();
    importFlow().mount(el, { ...still, onSubmit, onCancel });
    await settled();
    await pick(el, "Newsletter");
    click(el.querySelector<HTMLElement>(".aui-confirm__cancel")!);
    await settled();
    expect([onCancel.mock.calls.length, onSubmit.mock.calls.length, steps(el).length]).toEqual([1, 0, 2]);
  });

  it("a step that failed stays open with its message; the flow goes on when the user's next try works", async () => {
    const el = host(), onSubmit = vi.fn();
    const onPicked = vi.fn().mockResolvedValueOnce({ status: "failed", message: "That list is locked." }).mockResolvedValue(undefined);
    importFlow({ onPicked }).mount(el, { ...still, onSubmit });
    await settled();
    await pick(el, "Q4 webinar list");
    expect([steps(el).length, el.querySelector(".aui-formerror, [role=alert]")?.textContent]).toEqual([1, "That list is locked."]);
    click(el.querySelector<HTMLElement>(".aui-picker__submit")!);
    await settled();
    expect(steps(el).length).toBe(2);
  });

  it("a card that only shows something doesn't wait: the next step opens with it", async () => {
    const el = host(), onSubmit = vi.fn();
    flow(async (step) => {
      await step("account", EntityCard, { data: cards.default });
      await step("list", Picker, { data: pickers.default });
    }).mount(el, { ...still, onSubmit });
    await settled();
    expect(steps(el).map((s) => s.getAttribute("data-step"))).toEqual(["account", "list"]);
  });

  it("what the flow was given (theme, language, direction) reaches every step; a step's own props win", async () => {
    const el = host();
    flow(async (step) => { await step("list", Picker, { data: lists, dir: "ltr" }); await step("ok", Confirm, { data: { title: "Sure?", summary: "It can't be undone." } }); }).mount(el, { ...still, dir: "rtl", onSubmit: () => undefined });
    await settled();
    await pick(el, "Newsletter");
    expect(steps(el).map((s) => s.querySelector("[dir]")?.getAttribute("dir") ?? s.getAttribute("dir"))).toEqual(["ltr", "rtl"]);
  });

  it("the same step name twice, or an error in the code, ends the flow as cancelled and says why", async () => {
    const el = host(), onCancel = vi.fn(), error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    flow(async (step) => { void step("a", Picker, { data: lists }); await step("a", Picker, { data: lists }); }).mount(el, { ...still, onCancel });
    await settled();
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(String(error.mock.calls[0]?.[0])).toMatch(/flow: the step "a" is there twice/);
    error.mockRestore();
  });

  it("is one input component for a host: it has a definition with what it reports, and destroy() removes every card", async () => {
    const f = importFlow();
    expect([f.def.kind, f.def.reports.map((r: { from: string; means: string }) => `${r.from}:${r.means}`)]).toEqual(["input", ["onSubmit:submitted", "onCancel:cancelled"]]);
    const el = host(), handle = f.mount(el, { ...still });
    await settled();
    handle.destroy();
    expect(el.children.length).toBe(0);
  });
});
