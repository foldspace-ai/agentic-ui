// What the cards that show records share (internal): a title row without an icon tile in a chat, the line of buttons at the
// bottom, and the first rows of a long list.
import { h, type Child } from "../core/dom.ts";
import type { IconName, RenderContext } from "../core/types.ts";
import { Icon } from "./Icon.ts";

type AnyCtx = RenderContext<any, any, any>;

export const moreWords = ({ label, format }: AnyCtx) => ({
  showAll: (p: { total: number }) => label("showAll", { total: format.number(p.total) }),
  showLess: () => label("showLess"),
  notShown: (p: { count: number }) => label("notShown", { count: format.number(p.count) }),
});

/** The pager's words and "and 12 more", from the component's labels. */
export const pageWords = ({ label, format }: AnyCtx) => ({
  range: (p: Record<string, unknown>) => label("range", p),
  previous: () => label("previous"),
  next: () => label("next"),
  notShown: (p: Record<string, unknown>) => label("notShown", { count: format.number(Number(p.count)) }),
});

/** How many rows show first: a button that would bring one row more is not worth its place. */
export const firstOf = (total: number, first: number): number => (total <= first + 1 ? total : first);

interface HeadProps { title: string; subtitle?: string; icon?: IconName; /** Beside the title, or under it where there is no room. */ end?: Child }
/** The title row. The icon is for a page: in a chat the title says it. */
export const recordHead = ({ size, part }: AnyCtx, { title, subtitle, icon, end }: HeadProps): Child =>
  (title || subtitle || end) && h("header", { class: ["aui-card__head", "aui-rec__head", part("header")] },
    size === "full" && icon && h("span", { class: ["aui-card__chip", part("icon")], "aria-hidden": "true" }, Icon(icon, 18)),
    h("div", { class: "aui-card__heading aui-rec__heading" },
      title && h("h3", { class: ["aui-card__title", part("title")] }, title),
      subtitle && h("p", { class: ["aui-card__sub", part("subtitle")] }, subtitle)),
    end);
