// What the cards that show records have in common: reading their data (anything wrong is dropped, never thrown on),
// a picture and where a link opens.
import { initials } from "../primitives/Avatar.ts";
import { Icon } from "../primitives/Icon.ts";
import type { Tone } from "../primitives/Badge.ts";
import { h, safeUrl, type Child } from "./dom.ts";
import type { FormatApi, NumberFormat } from "./types.ts";

/** A text with something in it. */
export const str = (v: unknown): string | undefined => (typeof v === "string" && v !== "" ? v : undefined);
/** A finite number. */
export const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
/** An object's fields, each still to be checked. */
export const obj = <T>(v: unknown): Partial<T> => (v && typeof v === "object" ? v : {}) as Partial<T>;
/** The objects in a list, at most `max` items of it. */
export const list = <T>(v: unknown, max = Infinity): Partial<T>[] => (Array.isArray(v) ? v.slice(0, max).filter((x) => x && typeof x === "object") : []) as Partial<T>[];

const TONES = new Set<unknown>(["neutral", "primary", "success", "warning", "error"]);
export const toneOf = (v: unknown, other: Tone = "neutral"): Tone => (TONES.has(v) ? (v as Tone) : other);

/** A value as shown: a number in the reader's locale, a text as it is, nothing for anything else. */
export const shown = (format: FormatApi, v: unknown, f?: NumberFormat): string | undefined => {
  const n = num(v);
  return n === undefined ? str(v) : format.number(n, f);
};

/** A link's URL when it is safe to follow. */
export const hrefOf = (v: unknown): string | undefined => (str(v) && safeUrl(v as string)) || undefined;
/** Another site's URL. */
export const isExternal = (href: string): boolean => /^(https?:)?\/\//i.test(href);
/** Another site opens in a new tab. Your app's page takes this page's place (the card may be in a frame). Mail and phone open their app. */
export const linkTarget = (href: string): Record<string, string> =>
  /^(mailto|tel):/i.test(href) ? {} : isExternal(href) ? { target: "_blank", rel: "noopener noreferrer" } : { target: "_top" };

/** A number that stands by itself ("Order 5531", "INV-2041"), not one that is part of a name ("3M", "7-Eleven", "360Learning"). */
const NUMBER = /\p{Nd}{3}(?![\p{L}\p{Nd}])|(?:^|[^\p{L}\p{Nd}])\p{Nd}+(?:\s|$)/u;
/** For a title with such a number: initials are for people and companies, and "Order 5531" would be "O5". */
export const numbered = (name: string): Child | undefined => (NUMBER.test(name) ? Icon("doc", 18) : undefined);

/**
 * A record's picture: the photo over the initials, which stay when it doesn't load. Decorative: the name is next to it.
 * Its size comes from the class, so the server's frame has it too.
 */
export function picture(name: string, url: unknown, shape: "circle" | "square", className: string, fallback: Child = initials(name) || "?"): HTMLElement {
  const src = hrefOf(url);
  return h("span", { class: ["aui-avatar", `aui-avatar--${shape}`, className], "aria-hidden": "true" }, fallback,
    // A URL has no spaces and no markup: one that does is a text in the wrong field.
    src && !/[\s<>]/.test(src) && h("img", { src, alt: "", decoding: "async", onerror: (e: Event) => (e.currentTarget as Element).remove() }));
}
