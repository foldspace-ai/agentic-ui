// Picker: the options and what they say, one choice or several, the search, and the choice on its way, failed, made,
// cancelled and saved.
import { describe, expect, it, vi } from "vitest";
import { Picker, validate, type PickerData } from "../../src/index.ts";
import { fixtures } from "../../src/components/picker/fixtures.ts";
import { captureWarnings, click, tick } from "./helpers.ts";

const host = () => document.body.appendChild(document.createElement("div"));
const plans = (): PickerData => structuredClone(fixtures.default);
const reviewers = (): PickerData => structuredClone(fixtures.reviewers);
const still = { theme: { motion: "none" as const }, locale: "en-US" };
const q = <T extends Element = HTMLElement>(el: Element, sel: string) => el.querySelector<T>(sel)!;
const all = <T extends Element = HTMLElement>(el: Element, sel: string) => [...el.querySelectorAll<T>(sel)];
const option = (el: Element, name: string) => all(el, ".aui-picker__option").find((o) => q(o, ".aui-picker__name").textContent === name)!;
const names = (el: Element) => all(el, ".aui-picker__name").map((n) => n.textContent);
const input = (el: Element, name: string) => q<HTMLInputElement>(option(el, name), "input");
const checked = (el: Element) => all<HTMLInputElement>(el, "input:not([type=search])").filter((i) => i.checked).map((i) => i.value);
const submit = (el: Element) => q<HTMLButtonElement>(el, ".aui-picker__submit");
const status = (el: Element) => q(el, ".aui-picker__status").textContent;
const named = (el: Element, ids: string | null) => (ids ?? "").split(" ").map((id) => el.querySelector(`#${CSS.escape(id)}`)!.textContent).join(" ");
const search = (el: Element, text: string) => {
  const box = q<HTMLInputElement>(el, "input[type=search]");
  box.value = text;
  box.dispatchEvent(new Event("input", { bubbles: true }));
};
const key = (el: Element, name: string, init: KeyboardEventInit = {}) => {
  const e = new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...init });
  el.dispatchEvent(e);
  return e;
};

describe("Picker, one choice", () => {
  it("draws a radio per option, named by its label, badge and price, and described by its line", () => {
    const el = host();
    Picker.mount(el, { data: plans(), ...still });
    const group = q(el, "[role=radiogroup]");
    expect(group.getAttribute("aria-label")).toBe("Choose a plan");
    const radios = all<HTMLInputElement>(group, "input[type=radio]");
    expect(radios).toHaveLength(4);
    expect(new Set(radios.map((r) => r.name)).size).toBe(1);
    const team = input(el, "Team");
    expect(named(el, team.getAttribute("aria-labelledby"))).toBe("TeamRecommended $79per seat / mo");
    expect(named(el, team.getAttribute("aria-describedby"))).toBe("Up to 25 seats, API access, shared dashboards.");
    expect(q(el, ".aui-picker__note").textContent).toContain("Team covers you");
  });

  it("an option that can't be chosen is off and says why instead of its line", () => {
    const el = host();
    Picker.mount(el, { data: { ...plans(), selected: ["starter"] }, ...still });
    expect(input(el, "Starter").disabled).toBe(true);
    expect(q(option(el, "Starter"), ".aui-picker__description").textContent).toBe("Not available for 18 seats. Starter is capped at 5.");
    expect(checked(el)).toEqual([]);
  });

  it("Continue unlocks with a choice; onSubmit gets the id and the label, busy until it settles, then one line", async () => {
    const el = host(), events: unknown[] = [], tracked: string[] = [];
    let done!: () => void;
    const onSubmit = vi.fn(() => new Promise<void>((r) => { done = r; }));
    el.addEventListener("aui-submit", (e) => events.push((e as CustomEvent).detail));
    Picker.mount(el, { data: plans(), ...still, onSubmit, onTrack: (t) => void tracked.push(t.event) });
    expect(submit(el).disabled).toBe(true);
    expect(status(el)).toBe("Choose one");
    click(input(el, "Business"));
    click(input(el, "Team"));
    expect(checked(el)).toEqual(["team"]);
    expect(status(el)).toBe("Team · $79");
    click(submit(el));
    click(submit(el));
    const answer = { selected: ["team"], labels: ["Team"] };
    expect(onSubmit.mock.calls).toEqual([[answer]]);
    expect(events).toEqual([answer]);
    expect(q(el, "section").getAttribute("aria-busy")).toBe("true");
    expect(submit(el).textContent).toBe("Saving…");
    expect(all<HTMLInputElement>(el, "input").every((i) => i.disabled)).toBe(true);
    done();
    await tick();
    expect(q(el, "[role=status]").textContent).toBe("You chose TeamUp to 25 seats, API access, shared dashboards.$79 per seat / mo");
    expect(q(el, "input")).toBeNull();
    expect(tracked).toEqual(["shown", "chosen"]);
  });

  it("Enter on an option continues, like the button; a held key doesn't, and nor does Enter with nothing chosen", () => {
    const el = host(), onSubmit = vi.fn();
    Picker.mount(el, { data: plans(), ...still, onSubmit });
    key(input(el, "Team"), "Enter");
    expect(onSubmit).not.toHaveBeenCalled();
    click(input(el, "Team"));
    key(input(el, "Team"), "Enter", { repeat: true });
    expect(onSubmit).not.toHaveBeenCalled();
    key(input(el, "Team"), "Enter");
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("a failure keeps the choice, shows the message, and the next try works", async () => {
    const el = host(), onSubmit = vi.fn().mockRejectedValueOnce(new Error("That slot was just taken")).mockResolvedValueOnce(undefined);
    Picker.mount(el, { data: plans(), ...still, onSubmit });
    click(input(el, "Team"));
    submit(el).focus();
    click(submit(el));
    await tick();
    const error = q(el, "[role=alert]");
    expect([error.hidden, error.textContent]).toEqual([false, "That slot was just taken"]);
    expect(document.activeElement).toBe(error);
    expect(checked(el)).toEqual(["team"]);
    click(input(el, "Business"));
    expect(q(el, "[role=alert]").hidden).toBe(true);
    click(submit(el));
    await tick();
    expect(onSubmit).toHaveBeenLastCalledWith({ selected: ["business"], labels: ["Business"] });
    expect(q(el, "[role=status]").textContent).toContain("Business");
  });

  it("Cancel: onCancel once, one line, nothing fires again; also from the empty and error states", async () => {
    for (const state of [undefined, { kind: "empty" as const }, { kind: "error" as const }]) {
      const el = host(), onCancel = vi.fn(), tracked: string[] = [];
      Picker.mount(el, { data: plans(), ...still, state, onCancel, onTrack: (t) => void tracked.push(t.event) });
      const cancel = q(el, ".aui-picker__cancel");
      click(cancel);
      click(cancel);
      await tick();
      expect(onCancel).toHaveBeenCalledTimes(1);
      expect(q(el, "[role=status]").textContent).toBe("Cancelled. Nothing was chosen.");
      expect(tracked.at(-1)).toBe("cancelled");
    }
  });

  it("is an input card: its reports say what onSubmit and onCancel mean", () => {
    expect([Picker.def.kind, Picker.def.reports.map((r) => [r.from, r.means])]).toEqual(["input", [["onSubmit", "submitted"], ["onCancel", "cancelled"]]]);
  });
});

describe("Picker, several choices", () => {
  it("checkboxes, the agent's suggestion checked, and a limit that turns the others off until one is unchecked", () => {
    const el = host(), onSubmit = vi.fn();
    Picker.mount(el, { data: reviewers(), ...still, onSubmit });
    expect(q(el, "[role=group]").getAttribute("aria-label")).toBe("Add reviewers");
    expect(all(el, "input[type=checkbox]")).toHaveLength(8);
    expect(checked(el)).toEqual(["priya"]);
    expect(status(el)).toBe("1 of 3 chosen");
    click(input(el, "Mei Lin"));
    click(input(el, "Lee Kim"));
    expect(status(el)).toBe("3 of 3 chosen");
    expect([input(el, "Sam Patel").disabled, input(el, "Lee Kim").disabled]).toEqual([true, false]);
    click(input(el, "Priya Shah"));
    expect(input(el, "Sam Patel").disabled).toBe(false);
    click(submit(el));
    expect(onSubmit).toHaveBeenCalledWith({ selected: ["lee", "mei"], labels: ["Lee Kim", "Mei Lin"] });
    expect(q(el, "[role=status]").textContent).toBe("Review requested from Lee Kim and Mei Lin");
  });

  it("says how many it takes before anything is chosen, and names two and a count after more than three", () => {
    const el = host();
    Picker.mount(el, { data: { ...reviewers(), selected: [] }, ...still });
    expect(status(el)).toBe("Choose up to 3");
    const any = host();
    Picker.mount(any, { data: { ...reviewers(), selected: ["priya", "lee", "sam", "ana"], max: undefined }, ...still });
    expect(status(any)).toBe("4 chosen");
    click(submit(any));
    expect(q(any, "[role=status]").textContent).toBe("Review requested from Priya Shah, Lee Kim, and 2 more");
    const none = host();
    Picker.mount(none, { data: { ...reviewers(), selected: [], max: undefined }, ...still });
    expect(status(none)).toBe("Choose one or more");
  });
});

describe("Picker, the search", () => {
  it("shows from 8 options, filters by every word on the option, and says how many are left", () => {
    const few = host();
    Picker.mount(few, { data: { ...reviewers(), options: reviewers().options.slice(0, 7) }, ...still });
    expect(q(few, "input[type=search]")).toBeNull();
    const el = host();
    Picker.mount(el, { data: reviewers(), ...still });
    const box = q<HTMLInputElement>(el, "input[type=search]");
    expect([box.placeholder, box.getAttribute("aria-label")]).toEqual(["Search 8 options", "Filter the options"]);
    search(el, " finance ");
    expect(names(el)).toEqual(["Tom Becker"]);
    expect(q(el, ".aui-picker__search [role=status]").textContent).toBe("1 of 8 options");
    search(el, "zzz");
    expect(q(el, ".aui-picker__none").textContent).toBe("Nothing matches “zzz”.");
    expect(status(el)).toBe("1 of 3 chosen");
    search(el, "");
    expect(q(el, ".aui-picker__none").hidden).toBe(true);
    expect(q(el, ".aui-picker__search [role=status]").textContent).toBe("");
    expect(names(el)).toHaveLength(8);
  });

  it("100 options: the first rows, all of them on the button, and the search finds one that isn't shown; past 100 it says how many", () => {
    const people = (n: number): PickerData => ({ title: "Owner", options: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, label: `Person ${i}` })) });
    const el = host(), onSubmit = vi.fn();
    Picker.mount(el, { data: people(112), ...still, size: "compact", onSubmit });
    const range = () => el.querySelector(".aui-pager [role=status]")?.textContent;
    expect([names(el), range(), q(el, ".aui-pages__rest").textContent]).toEqual([["Person 0", "Person 1", "Person 2", "Person 3"], "1–4 of 100", "and 12 more"]);
    expect([el.querySelector(".aui-more__btn"), el.querySelector("[data-open]")]).toEqual([null, null]); // no "Show all", nothing scrolls in the card
    click(q(el, ".aui-pager__next"));
    expect([names(el), range()]).toEqual([["Person 4", "Person 5", "Person 6", "Person 7"], "5–8 of 100"]);
    search(el, "person 9");
    // A search starts at its first page.
    expect([names(el), range()]).toEqual([["Person 9", "Person 90", "Person 91", "Person 92"], "1–4 of 11"]);
    search(el, "person 97");
    expect([names(el), range()]).toEqual([["Person 97"], undefined]);
    click(input(el, "Person 97"));
    search(el, "");
    expect(status(el)).toBe("Person 97"); // chosen, though its row isn't in view
    click(submit(el));
    expect(onSubmit).toHaveBeenCalledWith({ selected: ["p97"], labels: ["Person 97"] });
    const page = host();
    Picker.mount(page, { data: people(100), ...still, size: "full" });
    expect([names(page).length, page.querySelector(".aui-pager"), page.querySelector(".aui-pages__rest")]).toEqual([100, null, null]);
  });

  it("in a chat, what the agent suggests is among the first rows; the answer keeps the options' order", () => {
    const el = host(), onSubmit = vi.fn();
    Picker.mount(el, { data: { ...reviewers(), selected: ["mei", "lee"] }, ...still, size: "compact", onSubmit });
    expect(names(el)).toEqual(["Mei Lin", "Priya Shah", "Lee Kim", "Sam Patel"]);
    click(submit(el));
    expect(onSubmit).toHaveBeenCalledWith({ selected: ["lee", "mei"], labels: ["Lee Kim", "Mei Lin"] });
  });

  it("Enter in the search never continues; the down arrow goes to the options", () => {
    const el = host(), onSubmit = vi.fn();
    Picker.mount(el, { data: reviewers(), ...still, onSubmit });
    const box = q(el, "input[type=search]");
    key(box, "Enter");
    expect(onSubmit).not.toHaveBeenCalled();
    expect(key(box, "ArrowDown").defaultPrevented).toBe(true);
    expect((document.activeElement as HTMLInputElement).value).toBe("priya");
  });
});

describe("Picker, none of these", () => {
  const withOther = (other: PickerData["other"] = {}): PickerData => ({ ...reviewers(), other });
  const other = (el: Element) => q<HTMLButtonElement>(el, ".aui-picker__other");
  const type = (el: Element, text: string) => {
    const box = q<HTMLInputElement>(el, "input.aui-input");
    box.value = text;
    box.dispatchEvent(new Event("input", { bubbles: true }));
    return box;
  };

  it("only when the data asks for it: the button, then a field; what the user wrote is the answer", async () => {
    const without = host();
    Picker.mount(without, { data: reviewers(), ...still });
    expect(other(without)).toBeNull();
    const el = host(), onSubmit = vi.fn();
    Picker.mount(el, { data: withOther({ label: "Someone else", question: "Name or email", placeholder: "sam@example.com" }), ...still, onSubmit });
    expect(other(el).textContent).toBe("Someone else");
    other(el).focus();
    click(other(el));
    const box = q<HTMLInputElement>(el, "input.aui-input");
    expect([q(el, "label").textContent, box.placeholder, document.activeElement === box]).toEqual(["Name or email", "sam@example.com", true]);
    expect(all(el, ".aui-picker__option")).toHaveLength(0);
    expect(submit(el).disabled).toBe(true);
    type(el, "   ");
    expect(submit(el).disabled).toBe(true);
    type(el, "  Max Muster ");
    key(box, "Enter");
    await tick();
    expect(onSubmit.mock.calls).toEqual([[{ selected: [], labels: [], other: "Max Muster" }]]);
    expect(q(el, "[role=status]").textContent).toBe("Review requested from Max Muster");
  });

  it("Back goes to the options with the choice as it was, and the focus on the button", () => {
    const el = host();
    Picker.mount(el, { data: withOther(), ...still });
    expect(other(el).textContent).toBe("None of these");
    click(input(el, "Lee Kim"));
    other(el).focus();
    click(other(el));
    type(el, "Max");
    click(q(el, ".aui-picker__back"));
    expect([checked(el), document.activeElement === other(el)]).toEqual([["priya", "lee"], true]);
    click(other(el));
    expect(q<HTMLInputElement>(el, "input.aui-input").value).toBe("Max");
  });

  it("a message for the field shows on it; a saved answer draws what was written", async () => {
    const el = host();
    Picker.mount(el, { data: withOther(), ...still, onSubmit: () => ({ status: "failed", fields: { other: "No one has this name" } }) });
    click(other(el));
    type(el, "Max");
    submit(el).focus();
    click(submit(el));
    await tick();
    const box = q<HTMLInputElement>(el, "input.aui-input");
    expect([box.getAttribute("aria-invalid"), box.value, document.activeElement === box]).toEqual(["true", "Max", true]);
    expect(el.textContent).toContain("No one has this name");
    const saved = host();
    Picker.mount(saved, { data: withOther(), ...still, answer: { selected: [], other: "Max" } });
    expect(q(saved, "[role=status]").textContent).toBe("Review requested from Max");
  });
});

describe("Picker, what the agent hears", () => {
  it("what shows, the search, the choice, and that they wrote their own, but never what they typed", async () => {
    const el = host();
    const card = Picker.mount(el, { data: { ...reviewers(), other: {} }, ...still, size: "compact" });
    expect(card.screen()).toEqual({
      component: "Picker", phase: "ready",
      text: "The user is choosing in \"Add reviewers\" (up to 3); 4 of 8 options show. Chosen so far: Priya Shah. Nothing is sent yet.",
      shown: { options: ["priya", "lee", "sam", "ana"] }, selected: ["priya"],
    });
    search(el, "legal-secret");
    expect(card.screen().text).toContain("0 of 8 options show, filtered by a search");
    expect(JSON.stringify(card.screen())).not.toContain("secret");
    search(el, "");
    click(q(el, ".aui-picker__other"));
    const box = q<HTMLInputElement>(el, "input.aui-input");
    box.value = "Max Muster";
    box.dispatchEvent(new Event("input", { bubbles: true }));
    expect(card.screen().text).toBe("The user wants none of the options in \"Add reviewers\" and is writing their own answer. Nothing is sent yet.");
    click(submit(el));
    await tick();
    expect(card.screen()).toMatchObject({ phase: "done", text: "The user wrote their own answer in \"Add reviewers\"." });
    expect(JSON.stringify(card.screen())).not.toContain("Muster");
    const saved = Picker.mount(host(), { data: reviewers(), ...still, answer: { selected: ["lee", "mei"] } });
    expect(saved.screen()).toMatchObject({ phase: "done", text: "The user chose Lee Kim and Mei Lin in \"Add reviewers\".", selected: ["lee", "mei"] });
  });
});

describe("Picker, updates, a saved answer, words and bad data", () => {
  it("an update keeps the user's choice while its option is there, and what was typed in the search", () => {
    const el = host();
    const card = Picker.mount(el, { data: reviewers(), ...still });
    click(input(el, "Lee Kim"));
    search(el, "l");
    card.update({ data: { ...reviewers(), selected: ["tom"], title: "Again" } });
    expect([checked(el), status(el)]).toEqual([["lee"], "2 of 3 chosen"]); // the search hides Priya, who stays chosen
    expect(q<HTMLInputElement>(el, "input[type=search]").value).toBe("l");
    search(el, "");
    expect(checked(el)).toEqual(["priya", "lee"]);
    card.update({ data: { ...reviewers(), options: reviewers().options.filter((o) => o.id !== "lee") } });
    expect(checked(el)).toEqual(["priya"]);
  });

  it("a saved answer draws its line: no controls, no callback, no event", async () => {
    const onReady = vi.fn(), onTrack = vi.fn();
    const at = (answer: unknown) => {
      const el = host();
      Picker.mount(el, { data: reviewers(), ...still, answer: answer as { cancelled: true }, onReady, onTrack });
      return el;
    };
    expect(q(at({ selected: ["lee"] }), "[role=status]").textContent).toBe("Review requested from Lee KimDesign lead5 open reviews");
    expect(q(at({ selected: ["gone", "lee"], labels: ["Max", "Lee"] }), "[role=status]").textContent).toBe("Review requested from Max and Lee Kim");
    expect(q(at({ cancelled: true }), "[role=status]").textContent).toBe("Cancelled. Nothing was chosen.");
    await tick();
    expect(onReady).not.toHaveBeenCalled();
    expect(onTrack).not.toHaveBeenCalled();
    let el!: HTMLElement;
    const warnings = await captureWarnings(() => { el = at({ selected: [] }); });
    expect(submit(el)).not.toBeNull();
    expect(warnings.join()).toContain("answer is not { selected: string[] } or { cancelled: true }");
  });

  it("every word is a label, with lists and numbers in the reader's language", () => {
    const el = host();
    Picker.mount(el, {
      data: { ...reviewers(), submitLabel: undefined, receiptLabel: undefined }, theme: { motion: "none" }, locale: "de-DE",
      labels: { submit: "Weiter", cancel: "Abbrechen", chosenOf: "{count} von {max}", chosen: "Gewählt:", searchName: "Filtern", search: "{count} durchsuchen" },
    });
    expect([submit(el).textContent, q(el, ".aui-picker__cancel").textContent, status(el)]).toEqual(["Weiter", "Abbrechen", "1 von 3"]);
    expect(q<HTMLInputElement>(el, "input[type=search]").placeholder).toBe("8 durchsuchen");
    click(input(el, "Lee Kim"));
    click(submit(el));
    expect(q(el, "[role=status]").textContent).toBe("Gewählt: Priya Shah und Lee Kim");
  });

  it("draws what it can of wrong data: 100 options at most, no repeated id, no throw", () => {
    const el = host();
    const data = {
      title: "T", multiple: true, max: -4, selected: "a", note: 4, other: "x",
      options: [{ id: "a", label: "A", avatar: "javascript:alert(1)", meta: 5 }, null, { label: "no id" }, { id: "a", label: "again" }, { id: "b" }, ...Array.from({ length: 130 }, (_, i) => ({ id: `x${i}`, label: "X" }))],
    } as unknown as PickerData;
    Picker.mount(el, { data, ...still });
    expect(all(el, ".aui-picker__option")).toHaveLength(100);
    expect(q(el, ".aui-picker__other")).toBeNull();
    expect(all(el, ".aui-picker__name").slice(0, 2).map((n) => n.textContent)).toEqual(["A", "b"]);
    expect(el.innerHTML).not.toContain("javascript:");
    click(input(el, "A"));
    expect(status(el)).toBe("1 of 1 chosen");
    expect(validate("Picker", data).length).toBeGreaterThan(0);
    for (const d of Object.values(fixtures)) expect(validate("Picker", d)).toEqual([]);
    const nothing = host();
    Picker.mount(nothing, { data: {} as PickerData, ...still });
    expect(submit(nothing).disabled).toBe(true);
  });
});
