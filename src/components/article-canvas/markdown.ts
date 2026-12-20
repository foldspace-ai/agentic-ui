// The article's inline markdown, **bold**, *italic*, `code` and [label](url), to nodes and back. Text is only ever text, so
// what the agent writes can't bring markup in, and a link that isn't safe keeps its words and loses its address.
import { h, type Child } from "../../core/dom.ts";

/** The links an article keeps: web, mail and the app's own paths. */
export function safeHref(raw: string | null | undefined): string | null {
  const v = (raw ?? "").trim();
  return /^(https?:\/\/|mailto:|\/(?![/\\]))/i.test(v) ? v : null;
}

/** How many stars in a row from here. */
const stars = (md: string, i: number): number => /^\**/.exec(md.slice(i, i + 4))![0].length;

/**
 * Where the mark that closes this one starts, or -1. Three stars close both when the other one is open in here:
 * "**a *b***"; else they close this one and open the other: "**a***b*".
 */
function closing(md: string, mark: string, from: number): number {
  const bold = mark === "**";
  let other = false, n: number;
  for (let i = from; i < md.length; i += n || 1) {
    n = stars(md, i);
    if (md[i] === "\\") i++;
    else if (n >= 3 && other) return i + 3 - mark.length;
    else if (bold ? n >= 2 : n === 1 || n >= 3) {
      if (bold || !other) return i;
    } else if (n) other = !other;
  }
  return -1;
}

const LINK = /\[([^\]\n]{1,1000})\]\(([^)\s]{1,4000})\)/y;

/** Inline markdown as children of h(). */
export function inline(md: string): Child[] {
  const out: Child[] = [];
  /** Marks with no closing one from here on: they are text, and not looked for again. */
  const open = new Set<string>();
  let text = "", i = 0;
  const add = (child: Child, next: number) => {
    if (text) out.push(text);
    text = "";
    out.push(child);
    i = next;
  };
  const span = (mark: string, tag: string): boolean => {
    if (open.has(mark) || !md.startsWith(mark, i)) return false;
    const from = i + mark.length, end = mark === "`" ? md.indexOf(mark, from) : closing(md, mark, from);
    if (end < 0) open.add(mark);
    if (end <= from) return false;
    const inner = md.slice(from, end);
    add(h(tag, {}, mark === "`" ? inner : inline(inner)), end + mark.length);
    return true;
  };
  while (i < md.length) {
    const n = stars(md, i);
    if (md[i] === "\\" && i + 1 < md.length) {
      text += md[i + 1];
      i += 2;
    } else if (md[i] === "\n") add(h("br"), i + 1);
    else if (n) {
      // "***a** b*" starts with the italic, "***a* b**" with the bold.
      if (n > 3 || !((n !== 2 && span("*", "em")) || (n > 1 && span("**", "strong")))) {
        text += md.slice(i, i + n);
        i += n;
      }
    } else if (!span("`", "code")) {
      LINK.lastIndex = i;
      const link = LINK.exec(md);
      if (link) {
        const href = safeHref(link[2]), label = inline(link[1]!);
        add(href ? h("a", { href, rel: "noopener noreferrer", target: "_blank" }, label) : label, i + link[0].length);
      } else text += md[i++];
    }
  }
  if (text) out.push(text);
  return out;
}

/** Plain text as markdown that shows it as it is. */
export const escapeMd = (s: string): string => s.replace(/[\\`*[\]]/g, "\\$&");

/** Marks around a span, with its spaces outside: "** bold**" isn't markdown, " **bold**" is. */
function wrap(mark: string, s: string): string {
  const [, before, inner, after] = /^(\s*)([\s\S]*?)(\s*)$/.exec(s)!;
  return inner ? `${before}${mark}${inner}${mark}${after}` : s;
}

/** What the user edited, back to inline markdown: what browsers write for bold and italic (b, strong, a style), and nothing else. */
export function toMd(node: Node): string {
  let out = "";
  for (const n of node.childNodes) {
    if (n.nodeType === 3) out += escapeMd(n.nodeValue!.replace(/\u00a0/g, " "));
    if (n.nodeType === 1) {
      const el = n as HTMLElement, tag = el.tagName, style = el.style;
      if (tag === "BR") out += "\n";
      else if (tag === "CODE") out += wrap("`", el.textContent!.replace(/`/g, ""));
      else {
        if (/^(DIV|P)$/.test(tag) && out && !out.endsWith("\n")) out += "\n";
        let s = toMd(el);
        if (tag === "A") {
          const href = safeHref(el.getAttribute("href"));
          if (href && s.trim()) s = `[${s}](${href.replace(/\s/g, "%20").replace(/\)/g, "%29")})`;
        }
        let marks = /^(I|EM)$/.test(tag) || style.fontStyle === "italic" ? "*" : "";
        if (/^(B|STRONG)$/.test(tag) || style.fontWeight === "bold" || Number(style.fontWeight) >= 600) marks += "**";
        if (marks) s = wrap(marks, s);
        // Two bold spans that touch are one: "**a****b**" isn't markdown.
        const touching = /(?:^|[^\\*])(\*{1,3})$/.exec(out)?.[1], first = /^\*{1,3}/.exec(s)?.[0];
        out = touching && touching === first ? out.slice(0, -first.length) + s.slice(first.length) : out + s;
      }
    }
  }
  return out;
}

/** Without the line break a browser leaves at the end. */
export const tidy = (md: string): string => md.replace(/\n+$/, "");

/** The words alone, to count them and for the outline. */
export const plain = (md: string): string => md.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\\(.)|[*`]/g, "$1");
