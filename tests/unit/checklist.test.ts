// Checklist: the rows, select all of what the search shows, the limits, a value per row, and the answer on its way, partly
// done, failed, not confirmed, made, cancelled and saved, and what the agent is told.
import { describe, expect, it, vi } from "vitest";
import { Checklist, validate, type ChecklistData, type ChecklistProps, type ChecklistResult } from "../../src/index.ts";
import { fixtures } from "../../src/components/checklist/fixtures.ts";
import { captureWarnings, click, tick } from "./helpers.ts";

const still = { theme: { motion: "none" as const }, locale: "en-GB", size: "compact" as const };
const q = <T extends Element = HTMLElement>(el: Element, sel: string) => el.querySelector<T>(sel)!;
const all = <T extends Element = HTMLElement>(el: Element, sel: string) => [...el.querySelectorAll<T>(sel)];
function card(props: Partial<ChecklistProps> = {}, data: ChecklistData = fixtures.default) {
  const el = document.body.appendChild(document.createElement("div"));
  return { el, handle: Checklist.mount(el, { data, ...still, ...props }) };
}
const rows = (el: Element) => all(el, ".aui-checklist__label").map((x) => x.textContent);
const row = (el: Element, name: string) => all(el, ".aui-checklist__item").find((x) => q(x, ".aui-checklist__label").textContent === name)!;
const box = (el: Element, name: string) => q<HTMLInputElement>(row(el, name), "input[type=checkbox]");
const field = (el: Element, name: string) => q<HTMLInputElement>(row(el, name), ".aui-checklist__value");
const allBox = (el: Element) => q<HTMLInputElement>(el, ".aui-checklist__all input");
const count = (el: Element) => q(el, ".aui-checklist__count").textContent;
const submit = (el: Element) => q<HTMLButtonElement>(el, ".aui-checklist__submit");
const button = (el: Element, name: string) => all<HTMLButtonElement>(el, "button").find((b) => b.textContent === name)!;
const type = (input: HTMLInputElement | HTMLSelectElement, value: string) => {
  input.value = value;
  input.dispatchEvent(new Event(input.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
};
const search = (el: Element, text: string) => type(q<HTMLInputElement>(el, "input[type=search]"), text);
const many = (n: number, checked = false): ChecklistData => ({ title: "Orders", items: Array.from({ length: n }, (_, i) => ({ id: `o${i + 1}`, label: `Order ${i + 1}`, checked })) });

describe("Checklist, the rows", () => {
  it("the agent's ticks are in, the count is on the button and over the rows, and the rows turn pages with no \"Show all\"", () => {
    const { el } = card();
    expect(rows(el)).toEqual(["Ridge cap shingles", "Drip edge, white", "Ice and water shield", "Synthetic underlayment", "Pipe boot, 3 in"]);
    expect([count(el), submit(el).textContent]).toEqual(["7 selected", "Add 7 items"]);
    expect([q(el, ".aui-pager [role=status]").textContent, el.querySelector(".aui-more__btn"), el.querySelector("[data-open]")]).toEqual(["1–5 of 9", null, null]);
    click(q(el, ".aui-pager__next"));
    expect([rows(el).length, q(el, ".aui-pager [role=status]").textContent]).toEqual([4, "6–9 of 9"]);
    click(box(el, "Ridge vent"));
    click(box(el, "Coil nails"));
    expect([count(el), submit(el).textContent]).toEqual(["5 selected", "Add 5 items"]);
  });

  it("a row that can't be ticked says why, and one is one", () => {
    const { el } = card({}, { ...fixtures.default, items: fixtures.default.items.map((x) => ({ ...x, checked: x.id === "ridge-cap" || x.id === "pipe-boot" })) });
    const off = box(el, "Pipe boot, 3 in");
    expect([off.disabled, off.checked, el.querySelector(`#${CSS.escape(off.getAttribute("aria-describedby")!)}`)!.textContent]).toEqual([true, false, "Not in the price list"]);
    expect(submit(el).textContent).toBe("Add 1 item");
    click(box(el, "Ridge cap shingles"));
    expect(submit(el).disabled).toBe(true);
  });

  it("Select all ticks every row that can be, also the ones that don't show yet; again, it unticks them", () => {
    const { el } = card();
    expect([allBox(el).checked, allBox(el).indeterminate]).toEqual([false, true]);
    click(allBox(el));
    expect([count(el), allBox(el).checked, allBox(el).indeterminate]).toEqual(["8 selected", true, false]);
    click(allBox(el));
    expect([count(el), allBox(el).checked, allBox(el).indeterminate]).toEqual(["0 selected", false, false]);
  });

  it("a search from 8 rows: Select all ticks only what it shows, the ticks outside it stay, and the count is of all", () => {
    expect(q(card({}, many(7)).el, "input[type=search]")).toBeNull();
    const { el } = card({}, { ...fixtures.default, items: fixtures.default.items.map((x) => ({ ...x, checked: x.id === "nails" })) });
    search(el, "ridge");
    expect(rows(el)).toEqual(["Ridge cap shingles", "Ridge vent"]);
    expect(q(el, ".aui-checklist__all label").textContent).toBe("Select the 2 shown");
    click(allBox(el));
    expect([count(el), submit(el).textContent]).toEqual(["3 selected", "Add 3 items"]);
    search(el, "zzz");
    expect(q(el, ".aui-checklist__none").textContent).toBe("Nothing matches “zzz”.");
    expect(allBox(el).disabled).toBe(true);
    search(el, "");
    click(q(el, ".aui-checklist__count"));
    expect(all<HTMLInputElement>(el, "li input").filter((i) => i.checked).map((i) => i.value)).toEqual(["ridge-cap", "nails", "vent"]);
  });

  it("the count is a button: one tap shows only the selected rows, so the user sees what the button will send; another shows every row", () => {
    const { el } = card();
    const only = () => q<HTMLButtonElement>(el, ".aui-checklist__count");
    expect([only().tagName, only().getAttribute("aria-pressed"), only().textContent]).toEqual(["BUTTON", "false", "7 selected"]);
    click(only());
    expect([only().getAttribute("aria-pressed"), q(el, ".aui-pager [role=status]").textContent, rows(el)]).toEqual(["true", "1–5 of 7", ["Ridge cap shingles", "Drip edge, white", "Ice and water shield", "Synthetic underlayment", "Starter strip"]]);
    // A row unticked here stays in view, so it can be ticked again: the list doesn't move under the finger.
    click(box(el, "Drip edge, white"));
    expect([only().textContent, rows(el)[1], box(el, "Drip edge, white").checked]).toEqual(["6 selected", "Drip edge, white", false]);
    click(only());
    expect([only().getAttribute("aria-pressed"), q(el, ".aui-pager [role=status]").textContent]).toEqual(["false", "1–5 of 9"]);
    // It is read out when it changes.
    expect(q(el, ".aui-checklist__all [role=status]").textContent).toBe("6 selected");
  });

  it("a search starts at its first page and doesn't change what is selected", () => {
    const { el } = card({}, many(40, true));
    click(q(el, ".aui-pager__next"));
    search(el, "order 3");
    expect([rows(el)[0], q(el, ".aui-pager [role=status]").textContent, count(el), submit(el).textContent]).toEqual(["Order 3", "1–5 of 11", "40 selected", "Use 40 items"]);
  });

  it("a minimum and a maximum: says it, holds the button, and the rows past it are off", () => {
    const { el } = card({}, { ...many(6), min: 2, max: 3 });
    const status = () => q(el, ".aui-checklist__status").textContent;
    expect([status(), submit(el).disabled, allBox(el).disabled]).toEqual(["Select at least 2", true, true]);
    for (const n of [1, 2]) click(box(el, `Order ${n}`));
    expect([status(), submit(el).disabled]).toEqual(["Up to 3", false]);
    click(box(el, "Order 3"));
    expect([box(el, "Order 4").disabled, box(el, "Order 3").disabled]).toEqual([true, false]);
    // More ticked in the data than may be: the first ones.
    expect(count(card({}, { ...many(6, true), max: 2 }).el)).toBe("2 selected");
  });

  it("250 rows: 200 of them, and it says how many are missing", () => {
    const { el } = card({ size: "full" }, many(250, true));
    expect([rows(el).length, count(el), q(el, ".aui-pages__rest").textContent]).toEqual([200, "200 selected", "and 50 more"]);
  });

  it("update(): new data keeps what the user ticked and typed", () => {
    const { el, handle } = card({}, fixtures.quantities);
    click(box(el, "Napkins"));
    type(field(el, "Napkins"), "70");
    handle.update({ data: { ...fixtures.quantities, items: [...fixtures.quantities.items, { id: "tea", label: "Tea" }] } });
    expect([box(el, "Napkins").checked, field(el, "Napkins").value, rows(el).length]).toEqual([true, "70", 5]);
  });
});

describe("Checklist, a value per row", () => {
  it("is on for the ticked rows, is named with its row, and comes with the answer as a number", () => {
    const onSubmit = vi.fn((_: ChecklistResult) => {});
    const { el } = card({ onSubmit }, fixtures.quantities);
    expect([field(el, "Lids").getAttribute("aria-label"), field(el, "Lids").disabled, field(el, "Napkins").disabled]).toEqual(["Quantity, Lids", false, true]);
    type(field(el, "Lids"), "350");
    click(submit(el));
    expect(onSubmit.mock.calls[0]![0]).toEqual({ selected: ["cups", "lids", "filters"], labels: ["Paper cups, 250 ml", "Lids", "Coffee filters"], values: { cups: 200, lids: 350, filters: 50 } });
  });

  it("a missing, a too large and a too small one: nothing is sent, each says why, and the first gets the focus", () => {
    const onSubmit = vi.fn();
    const { el } = card({ onSubmit }, fixtures.quantities);
    type(field(el, "Paper cups, 250 ml"), "");
    type(field(el, "Lids"), "900");
    type(field(el, "Coffee filters"), "0");
    expect(all(el, ".aui-field__error")).toEqual([]);
    click(submit(el));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(all(el, ".aui-field__error").map((x) => x.textContent)).toEqual(["Enter a number, or untick it.", "At most 500.", "At least 1."]);
    expect(document.activeElement).toBe(field(el, "Paper cups, 250 ml"));
    expect(field(el, "Lids").getAttribute("aria-invalid")).toBe("true");
    type(field(el, "Paper cups, 250 ml"), "5");
    click(box(el, "Lids"));
    type(field(el, "Coffee filters"), "5");
    expect(all(el, ".aui-field__error")).toEqual([]);
    click(submit(el));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("a choice: without one in the data it asks for it", () => {
    const onSubmit = vi.fn((_: ChecklistResult) => {});
    const data = structuredClone(fixtures.invite);
    delete data.items[1]!.value;
    const { el } = card({ onSubmit }, data);
    click(box(el, "Tom Alvarez"));
    click(submit(el));
    expect(all(el, ".aui-field__error").map((x) => x.textContent)).toEqual(["Enter a value, or untick it."]);
    type(field(el, "Tom Alvarez"), "viewer");
    click(submit(el));
    expect(onSubmit.mock.calls[0]![0].values).toEqual({ priya: "admin", tom: "viewer" });
  });
});

describe("Checklist, the answer", () => {
  const seven = fixtures.default.items.filter((x) => x.checked).map((x) => x.id);

  it("sends once; shows how far it is, only as told; then a receipt with the app's line and link", async () => {
    let done!: (o: object) => void, progress!: (done: number, label?: string) => void;
    const onSubmit = vi.fn((_: ChecklistResult, how: { progress(done: number, label?: string): void }) => { progress = how.progress; return new Promise<object>((r) => { done = r; }); });
    const { el } = card({ onSubmit });
    click(submit(el));
    click(submit(el));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0]![0].selected).toEqual(seven);
    expect([submit(el).textContent, q(el, "[role=progressbar]"), box(el, "Drip edge, white").disabled]).toEqual(["Adding…", null, true]);
    progress(3, "Ice and water shield");
    expect(q(el, ".aui-checklist__working p").textContent).toBe("3 of 7: Ice and water shield");
    expect(["aria-valuenow", "aria-valuemax", "aria-valuetext"].map((a) => q(el, "[role=progressbar]").getAttribute(a))).toEqual(["3", "7", "3 of 7: Ice and water shield"]);
    progress(99);
    expect(q(el, ".aui-checklist__working p").textContent).toBe("7 of 7");
    done({ message: "Order #1042 now has 21 items.", url: "https://example.com/o/1042" });
    await tick();
    expect(q(el, ".aui-receipt").textContent).toBe("7 items addedOrder #1042 now has 21 items.Open");
    progress(1);
    expect(q(el, ".aui-receipt")).not.toBeNull();
  });

  it("adds 7, 2 fail: says 5 of 7 and both reasons; the second try sends only those 2, and the receipt is of all 7", async () => {
    const onSubmit = vi.fn()
      .mockResolvedValueOnce({ status: "partial", done: 5, total: 7, failed: [{ id: "starter", reason: "Not in the price list" }, { id: "nails", reason: "No answer from the server" }] })
      .mockResolvedValueOnce(undefined);
    const { el, handle } = card({ onSubmit, labels: { partialTitle: "{done} of {total} added" } });
    click(submit(el));
    await tick();
    expect(q(el, ".aui-receipt__title").textContent).toBe("5 of 7 added");
    expect(all(el, ".aui-outcome__row").map((x) => x.textContent)).toEqual(["Starter stripNot in the price list", "Coil nailsNo answer from the server"]);
    expect(handle.screen()).toMatchObject({ phase: "partial", text: "5 of 7 in \"Add to the order\" went through. Not these: Starter strip, Coil nails." });
    click(button(el, "Try these 2 again"));
    expect(onSubmit.mock.calls[1]![0]).toEqual({ selected: ["starter", "nails"], labels: ["Starter strip", "Coil nails"], retry: true });
    await tick();
    expect(q(el, ".aui-receipt__title").textContent).toBe("7 items added");
    expect((handle.screen().selected as { selected: string[] }).selected).toEqual(seven);
  });

  it("the second try takes only the values of its rows; Leave them out says so", async () => {
    const failed = { status: "partial", done: 2, total: 3, failed: [{ id: "lids" }] };
    const onSubmit = vi.fn().mockResolvedValue(failed);
    const { el } = card({ onSubmit }, fixtures.quantities);
    click(submit(el));
    await tick();
    click(button(el, "Try it again"));
    expect(onSubmit.mock.calls[1]![0]).toEqual({ selected: ["lids"], labels: ["Lids"], values: { lids: 200 }, retry: true });
    await tick();
    click(button(el, "Leave it out"));
    expect(q(el, ".aui-receipt").textContent).toBe("2 of 3 done1 was left out.");
  });

  it("a rejection keeps the ticks and the reason; a message for one row stands at that row, also one that didn't show", async () => {
    const onSubmit = vi.fn()
      .mockRejectedValueOnce(new Error("The order is locked."))
      .mockResolvedValueOnce({ status: "failed", message: "Check the marked rows.", fields: { vent: "Sold out until May." } });
    const { el } = card({ onSubmit });
    submit(el).focus();
    click(submit(el));
    await tick();
    expect([q(el, "[role=alert]").textContent, count(el), submit(el).disabled]).toEqual(["The order is locked.", "7 selected", false]);
    submit(el).focus();
    click(submit(el));
    await tick();
    expect(q(row(el, "Ridge vent"), ".aui-field__error").textContent).toBe("Sold out until May.");
    expect(document.activeElement).toBe(box(el, "Ridge vent"));
    click(box(el, "Ridge vent"));
    expect([all(el, ".aui-field__error"), q(el, "[role=alert]").hidden]).toEqual([[], true]);
  });

  it("no reply: not confirmed, with Check for me and no second try", () => {
    const onCheck = vi.fn(() => ({ status: "done" as const }));
    const { el } = card({ onCheck, onSubmit: () => { throw Object.assign(new Error("slow"), { name: "TimeoutError" }); } });
    click(submit(el));
    expect(all(el, "button").map((b) => b.textContent)).toEqual(["Check for me"]);
    click(button(el, "Check for me"));
    expect(onCheck).toHaveBeenCalledTimes(1);
    expect(q(el, ".aui-receipt__title").textContent).toBe("7 items added");
  });

  it("Cancel, and a saved answer: one line, no callback; one it can't read asks again and says so", async () => {
    const onCancel = vi.fn(), onReady = vi.fn();
    const a = card({ onCancel });
    click(button(a.el, "Cancel"));
    expect([onCancel.mock.calls.length, q(a.el, ".aui-receipt").textContent]).toEqual([1, "CancelledNothing was added."]);
    const b = card({ onReady, answer: { selected: ["vent", "nails", "gone"], labels: ["Ridge vent", "Coil nails", "Old row"] } });
    expect(q(b.el, ".aui-receipt").textContent).toBe("3 items addedRidge vent, Coil nails and Old row");
    expect(onReady).not.toHaveBeenCalled();
    const warned = await captureWarnings(() => { b.handle.update({ answer: { selected: [] } }); });
    expect(warned.join()).toContain("Checklist: answer is not { selected: string[] }");
  });

  it("Enter on a row sends it, once; on the search it doesn't", () => {
    const onSubmit = vi.fn(() => new Promise<void>(() => {}));
    const { el } = card({ onSubmit });
    const enter = (x: Element, repeat = false) => x.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, repeat }));
    enter(q(el, "input[type=search]"));
    enter(box(el, "Drip edge, white"), true);
    expect(onSubmit).not.toHaveBeenCalled();
    enter(box(el, "Drip edge, white"));
    enter(box(el, "Drip edge, white"));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});

describe("Checklist, for the agent", () => {
  it("screen(): how many, what the user changed, and a typed value only under edited", () => {
    const { el, handle } = card({}, fixtures.quantities);
    expect(handle.screen()).toMatchObject({ component: "Checklist", phase: "ready", text: "\"What should we reorder?\": 3 of 4 ticked, not sent yet.", selected: { ids: ["cups", "lids", "filters"] } });
    click(box(el, "Napkins"));
    click(box(el, "Lids"));
    type(field(el, "Napkins"), "70");
    const now = handle.screen();
    expect(now.text).toBe("\"What should we reorder?\": 3 of 4 ticked, not sent yet. The user ticked Napkins. The user unticked Lids.");
    expect(now.edited).toEqual({ napkins: { from: 100, to: "70" } });
    expect(now.shown).toEqual({ rows: ["Paper cups, 250 ml", "Lids", "Napkins", "Coffee filters"] });
  });

  it("screen() with a search tells the rows it shows, and not what was typed", () => {
    const { el, handle } = card();
    search(el, "ridge");
    expect(handle.screen()).toMatchObject({ text: "\"Add to the order\": 7 of 9 ticked, not sent yet. The list is filtered.", shown: { rows: ["Ridge cap shingles", "Ridge vent"] } });
  });

  it("the examples are valid", () => {
    for (const data of Object.values(fixtures)) expect(validate("Checklist", data)).toEqual([]);
  });
});
