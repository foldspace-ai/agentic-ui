// Comparison: the grid and what it says in words, rows that match, the best value, and the choice (waiting, busy, failed,
// chosen, cancelled, a saved answer). The choice itself (src/core/settle.ts) is shared with every input card.
import { describe, expect, it, vi } from "vitest";
import { Comparison, validate, type ComparisonData } from "../../src/index.ts";
import { fixtures } from "../../src/components/comparison/fixtures.ts";
import { captureWarnings, click, tick } from "./helpers.ts";

const host = () => document.body.appendChild(document.createElement("div"));
const plans = (): ComparisonData => structuredClone(fixtures.default);
const quotes = (): ComparisonData => structuredClone(fixtures.quotes);
const still = { theme: { motion: "none" as const }, locale: "en-US" };
const q = <T extends Element = HTMLElement>(el: Element, sel: string) => el.querySelector<T>(sel)!;
const all = (el: Element, sel: string) => [...el.querySelectorAll<HTMLElement>(sel)];
const row = (el: Element, label: string) => all(el, ".aui-compare__row").find((r) => r.querySelector(".aui-compare__label")?.firstChild?.textContent === label)!;
const cells = (el: Element, label: string) => all(row(el, label), "[role=cell]").map((c) => c.textContent);
const button = (el: Element) => q<HTMLButtonElement>(el, ".aui-compare__choose");
const radio = (el: Element, id: string) => q<HTMLInputElement>(el, `.aui-compare__input[value="${id}"]`);
/** Marks an option as the user does, and gives the button that chooses it. */
const choose = (el: Element, name: string) => {
  const input = radio(el, name.toLowerCase());
  if (!input.checked) input.click();
  if (button(el).textContent !== `Choose ${name}`) throw new Error(`the button says ${button(el).textContent}`);
  return button(el);
};
function deferred<T = void>() {
  let resolve!: (v: T) => void, reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
}

describe("Comparison, read-only", () => {
  it("draws one column per item and one row per attribute, as a table a screen reader can walk", () => {
    const el = host();
    Comparison.mount(el, { data: quotes(), ...still });
    const table = q(el, "[role=table]");
    expect(table.getAttribute("aria-label")).toBe("Freight quotes for order T-4821");
    expect(all(table, "[role=columnheader]").map((c) => c.textContent)).toEqual(["Attribute", "Acme Logistics, Recommended$4,820 all in", "Globex Freight$4,390 all in"]);
    expect(all(table, "[role=row]")).toHaveLength(8);
    for (const r of all(table, "[role=row]").slice(1)) expect(r.firstElementChild!.getAttribute("role")).toBe("rowheader");
    expect(cells(el, "Total price")).toEqual(["$4,820", "$4,390, best"]);
    expect(cells(el, "Transit time")).toEqual(["5 days, best", "7 days"]);
    expect(cells(el, "Payment terms")).toEqual(["Net 30", "Net 15"]);
  });

  it("shows a number without a format as the data gives it, in the reader's language: 1.6 and 2.1 are never both 2", () => {
    const data = {
      title: "Laptops", items: [{ id: "a", name: "A" }, { id: "b", name: "B" }],
      rows: [
        { label: "Weight", values: { a: 1.6, b: 2.1 }, unit: "kg", better: "lower" },
        { label: "Fine", values: { a: 0.0625, b: 1234.125 } },
        { label: "Rating", kind: "rating", values: { a: 4.62, b: 4.65 }, better: "higher" },
        { label: "Own format", values: { a: 1.66, b: 2.14 }, format: { digits: 1 } },
        { label: "Wrong format", values: { a: 1.6, b: 2.1 }, format: "kg" },
      ],
    } as unknown as ComparisonData;
    const el = host(), de = host();
    Comparison.mount(el, { data, ...still });
    expect(cells(el, "Weight")).toEqual(["1.6 kg, best", "2.1 kg"]);
    expect(cells(el, "Fine")).toEqual(["0.0625", "1,234.125"]);
    expect(cells(el, "Rating")).toEqual(["4.62 out of 5", "4.65 out of 5, best"]);
    expect(cells(el, "Own format")).toEqual(["1.7", "2.1"]);
    expect(cells(el, "Wrong format")).toEqual(["1.6", "2.1"]);
    Comparison.mount(de, { data, ...still, locale: "de-DE" });
    expect(cells(de, "Weight")).toEqual(["1,6 kg, best", "2,1 kg"]);
  });

  it("says yes, no, not included and a rating in words, not only with an icon or a color", () => {
    const el = host();
    Comparison.mount(el, { data: quotes(), ...still });
    expect(cells(el, "Cargo insurance")).toEqual(["Yes", "No"]);
    expect(cells(el, "Carrier rating")).toEqual(["4.6 out of 5, best", "4.1 out of 5"]);
    for (const i of all(el, ".aui-compare__yes, .aui-compare__no, .aui-compare__stars, .aui-compare__star")) expect(i.getAttribute("aria-hidden")).toBe("true");
    const other = host();
    Comparison.mount(other, { data: plans(), ...still });
    expect(cells(other, "API calls")[0]).toBe("–Not included");
    expect(cells(other, "Storage")).toEqual(["10 GB", "100 GB", "1,000 GB, best"]);
  });

  it("the recommended item: the note says why, its column is marked, and the table points at the note", () => {
    const el = host();
    Comparison.mount(el, { data: quotes(), ...still });
    const note = q(el, ".aui-compare__note");
    expect(note.textContent).toMatch(/^Acme Logistics: It costs \$430 more/);
    expect(q(el, "[role=table]").getAttribute("aria-describedby")).toBe(note.id);
    const marked = (root: Element) => all(root, ".aui-compare__item, .aui-compare__cell").filter((c) => c.hasAttribute("data-on")).length;
    expect(marked(el)).toBe(1 + quotes().rows.length);
    expect(q(el, ".aui-compare__item").hasAttribute("data-on")).toBe(true);
    expect(q(el, ".aui-compare__badge").textContent).toBe("Recommended: Acme Logistics");
    const none = host();
    Comparison.mount(none, { data: { ...quotes(), recommended: { id: "gone", reason: "x" } }, ...still });
    expect(q(none, ".aui-compare__note")).toBeNull();
    expect(q(none, ".aui-compare__badge")).toBeNull();
    expect(marked(none)).toBe(0);
  });

  it("a chat shows the rows that differ first, a page at a time, with the switch to only those, without the reason, the counter or a \"Show all\"", () => {
    const el = host();
    const card = Comparison.mount(el, { data: plans(), ...still, size: "compact" });
    const labels = () => all(el, ".aui-compare__label").map((l) => l.firstChild!.textContent);
    const range = () => q(el, ".aui-pager [role=status]").textContent;
    expect([labels().length, range(), el.querySelector(".aui-more__btn"), el.querySelector("[data-open]")]).toEqual([5, "1–5 of 8", null, null]);
    // The one row where the plans are alike comes last.
    expect(labels()).not.toContain("Two-step sign-in");
    expect(all(el, ".aui-compare__group, .aui-compare__count:not(.aui-sr), .aui-compare__legend")).toEqual([]);
    expect(all(el, "[role=switch]")).toHaveLength(1);
    // With pages there is no room for the reason: the agent says it in its message, and the table doesn't point at a note that isn't there.
    expect([el.querySelector(".aui-compare__note"), q(el, "[role=table]").getAttribute("aria-describedby")]).toEqual([null, null]);
    click(q(el, ".aui-pager__next"));
    expect([labels().length, range(), labels().at(-1)]).toEqual([3, "6–8 of 8", "Two-step sign-in"]);
    radio(el, "business").click();
    card.update({ size: "full" });
    expect([labels().length, radio(el, "business").checked, button(el).textContent, q(el, "[role=switch]") !== null]).toEqual([8, true, "Choose Business", true]);
    card.update({ size: "compact" });
    expect([range(), radio(el, "business").checked]).toEqual(["6–8 of 8", true]);
  });

  it("six rows show at once, four options start with four rows, and what is past a maximum is said", () => {
    const at = (rows: number, items: number) => {
      const el = host();
      const options = Array.from({ length: items }, (_, i) => ({ id: `i${i}`, name: `Option ${i}` }));
      Comparison.mount(el, { ...still, size: "compact", data: { title: "T", items: options, rows: Array.from({ length: rows }, (_, i) => ({ label: `Row ${i}`, values: { i0: i } })) } });
      return [all(el, ".aui-compare__label").length, el.querySelector(".aui-pager [role=status]")?.textContent, el.querySelector(".aui-pages__rest")?.textContent, el.querySelector(".aui-compare__rest")?.textContent];
    };
    expect(at(6, 2)).toEqual([6, undefined, undefined, undefined]);
    expect(at(7, 2)).toEqual([5, "1–5 of 7", undefined, undefined]);
    expect(at(7, 4)).toEqual([4, "1–4 of 7", undefined, undefined]);
    expect(at(43, 6)).toEqual([4, "1–4 of 40", "and 3 more", "and 2 more options"]);
  });

  it("a row that is the same everywhere is quiet; the switch hides those rows and says how many", () => {
    const el = host();
    Comparison.mount(el, { data: quotes(), ...still });
    expect(cells(el, "Live tracking")).toEqual(["Yes", "Yes"]);
    expect([row(el, "Live tracking").hasAttribute("data-same"), row(el, "Total price").hasAttribute("data-same")]).toEqual([true, false]);
    const toggle = q(el, "[role=switch]"), count = q(el, ".aui-compare__count");
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    expect(count.textContent).toBe("6 of 7 rows differ");
    click(toggle);
    expect(toggle.isConnected && toggle.getAttribute("aria-checked")).toBe("true");
    expect(row(el, "Live tracking")).toBeUndefined();
    expect(row(el, "Total price")).toBeDefined();
    expect(count.textContent).toBe("6 of 7 rows differ · 1 hidden");
    expect(count.getAttribute("aria-live")).toBe("polite");
  });

  it("onlyDifferences starts with them hidden; the user's own switch stays through an update", () => {
    const el = host();
    const card = Comparison.mount(el, { data: { ...quotes(), onlyDifferences: true }, ...still });
    expect(row(el, "Live tracking")).toBeUndefined();
    click(q(el, "[role=switch]"));
    card.update({ data: { ...quotes(), onlyDifferences: true, title: "Again" } });
    expect(row(el, "Live tracking")).toBeDefined();
  });

  it("a section whose rows are all hidden hides its heading", () => {
    const el = host();
    const data = quotes();
    data.rows[5]!.group = "Service";
    data.rows[6]!.group = "Dates";
    Comparison.mount(el, { data: { ...data, onlyDifferences: true }, ...still });
    expect(all(el, ".aui-compare__group").map((g) => g.textContent)).toEqual(["Dates"]);
    click(q(el, "[role=switch]"));
    expect(all(el, ".aui-compare__group").map((g) => g.textContent)).toEqual(["Service", "Dates"]);
  });

  it("no best value where every item ties, where there is nothing to compare, and without a direction", () => {
    const el = host();
    const items = [{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C" }];
    Comparison.mount(el, { data: { title: "T", items, rows: [
      { label: "Tie", values: { a: 1, b: 1, c: 1 }, better: "higher" },
      { label: "One", values: { a: 1 }, better: "higher" },
      { label: "None", values: { a: 1, b: 2, c: 3 } },
      { label: "Two", values: { a: 2, b: 2, c: 1 }, better: "higher" },
      { label: "Yes", values: { a: true, b: false, c: false }, better: "higher" },
    ] }, ...still });
    expect(all(el, ".aui-compare__cell[data-best]").map((c) => c.textContent)).toEqual(["2, best", "2, best", "Yes, best"]);
    expect(q(el, ".aui-compare__legend").textContent).toBe("Best in its row");
  });

  it("is read-only without selectable: no buttons to choose, the link in the footer reports its click, and onReady says it was shown", async () => {
    const el = host(), onLinkClick = vi.fn((): false => false), onReady = vi.fn(), tracked: string[] = [];
    Comparison.mount(el, { data: { ...quotes(), link: { label: "All quotes", href: "/quotes" } }, ...still, onLinkClick, onReady, onTrack: (t) => void tracked.push(t.event) });
    await tick();
    expect(all(el, ".aui-compare__choose, .aui-compare__cancel")).toHaveLength(0);
    expect(q(el, ".aui-compare__footnote").textContent).toBe("Prices include fuel surcharge");
    const link = q<HTMLAnchorElement>(el, ".aui-compare__link");
    expect(link.getAttribute("href")).toBe("/quotes");
    const e = new MouseEvent("click", { bubbles: true, cancelable: true });
    link.dispatchEvent(e);
    expect(onLinkClick).toHaveBeenCalledWith({ label: "All quotes", href: "/quotes" });
    expect(e.defaultPrevented).toBe(true);
    expect(onReady).toHaveBeenCalledTimes(1);
    expect(tracked).toEqual(["shown", "link_clicked"]);
    expect(Comparison.def.reports.map((r) => [r.from, r.means])).toEqual([["onReady", "displayed"], ["onSubmit", "submitted"], ["onCancel", "cancelled"]]);
  });
});

describe("Comparison, selectable: the card waits for the choice", () => {
  it("choosing: onSubmit gets the id and the name, the card is busy, then one line says what was chosen", async () => {
    const el = host(), wait = deferred(), onSubmit = vi.fn(() => wait.promise), events: unknown[] = [], tracked: string[] = [];
    el.addEventListener("aui-submit", (e) => events.push((e as CustomEvent).detail));
    Comparison.mount(el, { data: plans(), ...still, onSubmit, onTrack: (t) => void tracked.push(t.event) });
    expect(all(el, ".aui-compare__input").map((i) => (i as HTMLInputElement).disabled)).toEqual([true, false, false]);
    expect(q(el, ".aui-compare__off").textContent).toBe("Up to 5 seats");
    const team = button(el);
    expect(team.textContent).toBe("Choose Team"); // the recommended one is marked already
    expect(team.className).toContain("aui-btn--primary");
    click(team);
    click(team);
    radio(el, "business").click(); // off while it is busy
    expect(onSubmit.mock.calls).toEqual([[{ chosen: "team", label: "Team" }]]);
    expect(events).toEqual([{ chosen: "team", label: "Team" }]);
    expect(q(el, "section").getAttribute("aria-busy")).toBe("true");
    expect(all(el, ".aui-compare__choose, .aui-compare__cancel").every((b) => (b as HTMLButtonElement).disabled)).toBe(true);
    expect(el.textContent).toContain("Switching…");
    wait.resolve();
    await tick();
    const line = q(el, "[role=status]");
    expect(line.textContent).toBe("You're moving to Team$29 per seat / mo");
    expect(q(el, "[role=table]")).toBeNull();
    expect(tracked).toEqual(["shown", "chosen"]);
  });

  it("with nothing recommended, or one that can't be chosen, the button waits until the user marks an option", () => {
    for (const recommended of [undefined, { id: "starter", reason: "x" }]) {
      const el = host(), onSubmit = vi.fn();
      Comparison.mount(el, { data: { ...plans(), recommended }, ...still, onSubmit });
      expect([button(el).disabled, button(el).textContent]).toEqual([true, "Choose"]);
      click(choose(el, "Business"));
      expect(onSubmit).toHaveBeenCalledWith({ chosen: "business", label: "Business" });
    }
  });

  it("tells the agent what shows, what the user marked, and what they chose", async () => {
    const el = host();
    const card = Comparison.mount(el, { data: plans(), ...still, size: "compact" });
    expect(card.screen()).toEqual({
      component: "Comparison", phase: "ready",
      text: "The user is comparing Starter, Team, Business in \"Compare plans\"; 5 of 8 rows show. Team is marked, and nothing is chosen yet.",
      shown: { options: ["starter", "team", "business"], rows: ["Seats", "Storage", "API calls", "Shared dashboards", "SSO and audit log"] },
    });
    radio(el, "business").click();
    expect(card.screen()).toMatchObject({ text: expect.stringContaining("Business is marked by the user"), selected: { chosen: "business" } });
    click(button(el));
    await tick();
    expect(card.screen()).toMatchObject({ phase: "done", text: "The user chose Business in \"Compare plans\".", selected: { chosen: "business" } });
    const saved = Comparison.mount(host(), { data: plans(), ...still, answer: { chosen: "team" } });
    expect(saved.screen()).toMatchObject({ phase: "done", text: "The user chose Team in \"Compare plans\"." });
  });

  it("no answer from the server: it says so, offers a check and never a second try", async () => {
    const el = host(), onCheck = vi.fn(() => ({ status: "done" as const, message: "Billed from Monday." }));
    const card = Comparison.mount(el, { data: plans(), ...still, onCheck, onSubmit: () => Promise.reject(Object.assign(new Error("x"), { name: "TimeoutError" })) });
    click(button(el));
    await tick();
    expect(el.textContent).toContain("We don't know if it went through");
    expect(all(el, "button").map((b) => b.textContent)).toEqual(["Check for me"]);
    expect(card.screen().phase).toBe("unknown");
    click(q(el, "button"));
    await tick();
    expect(onCheck).toHaveBeenCalledWith({ chosen: "team", label: "Team" });
    expect(q(el, "[role=status]").textContent).toContain("Billed from Monday.");
  });

  it("a failure keeps the card open with its message, and choosing again works", async () => {
    const el = host(), tracked: string[] = [];
    const onSubmit = vi.fn().mockRejectedValueOnce(new Error("The plan is locked")).mockResolvedValueOnce(undefined);
    Comparison.mount(el, { data: plans(), ...still, onSubmit, onTrack: (t) => void tracked.push(t.event) });
    click(choose(el, "Team"));
    await tick();
    const error = q(el, "[role=alert]");
    expect(error.hidden).toBe(false);
    expect(error.textContent).toBe("The plan is locked");
    expect(q(el, "section").hasAttribute("aria-busy")).toBe(false);
    click(choose(el, "Business"));
    await tick();
    expect(q(el, "[role=status]").textContent).toContain("Business");
    expect(tracked).toEqual(["shown", "chosen", "failed", "chosen"]);
  });

  it("the way out: onCancel once, then the cancelled line; nothing fires again", async () => {
    const el = host(), onCancel = vi.fn(), onSubmit = vi.fn(), tracked: string[] = [];
    Comparison.mount(el, { data: plans(), ...still, onCancel, onSubmit, onTrack: (t) => void tracked.push(t.event) });
    const cancel = q(el, ".aui-compare__cancel");
    expect(cancel.textContent).toBe("Keep my current plan");
    click(cancel);
    click(cancel);
    await tick();
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(q(el, "[role=status]").textContent).toBe("No change. You stay on your current plan.");
    expect(tracked).toEqual(["shown", "cancelled"]);
  });

  it("a saved answer draws its line: no buttons, no callback, no event; the name comes from the data, or from the answer", async () => {
    const onReady = vi.fn(), onTrack = vi.fn();
    const at = (answer: unknown, data = plans()) => {
      const el = host();
      Comparison.mount(el, { data, ...still, answer: answer as { cancelled: true }, onReady, onTrack });
      return el;
    };
    expect(q(at({ chosen: "team" }), "[role=status]").textContent).toBe("You're moving to Team$29 per seat / mo");
    expect(q(at({ chosen: "old", label: "Legacy" }), "[role=status]").textContent).toBe("You're moving to Legacy");
    expect(q(at({ cancelled: true }), "[role=status]").textContent).toBe("No change. You stay on your current plan.");
    await tick();
    expect(onReady).not.toHaveBeenCalled();
    expect(onTrack).not.toHaveBeenCalled();
    let el!: HTMLElement;
    const warnings = await captureWarnings(() => { el = at({ picked: 1 }); });
    expect(all(el, ".aui-compare__choose")).toHaveLength(1);
    expect(warnings.join()).toContain("answer is not { chosen: string } or { cancelled: true }");
  });

  it("empty and error keep the way out when the card waits, and have none when it is read-only", async () => {
    const el = host(), onCancel = vi.fn();
    Comparison.mount(el, { data: plans(), ...still, state: { kind: "empty", title: "No plans" }, onCancel });
    click(q(el, ".aui-compare__cancel"));
    await tick();
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(q(el, "[role=status]").textContent).toBe("No change. You stay on your current plan.");
    const other = host();
    Comparison.mount(other, { data: quotes(), ...still, state: { kind: "error" } });
    expect(q(other, ".aui-compare__cancel")).toBeNull();
  });

  it("the focus goes to the message after a failure, and to the line after the answer", async () => {
    const el = host();
    const onSubmit = vi.fn().mockRejectedValueOnce(new Error("No")).mockResolvedValueOnce(undefined);
    Comparison.mount(el, { data: plans(), ...still, onSubmit });
    choose(el, "Team").focus();
    click(choose(el, "Team"));
    await tick();
    expect(document.activeElement).toBe(q(el, "[role=alert]"));
    choose(el, "Team").focus();
    click(choose(el, "Team"));
    await tick();
    expect(document.activeElement).toBe(q(el, "[role=status]"));
  });
});

describe("Comparison, words, languages and bad data", () => {
  it("every word is a label, and numbers are in the reader's language", () => {
    const el = host();
    Comparison.mount(el, {
      data: { ...plans(), chooseLabel: undefined, cancelLabel: undefined }, theme: { motion: "none" }, locale: "de-DE", dir: "rtl",
      labels: { choose: "Take", cancel: "Neither", best: "top", none: "absent", onlyDifferences: "Differences" },
    });
    expect(el.querySelector("[dir=rtl]")).not.toBeNull();
    expect(cells(el, "Storage")[2]).toBe("1.000 GB, top");
    expect(cells(el, "API calls")[0]).toBe("–absent");
    expect(button(el).textContent).toBe("Take Team");
    const chat = host();
    Comparison.mount(chat, { data: plans(), ...still, size: "compact", labels: { range: "{from} to {to} / {total} rows" } });
    expect(q(chat, ".aui-pager [role=status]").textContent).toBe("1 to 5 / 8 rows");
    expect(q(el, "[role=switch]").textContent).toBe("Differences");
    expect(q(el, ".aui-compare__cancel").textContent).toBe("Neither");
  });

  it("draws what it can of wrong data: 4 items at most, no repeated id, unknown values as not included", () => {
    const el = host();
    const data = {
      title: "T", items: [{ id: "a", name: "A" }, null, { name: "no id" }, { id: "a", name: "again" }, { id: "b" }, { id: "c", name: "C" }, { id: "d", name: "D" }, { id: "e", name: "E" }],
      rows: [{ label: "R", values: { a: { x: 1 }, b: 2, c: Number.NaN } }, null, { label: "S" }, { label: "Stars", kind: "rating", max: -3, values: { a: 9 } }],
      link: { label: "x", href: "javascript:alert(1)" },
    } as unknown as ComparisonData;
    Comparison.mount(el, { data, ...still });
    expect(all(el, ".aui-compare__name").map((n) => n.textContent)).toEqual(["A", "b", "C", "D"]);
    expect(cells(el, "R")).toEqual(["–Not included", "2", "–Not included", "–Not included"]);
    expect(q(el, ".aui-compare__link")).toBeNull();
    expect(validate("Comparison", data).length).toBeGreaterThan(0);
    expect(validate("Comparison", plans())).toEqual([]);
    const nothing = host();
    Comparison.mount(nothing, { data: {} as ComparisonData, ...still });
    expect(q(nothing, "section")).not.toBeNull();
  });
});

describe("Comparison in a chat: only the differences", () => {
  const wide = (): ComparisonData => ({
    title: "T", items: [{ id: "a", name: "A" }, { id: "b", name: "B" }],
    rows: Array.from({ length: 16 }, (_, i) => ({ label: `R${i}`, values: { a: i, b: i % 2 ? i : i + 1 } })),
  });
  it("the switch is there when there is more than one page and some rows match; it leaves the rows that differ", () => {
    const el = host();
    const handle = Comparison.mount(el, { data: wide(), size: "compact", ...still });
    const sw = q<HTMLButtonElement>(el, ".aui-compare__switch");
    expect([sw.getAttribute("role"), sw.getAttribute("aria-checked"), sw.textContent]).toEqual(["switch", "false", "Only differences"]);
    click(sw);
    expect(q(el, ".aui-compare__switch").getAttribute("aria-checked")).toBe("true");
    expect(q(el, ".aui-pager").textContent).toContain("of 8");
    expect(handle.screen()).toMatchObject({ shown: { onlyDifferences: true } });
  });
  it("not when everything is on one page", () => {
    const el = host(), d = wide();
    d.rows = d.rows.slice(0, 3);
    Comparison.mount(el, { data: d, size: "compact", ...still });
    expect(q(el, ".aui-compare__switch")).toBeNull();
  });
});
