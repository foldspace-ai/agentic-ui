// EntityCard: a read-only chat card with one record at a glance: what it is, its status and the fields that matter.
import { control } from "../../core/control.ts";
import { defineComponent, READY_EVENT, RETRY_EVENT, SCREEN_EVENT, TRACK_EVENT } from "../../core/define.ts";
import { h, patch, type Child } from "../../core/dom.ts";
import { hrefOf, isExternal, linkTarget, list, num, numbered, obj, picture, shown, str, toneOf } from "../../core/records.ts";
import { renderState } from "../../core/state.ts";
import type { RenderContext, ScreenState } from "../../core/types.ts";
import { Badge } from "../../primitives/Badge.ts";
import { Card } from "../../primitives/Card.ts";
import { Icon } from "../../primitives/Icon.ts";
import { firstOf, moreWords } from "../../primitives/RecordCard.ts";
import { ShowMore } from "../../primitives/ShowMore.ts";
import { bone } from "../../primitives/Skeleton.ts";
import { schema } from "./schema.gen.ts";
import { entityLabels, entityParts } from "./labels.ts";
import type { EntityCardData, EntityCardProps, EntityField, EntityLink, EntityLinkClick } from "./types.ts";

export type { EntityCardData, EntityCardLabel, EntityCardPart, EntityCardProps, EntityField, EntityLink, EntityLinkClick } from "./types.ts";

type Ctx = RenderContext<EntityCardData, never, EntityCardProps>;

const MAX_FIELDS = 12;
/** The fields a chat starts with. */
const FIRST = 6;
const MAX_LINKS = 2;
/** The cards whose user opened all fields. It stays when the data or the size changes. */
const opened = /* @__PURE__ */ new WeakSet<Element>();

/** A link or a button was clicked: onLinkClick / aui-link-click, and the page stays when that is prevented. */
const onClick = (ctx: Ctx, detail: EntityLinkClick) => (e: Event) => {
  ctx.track("link_clicked");
  if (!ctx.emit("linkClick", detail)) e.preventDefault();
};

/** Which fields take the whole row: the wide ones, and one left alone on its row (no empty half-cells). */
function wideRows(fields: Partial<EntityField>[]): boolean[] {
  const wide = fields.map((f) => f.wide === true);
  let col = 0;
  fields.forEach((_, i) => {
    if (!wide[i]) { col = 1 - col; return; }
    if (col) wide[i - 1] = true;
    col = 0;
  });
  if (col) wide[fields.length - 1] = true;
  return wide;
}

function field(ctx: Ctx, f: Partial<EntityField>, wide: boolean, at: number): HTMLElement {
  const { part, format } = ctx;
  const label = f.label!;
  const value = shown(format, f.value, f.format);
  const href = hrefOf(f.href);
  const meter = num(f.meter);
  const pct = meter === undefined ? undefined : Math.max(0, Math.min(100, meter));
  return h("div", { class: part("field"), "data-wide": wide },
    h("dt", { class: part("label") }, str(f.icon) && Icon(f.icon!, 13), label),
    h("dd", { class: part("value") },
      h("span", { class: "aui-num" }, href ? h("a", { ...control("leave", "field", at, "link"), href, ...linkTarget(href), onclick: onClick(ctx, { label, href }) }, value) : value),
      str(f.hint) && h("span", { class: part("hint") }, f.hint),
      pct !== undefined && h("span", {
        class: part("meter"), role: "meter", "data-tone": toneOf(f.tone, "primary"),
        "aria-label": label, "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": pct,
      }, h("span", { style: { width: `${pct}%` } }))));
}

function footerLinks(ctx: Ctx, d: Partial<EntityCardData>): HTMLElement[] {
  const links = list<EntityLink>(d.links, MAX_LINKS)
    .map((l) => ({ ...l, label: str(l.label), href: hrefOf(l.href), id: str(l.id) }))
    // Without an href only the app can do something: no dead button when it doesn't listen.
    .filter((l) => l.label && (l.href || typeof ctx.props.onLinkClick === "function"));
  const primary = links.findIndex((l) => l.primary === true);
  return links.map(({ label, href, id, icon }, i) => {
    const look = i === primary ? "primary" : primary >= 0 ? "ghost" : "link";
    const detail: EntityLinkClick = { label: label!, ...(id && { id }), ...(href && { href }) };
    const props = { ...control(href ? "leave" : "commit", "link", id ?? `#${i}`), class: `aui-btn aui-btn--${look} ${ctx.part("link")}`, onclick: onClick(ctx, detail) };
    const inner: Child[] = [str(icon) && Icon(icon!, 14), label, !str(icon) && look === "link" && Icon(href && isExternal(href) ? "external" : "chevron", 14)];
    return href ? h("a", { ...props, href, ...linkTarget(href) }, inner) : h("button", { ...props, type: "button" }, inner);
  });
}

/** The record in bones: the avatar with the name (when it is known), and the fields. */
function skeleton(ctx: Ctx, d: Partial<EntityCardData>): Child {
  const name = str(d.name), kind = str(d.kind);
  return [
    h("div", { class: "aui-entity__header" },
      bone("38px", "38px", { cls: d.avatarShape === "circle" ? "aui-bone--round" : "aui-bone--box" }),
      name
        ? h("div", { class: "aui-entity__id" }, kind && h("span", { class: ctx.part("kind") }, kind), h("p", { class: ctx.part("name") }, name))
        : h("div", { class: "aui-entity__id aui-entity__sk-id" }, bone("22%", "8px"), bone("58%", "14px")),
      bone("88px", "20px", { cls: "aui-entity__sk-status" })),
    h("div", { class: "aui-rec__edge aui-entity__fields" }, [38, 30, 44, 34, 48, 40].map((w, i) =>
      h("div", { class: "aui-entity__field aui-entity__sk-field" }, bone(`${w}%`, "8px", { i }), bone(`${[62, 54, 70, 58, 46, 66][i]}%`, "11px", { i })))),
  ];
}

/** The fields that can show, and how many do now: drawn by render, said by describe. */
function read(ctx: Ctx) {
  const d = obj<EntityCardData>(ctx.data);
  const given = list<EntityField>(d.fields).filter((f) => str(f.label) && shown(ctx.format, f.value) !== undefined), fields = given.slice(0, MAX_FIELDS);
  const first = firstOf(fields.length, FIRST), open = opened.has(ctx.root);
  return { d, fields, first, open, notShown: given.length - fields.length, count: open || ctx.size === "full" ? fields.length : first };
}

/** For the agent: the record, and which of its fields show. */
function describe(ctx: Ctx): Partial<ScreenState> {
  if (ctx.view !== "ready") return {};
  const { d, fields, count } = read(ctx);
  const kind = str(d.kind), status = str(obj<NonNullable<EntityCardData["status"]>>(d.status).label);
  return {
    text: `The user sees ${kind ? `${kind} ` : ""}"${str(d.name) ?? ""}"${status ? `, ${status},` : ""} with ${count} of ${fields.length} fields.`,
    shown: { fields: fields.slice(0, count).map((f) => f.label!) },
  };
}

export const EntityCard = /* @__PURE__ */ defineComponent<EntityCardData, never, EntityCardProps>({
  name: "EntityCard",
  tag: "aui-entity-card",
  block: "entity",
  kind: "read-only",
  meta: {
    title: "Entity card",
    whenToUse: "The user asks about one record (an account, a contact, an order, a project): what it is, its status and 4–12 key fields, with a way to open it in your app.",
    whenNotToUse: "Several records (RecordsList or DataTable). The user wants to change the record (FormApproval). More than 12 fields or long text (link to the record, or a canvas).",
    mobile: "same",
  },
  parts: entityParts,
  labels: entityLabels,
  events: {
    ready: READY_EVENT,
    retry: RETRY_EVENT,
    linkClick: { detail: "{ label: string; id?: string; href?: string }", cancelable: true, doc: "A footer link or a field's link was clicked. Prevent it (return false) to handle the navigation yourself." },
    screenChange: SCREEN_EVENT,
    track: TRACK_EVENT,
  },
  tracks: {
    shown: { doc: "The record was first shown." },
    link_clicked: { doc: "The user clicked a footer link or a field's link (also when your onLinkClick handles it)." },
  },
  reports: [{ from: "onReady", means: "displayed", result: "The record was shown; the agent has nothing to wait for." }],
  describe,
  render,
}, schema);

function render(ctx: Ctx): void {
  const { d, fields, first, open, notShown, count } = read(ctx);
  const name = str(d.name) ?? "", kind = str(d.kind);
  if (ctx.view !== "ready") return renderState(ctx, { title: name, subtitle: kind, skeleton: () => skeleton(ctx, d) });

  const { part, label } = ctx;
  const status = obj<NonNullable<EntityCardData["status"]>>(d.status);
  const showing = fields.slice(0, count), wide = wideRows(showing);
  const tags = (Array.isArray(d.tags) ? d.tags : []).filter(str);
  const owner = obj<NonNullable<EntityCardData["owner"]>>(d.owner);
  const links = footerLinks(ctx, d);

  patch(ctx.root, Card({
    className: `aui-rec ${part("card")}`,
    attrs: { "aria-label": (kind && name ? label("card", { kind, name }) : name || kind) || null },
    header: h("header", { class: part("header") },
      picture(name, d.avatarUrl, d.avatarShape === "circle" ? "circle" : "square", part("avatar"), numbered(name)),
      h("div", { class: "aui-entity__id" },
        kind && h("span", { class: part("kind") }, kind),
        h("h3", { class: part("name") }, name),
        str(d.subtitle) && h("p", { class: `aui-card__sub ${part("subtitle")}` }, d.subtitle)),
      str(status.label) && Badge({ label: status.label!, tone: toneOf(status.tone), className: part("status") })),
    body: [
      fields.length > 0 && ShowMore({
        className: "aui-rec__edge", label: name || kind || label("card", { kind: "", name: "" }), total: fields.length, first, all: ctx.size === "full", open,
        onToggle: (on) => { if (on) opened.add(ctx.root); else opened.delete(ctx.root); render(ctx); }, notShown, labels: moreWords(ctx),
        rows: () => h("dl", { class: part("fields") }, showing.map((f, i) => field(ctx, f, wide[i]!, i))),
      }),
      tags.length > 0 && h("ul", { class: ["aui-rec__edge", part("tags")], "aria-label": label("tags") }, tags.map((t) => h("li", { class: part("tag") }, t))),
    ],
    footer: (str(owner.name) || links.length > 0) && h("footer", { class: ["aui-rec__foot", part("footer")] },
      str(owner.name) && h("div", { class: part("owner") },
        picture(owner.name!, owner.avatarUrl, "circle", part("ownerAvatar")),
        h("div", { class: "aui-entity__who" },
          h("span", { class: part("ownerName"), title: owner.name }, owner.name),
          str(owner.role) && h("span", { class: part("ownerRole") }, owner.role))),
      links.length > 0 && h("div", { class: part("links") }, links)),
  }));
}
