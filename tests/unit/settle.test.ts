// What an input card does with the result of onSubmit: done, partly done, not confirmed or failed. It never claims more than it was told.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent } from "../../src/core/define.ts";
import { h, patch } from "../../src/core/dom.ts";
import { asking, cancelButton, drawOutcome, drawSettled, errorBox, listen, savedPhase, settle, type Asking } from "../../src/core/settle.ts";
import type { BaseProps, Outcome, TrackDetail } from "../../src/core/types.ts";
import { click, tick } from "./helpers.ts";

interface Data { title: string }
interface Result { ids: string[]; retry?: boolean; only?: string[] }
interface Props extends BaseProps<Data> {
  answer?: unknown;
  onSubmit?(r: Result): void | Outcome | Promise<void | Outcome>;
  onCheck?(r: Result): void | Outcome | Promise<void | Outcome>;
  onCancel?(): void | Promise<void>;
}
const views = new WeakMap<HTMLElement, Asking>();
const Add = defineComponent<Data, Result, Props>({
  name: "Add", tag: "aui-add", kind: "input", meta: { title: "", whenToUse: "", whenNotToUse: "", mobile: "same" },
  parts: ["card", "error", "cancel", "done", "cancelled"], labels: { failed: "Couldn't add them. Try again.", cancelling: "Cancelling…" },
  events: { submit: { detail: "Result", doc: "" }, cancel: { detail: "undefined", doc: "" } },
  tracks: { failed: { doc: "", perAttempt: true }, unconfirmed: { doc: "", perAttempt: true }, partial: { doc: "", perAttempt: true } }, reports: [],
  render(ctx) {
    let v = views.get(ctx.root);
    if (!v) views.set(ctx.root, (v = asking(ctx, "x")));
    const view = v;
    listen(view, ctx, "Add");
    const paint = () => {
      if (drawOutcome(view, paint)) return;
      const phase = savedPhase(ctx.props.answer) ?? view.phase;
      if (phase === "done" || phase === "cancelled") return drawSettled(view, phase, () => h("p", {}, phase));
      patch(ctx.root, h("section", { class: "aui-card", "data-phase": view.phase }, errorBox(view), cancelButton(view, "Cancel", () => settle(view, "cancel", paint)),
        h("button", { class: "go", disabled: view.phase !== "idle", onclick: () => settle(view, "submit", paint, { ids: ["a", "b", "c"] }) }, "Add")));
    };
    paint();
  },
});

let el: HTMLElement;
beforeEach(() => { el = document.body.appendChild(document.createElement("div")); });
afterEach(() => { document.body.innerHTML = ""; });
const button = (text: string) => [...el.querySelectorAll("button")].find((b) => b.textContent!.trim().startsWith(text));
const said = () => el.textContent!.replace(/\s+/g, " ");
const phase = () => el.querySelector("[data-phase], [data-status]")?.getAttribute("data-phase") ?? el.querySelector("[data-status]")?.getAttribute("data-status");
const go = async (props: Partial<Props>) => {
  const log: TrackDetail[] = [];
  const handle = Add.mount(el, { data: { title: "Add" }, onTrack: (t) => { log.push(t); }, ...props } as Props);
  click(button("Add"));
  await tick();
  return { handle, events: () => log.map((t) => t.event) };
};

describe("the app says it is done", () => {
  for (const [name, out] of [["nothing", undefined], ["{ url }", { url: "/x" }], ["status done", { status: "done" }]] as const) {
    it(`${name}: one receipt, as before`, async () => {
      await go({ onSubmit: async () => out as Outcome });
      expect(said()).toContain("done");
      expect(button("Try")).toBeUndefined();
    });
  }
});

describe("failed", () => {
  it("a rejection keeps the card open, says why, and the button works again", async () => {
    const onSubmit = vi.fn().mockRejectedValueOnce(new Error("The list is locked.")).mockResolvedValueOnce(undefined);
    const { events } = await go({ onSubmit });
    expect(said()).toContain("The list is locked.");
    expect(events()).toEqual(["failed"]);
    click(button("Add"));
    await tick();
    expect(onSubmit).toHaveBeenCalledTimes(2);
    expect(said()).toContain("done");
  });

  it("{ status: failed } is the same as a rejection; without a message the card has its own words, which claim nothing", async () => {
    await go({ onSubmit: async () => ({ status: "failed" }) });
    expect(said()).toContain("Couldn't add them. Try again.");
    expect(said()).not.toMatch(/nothing was/i);
  });

  it("a message per field reaches the card, from a result and from an error", async () => {
    await go({ onSubmit: async () => ({ status: "failed", fields: { name: "Taken", bad: 3 } as never }) });
    expect(views.get(el.firstElementChild as HTMLElement)!.fields).toEqual({ name: "Taken" });
    el.replaceChildren();
    await go({ onSubmit: () => Promise.reject(Object.assign(new Error("No"), { fields: { name: "Too long" } })) });
    expect(views.get(el.firstElementChild as HTMLElement)!.fields).toEqual({ name: "Too long" });
  });
});

describe("not confirmed: sent, and no answer came", () => {
  const timeout = () => Promise.reject(Object.assign(new Error("timeout of 10000ms exceeded"), { name: "TimeoutError" }));

  it("a TimeoutError or { status: unknown } never says it failed, and never offers a plain second try", async () => {
    for (const onSubmit of [timeout, async () => ({ status: "unknown" }) as Outcome]) {
      el.replaceChildren();
      const { events } = await go({ onSubmit });
      expect(said()).toContain("We don't know if it went through");
      expect(said()).not.toContain("timeout of");
      expect(button("Try")).toBeUndefined();
      expect(button("Add")).toBeUndefined();
      expect(button("Check for me"), "only with onCheck").toBeUndefined();
      expect(events()).toEqual(["unconfirmed"]);
    }
  });

  it("Check for me: busy, once, with what was sent; done when the app finds it", async () => {
    let found!: (o: Outcome) => void;
    const onCheck = vi.fn(() => new Promise<Outcome>((r) => { found = r; }));
    await go({ onSubmit: timeout, onCheck });
    click(button("Check for me"));
    click(button("Check"));
    expect(onCheck).toHaveBeenCalledTimes(1);
    expect(onCheck).toHaveBeenCalledWith({ ids: ["a", "b", "c"] });
    expect(button("Checking…")!.getAttribute("aria-busy")).toBe("true");
    found({ status: "done" });
    await tick();
    expect(said()).toContain("done");
  });

  it("the app finds it didn't happen: the card is open again, and trying again is safe now", async () => {
    await go({ onSubmit: timeout, onCheck: async () => ({ status: "failed", message: "It wasn't added." }) });
    click(button("Check for me"));
    await tick();
    expect(said()).toContain("It wasn't added.");
    expect(button("Add")!.hasAttribute("disabled")).toBe(false);
  });

  it("still no answer (unknown, nothing, or an error): it stays, and says so", async () => {
    for (const onCheck of [async () => ({ status: "unknown" }) as Outcome, async () => undefined, () => Promise.reject(new Error("503"))]) {
      el.replaceChildren();
      await go({ onSubmit: timeout, onCheck });
      click(button("Check for me"));
      await tick();
      expect(said()).toContain("Still no answer");
      expect(button("Check for me")!.hasAttribute("disabled")).toBe(false);
    }
  });
});

describe("partly done", () => {
  const some: Outcome = { status: "partial", done: 1, total: 3, failed: [{ id: "b", label: "Coil nails", reason: "Not in the price list" }, { id: "c", label: "Ridge vent" }] };

  it("says how many, names each one that failed and why", async () => {
    const { events } = await go({ onSubmit: async () => some });
    expect(said()).toContain("1 of 3 done");
    expect(said()).toContain("Coil nails");
    expect(said()).toContain("Not in the price list");
    expect(events()).toEqual(["partial"]);
  });

  it("Try these 2 again sends only those; the counts add up", async () => {
    const onSubmit = vi.fn<(r: Result) => Promise<Outcome | void>>().mockResolvedValueOnce(some)
      .mockResolvedValueOnce({ status: "partial", done: 1, total: 2, failed: [{ id: "c", label: "Ridge vent" }] }).mockResolvedValueOnce(undefined);
    await go({ onSubmit });
    click(button("Try these 2 again"));
    await tick();
    expect(onSubmit).toHaveBeenLastCalledWith({ ids: ["a", "b", "c"], retry: true, only: ["b", "c"] });
    expect(said()).toContain("2 of 3 done");
    click(button("Try it again"));
    await tick();
    expect(onSubmit).toHaveBeenLastCalledWith({ ids: ["a", "b", "c"], retry: true, only: ["c"] });
    expect(said()).not.toContain("of 3");
    expect(said()).toContain("done");
  });

  it("a second try that fails keeps the list and what is done, with the reason", async () => {
    const onSubmit = vi.fn<(r: Result) => Promise<Outcome | void>>().mockResolvedValueOnce(some).mockRejectedValueOnce(new Error("Offline"));
    await go({ onSubmit });
    click(button("Try these 2 again"));
    await tick();
    expect(said()).toContain("1 of 3 done");
    expect(said()).toContain("Offline");
    expect(button("Try these 2 again")!.hasAttribute("disabled")).toBe(false);
  });

  it("a second try that gets no answer: not confirmed, and the check is about that second try", async () => {
    const noAnswer = Object.assign(new Error("timeout"), { name: "TimeoutError" });
    const onSubmit = vi.fn<(r: Result) => Promise<Outcome | void>>().mockResolvedValueOnce(some).mockRejectedValue(noAnswer);
    const onCheck = vi.fn<(r: Result) => Promise<Outcome | void>>().mockResolvedValueOnce({ status: "failed", message: "They weren't added." }).mockResolvedValueOnce({ status: "done" });
    const { handle, events } = await go({ onSubmit, onCheck });
    click(button("Try these 2 again"));
    await tick();
    expect(said()).toContain("We don't know if it went through");
    expect(button("Try"), "it may have happened").toBeUndefined();
    expect(handle.screen().phase).toBe("unknown");
    expect(events()).toEqual(["partial", "unconfirmed"]);

    click(button("Check for me"));
    expect(button("Checking…")!.getAttribute("aria-busy")).toBe("true");
    expect(onCheck).toHaveBeenLastCalledWith({ ids: ["a", "b", "c"], retry: true, only: ["b", "c"] });
    await tick();
    expect(said()).toContain("1 of 3 done"); // it didn't happen: the list is back, and trying again is safe
    expect(said()).toContain("They weren't added.");

    click(button("Try these 2 again"));
    await tick();
    click(button("Check for me"));
    await tick();
    expect(said()).not.toContain("of 3");
    expect(said()).toContain("done");
  });

  it("Leave them out: closed, and the receipt still says it was not all", async () => {
    await go({ onSubmit: async () => some });
    click(button("Leave them out"));
    expect(said()).toContain("1 of 3 done");
    expect(el.querySelectorAll("button")).toHaveLength(0);
  });

  it("counts that can't be right are put right, and a partial with nothing failed is done", async () => {
    await go({ onSubmit: async () => ({ status: "partial", done: 9, total: 3, failed: [{ id: "b" }, null, { id: {} }] }) as never });
    expect(said()).toContain("2 of 3 done");
    el.replaceChildren();
    await go({ onSubmit: async () => ({ status: "partial", done: 3, total: 3, failed: [] }) as Outcome });
    expect(said()).not.toContain("of 3");
  });
});

describe("partly done, and never more than the app said", () => {
  const many = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `r${i + 1}`, label: `Row ${i + 1}` }));

  it("80 of 200 failed: it says 80, the second try sends all 80, and the agent hears 80", async () => {
    const onSubmit = vi.fn<(r: Result) => Promise<Outcome | void>>().mockResolvedValueOnce({ status: "partial", done: 120, total: 200, failed: many(80) }).mockResolvedValueOnce(undefined);
    const { handle } = await go({ onSubmit });
    expect(said()).toContain("120 of 200 done");
    expect(said()).toContain("80 didn't go through.");
    // Five on a page, with arrows; nothing scrolls in the card. 50 of them can be paged through, and the rest are counted.
    expect([el.querySelectorAll(".aui-outcome__row").length, el.querySelector(".aui-outcome .aui-pager [role=status], .aui-receipt .aui-pager [role=status]")?.textContent]).toEqual([5, "1–5 of 50"]);
    click(el.querySelector(".aui-pager__next"));
    expect(el.querySelector(".aui-outcome__row")!.textContent).toBe("Row 6");
    expect(said()).toContain("and 30 more");
    expect(handle.screen().text).toBe('120 of 200 in "Add" went through. Not these: Row 1, Row 2, Row 3, Row 4, Row 5, Row 6, Row 7, Row 8, Row 9, Row 10, and 70 more.');
    click(button("Try these 80 again"));
    await tick();
    expect(onSubmit.mock.calls[1]![0].only).toEqual(many(80).map((f) => f.id));
  });

  it("ids that are numbers count", async () => {
    const onSubmit = vi.fn().mockResolvedValue({ status: "partial", done: 1, total: 3, failed: [{ id: 7, label: "Seven" }, { id: 8 }] });
    await go({ onSubmit });
    expect(said()).toContain("1 of 3 done");
    expect(said()).toContain("Seven");
    click(button("Try these 2 again"));
    expect(onSubmit.mock.calls[1]![0].only).toEqual(["7", "8"]);
  });

  it("5 of 7, without which ones: it says so, offers no second try, and is no success", async () => {
    const { handle, events } = await go({ onSubmit: async () => ({ status: "partial", done: 5, total: 7, failed: [] }) as Outcome });
    expect(said()).toContain("5 of 7 done");
    expect(said()).toContain("2 didn't go through.");
    expect(el.querySelectorAll("button")).toHaveLength(0);
    expect(events()).toEqual(["partial"]);
    expect(handle.screen()).toMatchObject({ phase: "partial", text: '5 of 7 in "Add" went through.' });
  });

  it("partial with no numbers and no rows: it isn't known", async () => {
    const { handle } = await go({ onSubmit: async () => ({ status: "partial" }) as never });
    expect(said()).toContain("We don't know if it went through");
    expect(handle.screen().phase).toBe("unknown");
  });
});

describe("a saved answer that isn't a success never draws one", () => {
  it("failed: the card asks again, with the reason", async () => {
    const handle = Add.mount(el, { data: { title: "Add" }, answer: { approved: true, status: "failed", message: "The list was locked." } });
    expect(phase()).toBe("idle");
    expect(said()).toContain("The list was locked.");
    expect(button("Add")!.hasAttribute("disabled")).toBe(false);
    expect(handle.screen()).toMatchObject({ phase: "failed", text: 'The answer to "Add" didn\'t go through: The list was locked.' });
  });

  it("partial without which ones: the numbers, and no second try", () => {
    Add.mount(el, { data: { title: "Add" }, answer: { approved: true, status: "partial", done: 5, total: 7, failed: [] } });
    expect(said()).toContain("5 of 7 done");
    expect(el.querySelectorAll("button")).toHaveLength(0);
  });
});

it("the app's saved answer wins over all of it", async () => {
  const { handle } = await go({ onSubmit: async () => ({ status: "unknown" }) });
  handle.update({ answer: { approved: true } });
  expect(phase()).toBe("done");
  expect(said()).not.toContain("We don't know");
});

it("what it means for the agent is in the view's phase", async () => {
  await go({ onSubmit: async () => ({ status: "unknown" }) });
  expect(views.get(el.firstElementChild as HTMLElement)!.phase).toBe("unknown");
});
