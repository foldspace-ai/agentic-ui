// RecordsList, a read-only card with a short list of records: its rows, what opens them, the footer, words, states, bad data.
import { describe, expect, it, vi } from "vitest";
import { RecordsList, validate, type RecordsListData } from "../../src/index.ts";
import { fixtures } from "../../src/components/records-list/fixtures.ts";
import { captureWarnings, click, tick } from "./helpers.ts";

const host = () => { const el = document.createElement("div"); document.body.append(el); return el; };
const data = (): RecordsListData => structuredClone(fixtures.default);
const text = (el: Element, sel: string) => [...el.querySelectorAll(sel)].map((x) => x.textContent);
const mount = (props: Parameters<typeof RecordsList.mount>[1]) => {
  const el = host();
  const handle = RecordsList.mount(el, { theme: { motion: "none" }, locale: "en-US", ...props });
  return { el, handle };
};
/** The same records with nothing to open them. */
const plain = (): RecordsListData => { const d = data(); d.records.forEach((r) => delete r.href); delete d.allHref; return d; };

describe("RecordsList", () => {
  it("draws the title and a row per record: picture, title, detail, value and status", () => {
    const { el } = mount({ data: data() });
    expect(el.querySelector("section")!.getAttribute("aria-label")).toBe("Deals closing this month");
    expect(el.querySelector("h3")!.textContent).toBe("Deals closing this month");
    expect(text(el, ".aui-records__subtitle")).toEqual(["Your pipeline · November"]);
    expect(el.querySelectorAll("ul > li")).toHaveLength(5);
    const row = el.querySelector(".aui-records__row")!;
    expect(row.querySelector(".aui-records__avatar")!.textContent).toBe("AL");
    const title = row.querySelector(".aui-records__recordTitle")!, meta = row.querySelector(".aui-records__meta")!;
    expect([title.textContent, title.getAttribute("title")]).toEqual(["Fleet expansion", "Fleet expansion"]); // may be cut with "…"
    expect([meta.textContent, meta.getAttribute("title")]).toEqual(["Acme Logistics · closes Nov 28", "Acme Logistics · closes Nov 28"]);
    expect(row.querySelector(".aui-records__value")!.textContent).toBe("$48,000");
    expect(row.querySelector(".aui-badge--success")!.textContent).toBe("Commit");
  });

  it("a title with a number in it has an icon, not initials; a name the app gave keeps them", () => {
    const records = [{ id: "1", title: "Order 5531" }, { id: "2", title: "Order 5532", avatar: "Dana Ortiz" }, { id: "3", title: "Acme Logistics" }];
    const marks = [...mount({ data: { title: "T", records } }).el.querySelectorAll(".aui-records__avatar")];
    expect(marks.map((m) => [m.textContent, m.querySelectorAll("svg").length])).toEqual([["", 1], ["DO", 0], ["AL", 0]]);
  });

  it("a record can lead with an icon; a photo wins over it; the title gives the initials when there is no avatar name", () => {
    const records = [{ id: "1", title: "Big Deal", icon: "doc" as const }, { id: "2", title: "Big Deal", icon: "doc" as const, avatarUrl: "/p.png" }, { id: "3", title: "Big Deal" }];
    const rows = [...mount({ data: { title: "T", avatarShape: "circle", records } }).el.querySelectorAll(".aui-records__row")];
    expect(rows[0]!.querySelector(".aui-card__chip svg")).not.toBeNull();
    expect(rows[1]!.querySelector(".aui-avatar--circle img")!.getAttribute("src")).toBe("/p.png");
    expect(rows[2]!.querySelector(".aui-avatar")!.textContent).toBe("BD");
  });

  it("a row is a link with an href, a button when only the app can open it, and neither otherwise", () => {
    const first = mount({ data: data() }).el.querySelector("li > *")!;
    expect([first.tagName, first.getAttribute("href")]).toEqual(["A", "/deals/deal_812"]);
    expect(mount({ data: plain() }).el.querySelectorAll("a, button, .aui-records__chevron")).toHaveLength(0);
    const { el } = mount({ data: plain(), onRecordClick: () => {} });
    expect([...el.querySelectorAll("li > *")].every((r) => r.tagName === "BUTTON" && r.getAttribute("type") === "button")).toBe(true);
  });

  it("a click on a row gives the record itself and is cancelable", () => {
    const onRecordClick = vi.fn((_d: { record: object }) => false as const);
    const given = data();
    const { el } = mount({ data: given, onRecordClick });
    const events: unknown[] = [];
    el.addEventListener("aui-record-click", (e) => events.push((e as CustomEvent).detail));
    const ev = new MouseEvent("click", { bubbles: true, cancelable: true });
    el.querySelectorAll("li > a")[1]!.dispatchEvent(ev);
    expect(onRecordClick.mock.calls).toEqual([[{ record: given.records[1] }]]);
    expect(events).toEqual([{ record: given.records[1] }]);
    expect(ev.defaultPrevented).toBe(true);
  });

  it("Show all: only when there are more and somewhere to go; its click is cancelable", () => {
    const all = (props: object) => mount({ data: data(), ...props }).el.querySelector(".aui-records__showAll");
    expect(all({})!.textContent).toBe("Show all 12 deals");
    expect(all({})!.getAttribute("href")).toBe("/deals?closing=this-month");
    expect(all({ data: { ...data(), total: 5 } })).toBeNull();
    expect(all({ data: plain() })).toBeNull();
    const onShowAll = vi.fn(() => false as const);
    const button = all({ data: plain(), onShowAll })!;
    expect(button.tagName).toBe("BUTTON");
    click(button);
    click(all({ onShowAll })!);
    expect(onShowAll.mock.calls).toEqual([[{}], [{ href: "/deals?closing=this-month" }]]);
  });

  it("the footer's note, or how many are shown; no footer with neither", () => {
    const note = (d: object) => text(mount({ data: { ...data(), ...d } }).el, ".aui-records__footnote");
    expect(note({})).toEqual(["Sorted by close date"]);
    expect(note({ footnote: undefined, total: 1200 })).toEqual(["5 of 1,200"]);
    expect(mount({ data: { ...data(), footnote: undefined, total: undefined } }).el.querySelector("footer")).toBeNull();
  });

  it("no records: says so in the data's words or the default ones", () => {
    expect(text(mount({ data: { title: "T", noun: "deals", records: [] } }).el, ".aui-records__none")).toEqual(["No deals to show."]);
    expect(text(mount({ data: { title: "T", records: [], emptyText: "All done" } }).el, ".aui-records__none")).toEqual(["All done"]);
  });

  const many = (n: number, more: object = {}): RecordsListData => ({ title: "T", records: Array.from({ length: n }, (_, i) => ({ id: `${i}`, title: `R${i}` })), ...more });
  it("40 records: a chat shows 5 on a page with arrows and no \"Show all\" in place; a page shows them all", () => {
    const { el, handle } = mount({ data: many(40), size: "compact" });
    const next = () => el.querySelector<HTMLElement>(".aui-pager__next")!;
    const titles = () => text(el, ".aui-records__recordTitle");
    expect([titles(), text(el, ".aui-pager [role=status]"), el.querySelector(".aui-more__btn"), el.querySelector("[data-open]")]).toEqual([["R0", "R1", "R2", "R3", "R4"], ["1–5 of 40"], null, null]);
    click(next());
    expect([titles(), text(el, ".aui-pager [role=status]")]).toEqual([["R5", "R6", "R7", "R8", "R9"], ["6–10 of 40"]]);
    handle.update({ data: many(39) });
    expect(titles()[0]).toBe("R5"); // still on their page
    handle.update({ data: many(7) });
    expect(titles()).toEqual(["R5", "R6"]); // the last page that exists
    expect(mount({ data: many(40) }).el.querySelectorAll("li")).toHaveLength(40);
    expect(mount({ data: many(6), size: "compact" }).el.querySelectorAll("li")).toHaveLength(6); // no second page for one row
  });

  it("what isn't there is said: past 50 records, and past the rows the app sent; with a link to all, the link and the note say it", async () => {
    await captureWarnings(() => {
      const past = mount({ data: many(62) }).el;
      expect([past.querySelectorAll("li").length, text(past, ".aui-pages__rest")]).toEqual([50, ["and 12 more"]]);
    });
    expect(text(mount({ data: many(5, { total: 12 }) }).el, ".aui-pages__rest")).toEqual(["and 7 more"]);
    const { el } = mount({ data: many(20, { total: 120, allHref: "/all" }), size: "compact" });
    expect([text(el, ".aui-pages__rest"), text(el, ".aui-pager [role=status]"), text(el, ".aui-records__showAll"), text(el, ".aui-records__footnote")]).toEqual([[], ["1–5 of 20"], ["Show all 120 records"], ["20 of 120"]]);
  });

  it("tells the agent which records show, by id", () => {
    const { el, handle } = mount({ data: many(40, { total: 120, noun: "deals" }), size: "compact" });
    expect(handle.screen()).toEqual({ component: "RecordsList", phase: "ready", text: "The user sees 5 of 120 deals in \"T\".", shown: { records: ["0", "1", "2", "3", "4"] } });
    click(el.querySelector(".aui-pager__next"));
    expect(handle.screen()).toMatchObject({ text: "The user sees 5 of 120 deals in \"T\".", shown: { records: ["5", "6", "7", "8", "9"] } });
    handle.update({ data: many(0) });
    expect(handle.screen()).toMatchObject({ text: "The user sees \"T\" with no records in it." });
  });

  it("is read-only: onReady once, displayed; its flow events are shown, record_clicked and show_all_clicked, with no data", async () => {
    expect([RecordsList.def.kind, RecordsList.def.reports.map((r) => [r.from, r.means])]).toEqual(["read-only", [["onReady", "displayed"]]]);
    const onReady = vi.fn(), onTrack = vi.fn(), no = () => false as const;
    const { el, handle } = mount({ data: data(), onReady, onTrack, onRecordClick: no, onShowAll: no });
    handle.update({ data: data() });
    await tick();
    for (const a of el.querySelectorAll("a")) click(a);
    expect(onReady).toHaveBeenCalledTimes(1);
    expect(onTrack.mock.calls.map((c) => c[0].event)).toEqual(["shown", "record_clicked", "show_all_clicked"]);
    expect(JSON.stringify(onTrack.mock.calls)).not.toContain("deal_");
  });

  it("update() keeps each record's row when they change places", () => {
    const { el, handle } = mount({ data: data() });
    const [first, second] = el.querySelectorAll("li");
    const next = data();
    next.records.reverse();
    handle.update({ data: next });
    const rows = [...el.querySelectorAll("li")];
    expect(rows.slice(-2).map((r) => [second, first].indexOf(r))).toEqual([0, 1]);
  });
});

describe("RecordsList: classNames, labels, locale, states", () => {
  it("takes the app's classes and words", () => {
    const { el } = mount({
      data: { ...data(), footnote: undefined }, classNames: { root: "r", row: "my-row", status: "my-status" },
      labels: { showAll: (p: { total: string; noun: string }) => `Alle ${p.total} ${p.noun}`, count: "{shown}/{total}" },
    });
    expect(el.querySelectorAll(".aui-records.r .aui-records__row.my-row .my-status")).toHaveLength(5);
    expect(text(el, ".aui-records__showAll")).toEqual(["Alle 12 deals"]);
    expect(text(el, ".aui-records__footnote")).toEqual(["5/12"]);
  });

  it("numbers are in the reader's locale, and the arrows mirror", () => {
    const { el } = mount({ data: data(), locale: "he-IL", dir: "rtl" });
    expect(text(el, ".aui-records__value")[0]).toBe(new Intl.NumberFormat("he-IL", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(48000));
    expect(el.querySelectorAll(".aui-records__chevron .aui-icon--dir")).toHaveLength(5);
  });

  it("loading: rows of bones under the title; empty and error as any card's", async () => {
    const { el, handle } = mount({ state: "loading", data: { title: "Deals", records: [] } });
    expect(el.querySelector('[role="status"]')!.getAttribute("aria-busy")).toBe("true");
    expect(el.querySelectorAll("li")).toHaveLength(5);
    expect(el.querySelector("h3")!.textContent).toBe("Deals");
    const onRetry = vi.fn();
    handle.update({ state: { kind: "empty", title: "No deals close this month" }, onRetry });
    expect(text(el, ".aui-empty__title")).toEqual(["No deals close this month"]);
    handle.update({ state: { kind: "error" } });
    click(el.querySelector(".aui-error__retry"));
    await tick();
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

describe("RecordsList: bad data", () => {
  it("never throws, says the JSON path, shows text as text, skips what has no title and drops a bad link", async () => {
    const bad = {
      title: "<b>Deals</b>", total: "many", noun: 4, allHref: "javascript:alert(1)",
      records: [
        { id: "1" }, { id: "2", title: "<i>Two</i>", href: "javascript:alert(1)", value: {}, status: { label: 3 }, avatarUrl: "javascript:alert(1)" }, null, "x",
        { id: "2", title: "Same id", value: 3, format: "loud", status: { label: "S", tone: "loud" } },
      ],
    };
    let el!: HTMLElement;
    const warnings = await captureWarnings(() => { el = mount({ data: bad as never }).el; });
    expect(warnings).toEqual(validate("RecordsList", bad).map((i) => `[agentic-ui] RecordsList: ${i.path} ${i.message}`));
    expect(warnings).toContain("[agentic-ui] RecordsList: data.records[0].title is missing");
    expect(text(el, ".aui-records__recordTitle")).toEqual(["<i>Two</i>", "Same id"]);
    expect(text(el, ".aui-badge--neutral")).toEqual(["S"]);
    expect(el.querySelectorAll("b, a, img, footer")).toHaveLength(0);
  });

  it("garbage instead of data draws an empty card, no throw", async () => {
    for (const junk of [undefined, null, 42, "x", [], { title: 5, records: "no" }]) {
      const el = host();
      await captureWarnings(() => expect(() => RecordsList.mount(el, { data: junk as never })).not.toThrow());
      expect(el.querySelector(".aui-records__none"), String(junk)).not.toBeNull();
    }
    for (const d of Object.values(fixtures)) expect(validate("RecordsList", d)).toEqual([]);
  });
});
