// Timeline: a read-only chat card with what happened to one record, newest first, grouped by day.
// The days come from the data's dates as written, so the same data always makes the same groups. Words that depend on today
// ("Today", "2 hours ago") replace the date's text after the drawing, so a page drawn on a server has nothing to move.
import { control } from "../../core/control.ts";
import { defineComponent, READY_EVENT, RETRY_EVENT, SCREEN_EVENT, TRACK_EVENT } from "../../core/define.ts";
import { h, patch, type Child } from "../../core/dom.ts";
import { hrefOf, linkTarget, list, num, obj, picture, str } from "../../core/records.ts";
import { renderState } from "../../core/state.ts";
import type { IconName, RenderContext, ScreenState } from "../../core/types.ts";
import { BeforeAfter } from "../../primitives/BeforeAfter.ts";
import { Card } from "../../primitives/Card.ts";
import { Icon } from "../../primitives/Icon.ts";
import { Pages, keepPageHeight, pageRows, pageState, pagesOf } from "../../primitives/Pages.ts";
import { pageWords, recordHead } from "../../primitives/RecordCard.ts";
import { bone } from "../../primitives/Skeleton.ts";
import { schema } from "./schema.gen.ts";
import { timelineLabels, timelineParts } from "./labels.ts";
import type { TimelineChange, TimelineData, TimelineEvent, TimelineKind, TimelineProps } from "./types.ts";

export type { TimelineChange, TimelineData, TimelineEvent, TimelineKind, TimelineLabel, TimelinePart, TimelineProps } from "./types.ts";

type Ctx = RenderContext<TimelineData, never, TimelineProps>;
interface Item { e: Partial<TimelineEvent>; kind: TimelineKind; day: string; at: Date; timed: boolean; key: string }

const MAX_EVENTS = 100;
/** The events a chat starts with. */
const FIRST = 3;
const MAX_CHANGES = 10;

const KINDS: Record<TimelineKind, { icon: IconName; tone: string }> = {
  created: { icon: "plus", tone: "success" },
  updated: { icon: "pencil", tone: "primary" },
  comment: { icon: "message", tone: "primary" },
  status: { icon: "flag", tone: "warning" },
  email: { icon: "mail", tone: "primary" },
  call: { icon: "phone", tone: "success" },
  system: { icon: "zap", tone: "neutral" },
};


/** The events with an action and a date, the newest first: by the day as written, then by the moment. */
function itemsOf(v: unknown): Item[] {
  const ids = new Set<string>();
  return list<TimelineEvent>(v).flatMap((e, i): Item[] => {
    const raw = str(e.at), at = new Date(raw ?? NaN);
    if (!raw || !/^\d{4}-\d{2}-\d{2}/.test(raw) || Number.isNaN(at.getTime()) || !str(e.action)) return [];
    const key = str(e.id) && !ids.has(e.id!) ? e.id! : `#${i}`;
    ids.add(key);
    return [{ e, kind: str(e.kind) && Object.hasOwn(KINDS, e.kind!) ? e.kind! : "system", day: raw.slice(0, 10), at, timed: raw.length > 10, key }];
  }).sort((a, b) => (a.day === b.day ? b.at.getTime() - a.at.getTime() : a.day < b.day ? 1 : -1));
}

const DAY = { month: "short", day: "numeric", timeZone: "UTC" } as const;
const CLOCK = { hour: "numeric", minute: "2-digit" } as const;

function eventRow(ctx: Ctx, x: Item, fresh: boolean): HTMLElement {
  const { part, label, format } = ctx;
  const page = ctx.size === "full";
  const { e, kind, at } = x;
  const { icon, tone } = KINDS[kind];
  const actor = str(e.actor), action = e.action!, detail = str(e.detail);
  const changes = list<TimelineChange>(e.changes, MAX_CHANGES).filter((c) => str(c.field) && str(c.to));
  const given = obj<NonNullable<TimelineEvent["link"]>>(e.link);
  const href = hrefOf(given.href), text = str(given.label);
  const opens = !!text && (!!href || typeof ctx.props.onEventClick === "function");

  const link = (cls: string, inner: Child, name?: string) => {
    const props = {
      ...control("leave", "event", x.key, "open"), class: cls, "aria-label": name,
      onclick: (ev: Event) => {
        ctx.track("event_clicked");
        if (!ctx.emit("eventClick", { event: e })) ev.preventDefault();
      },
    };
    return href ? h("a", { ...props, href, ...linkTarget(href) }, inner) : h("button", { ...props, type: "button" }, inner);
  };
  // An email's subject is in a box, and the box opens the email. Comments and call notes read as quotes.
  const boxed = kind === "email" && !!detail;
  const subject = [Icon("mail", 14), h("span", { class: "aui-timeline__subject" }, detail)];
  const body = !detail ? null
    : boxed && opens ? link(`${part("email")} aui-timeline__email--open`, [subject, h("span", { class: "aui-timeline__go" }, Icon("chevron", 14))], `${text}: ${detail}`)
    : boxed ? h("p", { class: part("email") }, subject)
    : h("p", { class: part(kind === "comment" || kind === "call" ? "quote" : "note") }, detail);

  return h("li", { class: [part("event"), fresh && "aui-timeline__event--new"], key: x.key, "data-kind": kind, tabindex: "-1" },
    h("span", { class: "aui-timeline__node", "data-tone": tone, "aria-hidden": "true" }, actor
      ? [picture(actor, e.actorAvatarUrl, "circle", part("avatar")), page && h("span", { class: "aui-timeline__badge" }, Icon(icon, 10))]
      : h("span", { class: "aui-timeline__system" }, Icon(icon, page ? 14 : 12))),
    h("div", { class: "aui-timeline__body" },
      h("p", { class: "aui-timeline__line" },
        h("span", { class: part("what") },
          h("span", { class: "aui-sr" }, `${label(kind)}: `),
          actor ? [h("span", { class: part("actor") }, actor), ` ${action}`] : action.charAt(0).toUpperCase() + action.slice(1)),
        h("time", { class: `${part("time")} aui-num`, datetime: e.at, title: x.timed ? format.date(at, { dateStyle: "full", timeStyle: "short" }) : null }, x.timed && format.date(at, CLOCK))),
      changes.length > 0 && BeforeAfter({
        className: part("changes"), label: label("changes"), changes: changes.map((c) => ({ label: c.field!, from: str(c.from), to: c.to })), locale: ctx.locale,
        labels: { added: () => label("added"), from: () => `${label("from")} `, to: () => `${label("to")} ` },
      }),
      body,
      opens && !boxed && link(`aui-btn aui-btn--link ${part("open")}`, [text, Icon("chevron", 12)])));
}

/** The words that depend on the reader's today, put in the place of the dates. Only text changes: no part comes or goes. */
function sayToday(ctx: Ctx, days: Item[][]): void {
  const { format, label } = ctx;
  const now = new Date();
  const local = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5;
  const sections = ctx.root.querySelectorAll?.(".aui-timeline__day") ?? [];
  days.forEach((items, i) => {
    const section = sections[i];
    if (!section) return;
    const day = Date.parse(`${items[0]!.day}T00:00:00Z`) / 864e5, ago = local(now) - day;
    const text = ago === 0 ? label("today") : ago === 1 ? label("yesterday") : ago > 1 && ago < 7 ? format.date(items[0]!.day, { ...DAY, weekday: "long" }) : undefined;
    if (text) {
      section.firstElementChild!.textContent = text;
      section.setAttribute("aria-label", text);
    }
    const times = section.querySelectorAll("time");
    items.forEach((x, k) => {
      if (!x.timed) return;
      const own = local(x.at);
      // The moment is on another day where the reader is: its time says which.
      if (own !== day) times[k]!.textContent = format.date(x.at, { month: "short", day: "numeric", ...CLOCK });
      else if (ago === 0) times[k]!.textContent = format.relative(x.at);
    });
  });
}

const WIDTHS = [72, 54, 80, 62];
const skeleton = (): Child => [
  bone("22%", "9px"),
  WIDTHS.map((w, i) => h("div", { class: "aui-timeline__sk-row" },
    bone("22px", "22px", { cls: "aui-bone--round", i }),
    h("div", { class: "aui-timeline__sk-lines" }, bone(`${w}%`, "10px", { i }), bone(`${w - 22}%`, "8px", { i })),
    bone("40px", "8px", { i }))),
];

/** The kind of event the user picked. It stays when the data or the size changes. */
const picked = new WeakMap<HTMLElement, TimelineKind>();

/** What the card shows now: drawn by render, said by describe. */
function read(ctx: Ctx) {
  const d = obj<TimelineData>(ctx.data);
  const all = itemsOf(d.events), every = all.slice(0, MAX_EVENTS);
  // data.visible is the events on a page in a chat; a page has room for all.
  const size = pageRows(num(d.visible) ?? FIRST), whole = ctx.size === "full", state = pageState(ctx.root);
  // A choice between the kinds is worth its place once they aren't all in sight in a chat.
  const kinds = (Object.keys(KINDS) as TimelineKind[]).map((id) => ({ id, count: every.filter((x) => x.kind === id).length })).filter((k) => k.count);
  const filters = kinds.length > 1 && pagesOf(every.length, size) > 1;
  const kind = filters ? kinds.find((k) => k.id === picked.get(ctx.root))?.id : undefined;
  const items = kind ? every.filter((x) => x.kind === kind) : every;
  const pages = whole ? 1 : pagesOf(items.length, size), page = Math.min(state.page, pages);
  const from = pages > 1 ? (page - 1) * size : 0, to = pages > 1 ? Math.min(items.length, page * size) : items.length;
  return { d, every, items, kinds, filters, kind, notShown: all.length - every.length, size, whole, state, page, from, to };
}

function render(ctx: Ctx): void {
  const { label, part, format } = ctx;
  const { d, every, items, kinds, filters, kind, notShown, size, whole, state, page, from, to } = read(ctx);
  const title = str(d.title) ?? "", subtitle = str(d.subtitle), icon = (str(d.icon) ?? "clock") as IconName;
  if (ctx.view !== "ready") return renderState(ctx, { title, subtitle, skeleton });

  const daysOf = (from: number, to: number) => {
    const days: Item[][] = [];
    items.slice(from, to).forEach((x) => {
      const last = days.at(-1);
      if (last?.[0]!.day === x.day) last.push(x); else days.push([x]);
    });
    return days;
  };
  const link = obj<NonNullable<TimelineData["link"]>>(d.link);
  const href = hrefOf(link.href), text = str(link.label), note = str(d.footnote);
  const dayOf = (day: string) => format.date(day, { ...DAY, ...(day.slice(0, 4) !== String(new Date().getFullYear()) && { year: "numeric" }) });
  const feed = (from: number, to: number) => h("div", { class: "aui-timeline__feed" }, daysOf(from, to).map((group) => {
    const day = group[0]!.day, name = dayOf(day);
    return h("section", { class: part("day"), key: day, "aria-label": name },
      h("h4", { class: part("dayTitle"), title: format.date(day, { ...DAY, year: "numeric" }) }, name),
      h("ol", { class: "aui-timeline__list" }, group.map((x) => eventRow(ctx, x, false))));
  }));

  const filter = filters && h("span", { class: ["aui-select", part("filter")] },
    h("select", {
      ...control("input", "kind"), class: "aui-input aui-select__control", "aria-label": label("show"),
      onchange: (e: Event) => {
        const to = (e.currentTarget as HTMLSelectElement).value as TimelineKind | "";
        if (to) picked.set(ctx.root, to); else picked.delete(ctx.root);
        state.page = 1;
        render(ctx);
      },
    },
    h("option", { value: "", selected: !kind }, label("allKinds", { count: format.number(every.length) })),
    kinds.map((k) => h("option", { key: k.id, value: k.id, selected: k.id === kind }, label("oneKind", { kind: label(k.id), count: format.number(k.count) })))),
    Icon("chevron", 14));

  patch(ctx.root, Card({
    header: recordHead(ctx, { title, subtitle, icon, end: filter }),
    className: `aui-rec ${part("card")}`,
    attrs: { "aria-label": title || null },
    body: items.length ? Pages({
      className: "aui-rec__edge", label: title || label("system"), total: items.length, size, all: whole, page, hold: state.hold, locale: ctx.locale, notShown, labels: pageWords(ctx), rows: feed,
      onPage: (to) => { state.page = to; render(ctx); },
    }) : h("p", { class: part("none") }, label("none")),
    footer: (note || (href && text)) && h("footer", { class: ["aui-rec__foot", part("footer")] },
      note && h("span", { class: ["aui-rec__text", part("footnote")] }, note),
      href && text && h("a", {
        ...control("leave", "link"),
        class: `aui-btn aui-btn--ghost ${part("link")}`, href, ...linkTarget(href),
        onclick: (e: Event) => {
          ctx.track("link_clicked");
          if (!ctx.emit("linkClick", { label: text, href })) e.preventDefault();
        },
      }, text)),
  }));
  sayToday(ctx, daysOf(from, to));
  keepPageHeight(ctx.root, state.hold);
}

/** For the agent: the events that show. */
function describe(ctx: Ctx): Partial<ScreenState> {
  if (ctx.view !== "ready") return {};
  const { d, items, kind, from, to } = read(ctx);
  const name = str(d.title) ? `"${d.title}"` : "a timeline";
  if (!items.length) return { text: `The user sees ${name} with no events in it.` };
  const { e } = items[0]!;
  return {
    text: `The user sees ${to - from} of ${items.length} events in ${name}, ${kind ? `only the kind "${kind}", ` : ""}newest first; the newest: ${str(e.actor) ? `${e.actor} ` : ""}${e.action}.`,
    shown: { events: items.slice(from, to).map((x) => str(x.e.id) ?? x.key), ...(kind && { kind }) },
  };
}

export const Timeline = /* @__PURE__ */ defineComponent<TimelineData, never, TimelineProps>({
  name: "Timeline",
  tag: "aui-timeline",
  block: "timeline",
  kind: "read-only",
  meta: {
    title: "Timeline",
    whenToUse: "The user asks what happened to one record (a deal, a ticket, an order): who did what and when, in order. Comments, emails, status moves and field changes, grouped by day.",
    whenNotToUse: "The record's current state matters more than its history (EntityCard). Events across many records (RecordsList or DataTable). A trend in numbers over time (Chart).",
    mobile: "same",
  },
  parts: timelineParts,
  labels: timelineLabels,
  events: {
    ready: READY_EVENT,
    retry: RETRY_EVENT,
    eventClick: { detail: "{ event: TimelineEvent }", cancelable: true, doc: "An event's link was clicked. Prevent it (return false) to open it yourself." },
    linkClick: { detail: "{ label: string; href: string }", cancelable: true, doc: "The footer's link was clicked. Prevent it (return false) to handle the navigation yourself." },
    screenChange: SCREEN_EVENT,
    track: TRACK_EVENT,
  },
  tracks: {
    shown: { doc: "The timeline was first shown." },
    event_clicked: { doc: "The user clicked an event's link (also when your onEventClick handles it). Which one is never sent." },
    link_clicked: { doc: "The user clicked the footer's link (also when your onLinkClick handles it)." },
  },
  reports: [{ from: "onReady", means: "displayed", result: "The timeline was shown; the agent has nothing to wait for." }],
  describe,
  render,
}, schema);
