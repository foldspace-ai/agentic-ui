// Timeline, a read-only card with what happened to one record: order, days, events, links, "earlier", words, states, bad data.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Timeline, validate, type TimelineData, type TimelineEvent } from "../../src/index.ts";
import { fixtures } from "../../src/components/timeline/fixtures.ts";
import { captureWarnings, click, tick } from "./helpers.ts";

const host = () => { const el = document.createElement("div"); document.body.append(el); return el; };
const data = (): TimelineData => structuredClone(fixtures.default);
const text = (el: Element, sel: string) => [...el.querySelectorAll(sel)].map((x) => x.textContent);
const mount = (props: Parameters<typeof Timeline.mount>[1]) => {
  const el = host();
  const handle = Timeline.mount(el, { theme: { motion: "none" }, locale: "en-US", ...props });
  return { el, handle };
};
const event = (id: string, at: string, more: Partial<TimelineEvent> = {}): TimelineEvent => ({ id, kind: "comment", actor: "Dana Ortiz", action: `did ${id}`, at, ...more });
const of = (...events: TimelineEvent[]): TimelineData => ({ title: "T", events });
/** The same moment as clock time where the test runs. */
const clock = (at: string) => new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" }).format(new Date(at));

describe("Timeline", () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-11-20T14:58:00Z") }); });
  afterEach(() => { vi.useRealTimers(); });

  it("newest first, grouped by day, in any order the data has; each event says who, what and when", () => {
    const d = data();
    d.events.reverse();
    d.visible = 99;
    const { el } = mount({ data: d });
    expect(el.querySelector("section")!.getAttribute("aria-label")).toBe("EU rollout · Globex Retail");
    expect(text(el, "h4")).toEqual(["Today", "Yesterday", "Wednesday, Nov 18", "Tuesday, Nov 17", "Monday, Nov 16", "Sunday, Nov 15", "Nov 11"]);
    expect([...el.querySelectorAll(".aui-timeline__day")].map((s) => s.querySelectorAll("li[data-kind]").length)).toEqual([3, 2, 1, 1, 1, 1, 2]);
    expect(text(el, ".aui-timeline__what").slice(0, 2)).toEqual(["Comment: Dana Ortiz left a comment", "Email: Sam Patel emailed Erin Walsh"]);
    expect(text(el, ".aui-timeline__what")[5]).toBe("Automatic: At-risk flag cleared after Globex Retail replied"); // nobody did it: the action is the sentence
    expect(text(el, "time").slice(0, 4)).toEqual(["12 minutes ago", "2 hours ago", "3 hours ago", clock("2026-11-19T14:40:00Z")]);
    const time = el.querySelector("time")!;
    expect([time.getAttribute("datetime"), time.getAttribute("title")]).toEqual(["2026-11-20T14:46:00Z", expect.stringContaining("November 20, 2026")]);
  });

  it("the day is the one written in the data, also when the reader's clock says another", () => {
    const { el } = mount({ data: of(event("a", "2026-11-12T00:01:00+14:00"), event("b", "2026-11-12T23:59:00-12:00"), event("c", "2026-11-10")) });
    expect(text(el, "h4")).toEqual(["Nov 12", "Nov 10"]);
    expect(text(el, "time").slice(0, 2).some((t) => /^Nov 1[123], /.test(t!))).toBe(true); // one of them is another day here: its time says which
    expect(text(el, "time")[2]).toBe(""); // a day with no time
  });

  it("an event's changes, its comment, its email box and its note", () => {
    const { el } = mount({ data: data() });
    expect(text(el, ".aui-timeline__changes > li").slice(0, 3)).toEqual(["Stagefrom Proposalto Negotiation", "Amountfrom $64,000to $72,000", "Close datefrom Dec 12to Nov 30"]);
    expect(el.querySelector(".aui-timeline__changes")!.getAttribute("aria-label")).toBe("What changed");
    expect(text(mount({ data: of(event("a", "2026-11-12", { changes: [{ field: "Stage", to: "Won" }] })) }).el, ".aui-timeline__changes > li")).toEqual(["StageNewWon"]);
    const quote = el.querySelector(".aui-timeline__quote")!;
    expect(quote.textContent).toContain("Legal signed off");
    expect(quote.hasAttribute("title")).toBe(false); // all of it shows
    const email = el.querySelector("a.aui-timeline__email")!;
    expect([email.textContent, email.getAttribute("href"), email.getAttribute("aria-label")]).toEqual(["Revised order form for the EU rollout (v3)", "/emails/ev_310", "Open email: Revised order form for the EU rollout (v3)"]);
    expect(text(el, "a.aui-timeline__open")).toEqual(["Open call notes"]);
    expect(text(mount({ data: of(event("a", "2026-11-12", { kind: "email", detail: "Re: prices" }), event("b", "2026-11-11", { kind: "system", detail: "A note" })) }).el, "p.aui-timeline__email, p.aui-timeline__note")).toEqual(["Re: prices", "A note"]);
  });

  it("an event's link: the event itself in the callback, cancelable, and a button when only the app can open it", () => {
    const onEventClick = vi.fn((_d: { event: object }) => false as const);
    const given = data();
    const { el } = mount({ data: given, onEventClick });
    const ev = new MouseEvent("click", { bubbles: true, cancelable: true });
    el.querySelector("a.aui-timeline__email")!.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
    expect(onEventClick.mock.calls).toEqual([[{ event: given.events[1] }]]);
    const only = of(event("a", "2026-11-12", { link: { label: "Open" } }));
    expect(mount({ data: only }).el.querySelector(".aui-timeline__open")).toBeNull();
    const button = mount({ data: only, onEventClick }).el.querySelector(".aui-timeline__open")!;
    expect(button.tagName).toBe("BUTTON");
    click(button);
    expect(onEventClick).toHaveBeenCalledTimes(2);
  });

  it("a chat starts with the newest: the button only when it hides two or more; the focus goes to the first one that appears, and an update keeps it open", () => {
    const chat = (d: TimelineData) => mount({ data: d, size: "compact" });
    const { el, handle } = chat(data());
    const items = () => el.querySelectorAll("li[data-kind]");
    const more = () => el.querySelector<HTMLButtonElement>(".aui-more__btn")!;
    expect([items().length, more().textContent, more().getAttribute("aria-expanded")]).toEqual([3, "Show all 11", "false"]);
    click(more());
    expect([items().length, more().textContent, more().getAttribute("aria-expanded")]).toEqual([11, "Show less", "true"]);
    expect(document.activeElement).toBe(items()[3]);
    handle.update({ data: data() });
    expect(items()).toHaveLength(11);
    more().focus();
    click(more());
    expect([items().length, document.activeElement]).toEqual([3, more()]);
    expect(chat({ ...data(), visible: 6 }).el.querySelectorAll("li[data-kind]")).toHaveLength(6);
    expect(chat({ ...data(), visible: 10 }).el.querySelector(".aui-more__btn")).toBeNull(); // one more: it shows
    expect(text(chat({ ...data(), visible: 10 }).el, "li[data-kind]")).toHaveLength(11);
    handle.update({ size: "full" });
    expect([items().length, el.querySelector(".aui-more__btn")]).toEqual([11, null]); // a page shows all of them
  });

  it("past 100 events it keeps the newest and says how many more there are", () => {
    const { el } = mount({ data: of(...Array.from({ length: 112 }, (_, i) => event(`e${i}`, new Date(Date.UTC(2026, 0, 1 + i)).toISOString()))) });
    expect(el.querySelectorAll("li[data-kind]")).toHaveLength(100);
    expect(text(el, ".aui-timeline__what")[0]).toContain("did e111");
    expect(text(el, ".aui-more__rest")).toEqual(["and 12 more"]);
  });

  it("tells the agent which events show, newest first", () => {
    const { el, handle } = mount({ data: data(), size: "compact" });
    expect(handle.screen()).toEqual({
      component: "Timeline", phase: "ready",
      text: "The user sees 3 of 11 events in \"EU rollout · Globex Retail\", newest first; the newest: Dana Ortiz left a comment.",
      shown: { events: ["ev_311", "ev_310", "ev_309"] },
    });
    click(el.querySelector(".aui-more__btn"));
    expect(handle.screen()).toMatchObject({ text: expect.stringContaining("sees 11 of 11 events"), shown: { events: expect.arrayContaining(["ev_279"]) } });
    expect(mount({ data: of() }).handle.screen()).toMatchObject({ text: "The user sees \"T\" with no events in it." });
  });

  it("the footer: a note and a link, which is cancelable; no footer with neither", () => {
    const onLinkClick = vi.fn(() => false as const);
    const { el } = mount({ data: { ...data(), footnote: "Last 30 days" }, onLinkClick });
    expect(text(el, ".aui-timeline__footnote")).toEqual(["Last 30 days"]);
    click(el.querySelector(".aui-timeline__link"));
    expect(onLinkClick.mock.calls).toEqual([[{ label: "Open deal", href: "/deals/deal_801" }]]);
    expect(mount({ data: of() }).el.querySelector("footer")).toBeNull();
    expect(text(mount({ data: of() }).el, ".aui-timeline__none")).toEqual(["Nothing has happened here yet."]);
  });

  it("is read-only: onReady once, displayed; its flow events have no data", async () => {
    expect([Timeline.def.kind, Timeline.def.reports.map((r) => [r.from, r.means])]).toEqual(["read-only", [["onReady", "displayed"]]]);
    const onReady = vi.fn(), onTrack = vi.fn(), no = () => false as const;
    const { el, handle } = mount({ data: data(), onReady, onTrack, onEventClick: no, onLinkClick: no });
    handle.update({ data: data() });
    await tick();
    click(el.querySelector(".aui-timeline__open"));
    click(el.querySelector(".aui-timeline__link"));
    expect(onReady).toHaveBeenCalledTimes(1);
    expect(onTrack.mock.calls.map((c) => c[0].event)).toEqual(["shown", "event_clicked", "link_clicked"]);
    expect(JSON.stringify(onTrack.mock.calls)).not.toContain("ev_");
  });

  it("takes the app's classes, words and locale", () => {
    const { el } = mount({ data: { ...data(), visible: 5 }, size: "compact", locale: "de-DE", classNames: { root: "r", day: "my-day" }, labels: { today: "Heute", yesterday: "Gestern", showAll: (p: { total: string }) => `Alle ${p.total}`, comment: "Kommentar" } });
    expect(text(el, ".aui-timeline.r .my-day h4")).toEqual(["Heute", "Gestern"]);
    expect(text(el, ".aui-more__btn")).toEqual(["Alle 11"]);
    expect(text(el, "time")[0]).toBe("vor 12 Minuten");
    expect(text(el, ".aui-timeline__what")[0]).toContain("Kommentar: ");
  });

  it("loading: a day and four events of bones; empty and error as any card's", () => {
    const { el, handle } = mount({ state: "loading", data: { title: "Deal", events: [] } });
    expect(el.querySelector('[role="status"]')!.getAttribute("aria-busy")).toBe("true");
    expect(el.querySelectorAll(".aui-timeline__sk-row")).toHaveLength(4);
    handle.update({ state: { kind: "empty", title: "No activity yet" } });
    expect(text(el, ".aui-empty__title")).toEqual(["No activity yet"]);
  });
});

describe("Timeline: bad data", () => {
  it("never throws, says the JSON path, shows text as text, skips what has no date or action and drops a bad link", async () => {
    const bad = {
      title: "<b>T</b>", visible: "all", link: { label: "x", href: "javascript:alert(1)" },
      events: [
        { id: "1", kind: "loud", action: "<i>one</i>", at: "2026-11-20T12:00:00Z", changes: [{ field: 3 }, null, { field: "F", to: "<u>x</u>" }], link: { label: "Go", href: "javascript:alert(1)" }, actorAvatarUrl: 4 },
        { id: "2", kind: "comment", action: "no date" }, { id: "3", kind: "comment", action: "bad date", at: "soon" }, { id: "4", kind: "comment", at: "2026-11-20" }, null, "x",
        { id: "1", kind: "comment", actor: "A", action: "same id", at: "2026-11-19T12:00:00Z", detail: { a: 1 } },
      ],
    };
    let el!: HTMLElement;
    const warnings = await captureWarnings(() => { el = mount({ data: bad as never }).el; });
    expect(warnings).toEqual(validate("Timeline", bad).map((i) => `[agentic-ui] Timeline: ${i.path} ${i.message}`));
    expect(warnings).toContain("[agentic-ui] Timeline: data.events[1].at is missing");
    expect(text(el, ".aui-timeline__what")).toEqual(["Automatic: <i>one</i>", "Comment: A same id"]);
    expect(text(el, ".aui-timeline__changes > li")).toEqual(["FNew<u>x</u>"]);
    expect(el.querySelectorAll("b, i, u, a, footer")).toHaveLength(0);
  });

  it("garbage instead of data draws an empty card, no throw", async () => {
    for (const junk of [undefined, null, 42, "x", [], { title: 5, events: "no" }]) {
      const el = host();
      await captureWarnings(() => expect(() => Timeline.mount(el, { data: junk as never })).not.toThrow());
      expect(el.querySelector(".aui-timeline__none"), String(junk)).not.toBeNull();
    }
    for (const d of Object.values(fixtures)) expect(validate("Timeline", d)).toEqual([]);
  });
});
