// The generated docs (dist/docs/<tag>.md) as HTML: the part of Markdown their sections use, which is paragraphs and tables with
// code, bold and links in them. Anything else stops the build, so a page never shows raw Markdown.

export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** Code, bold and links in a line. A link to another file of the package keeps its text: that file isn't on the site.
 * [label](https://…) is a text about links, and stays as written. */
const inline = (text) => text.split(/(`[^`]+`)/).map((part) => (/^`[^`]+`$/.test(part)
  ? `<code>${esc(part.slice(1, -1))}</code>`
  : esc(part)
    .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (all, label, url) => (/^https:\/\/[\w-]/.test(url) ? `<a href="${url}">${label}</a>` : url === "https://…" ? all : label)))).join("");

const PIPE = "\u0000";
const cells = (line) => line.replace(/\\\|/g, PIPE).split("|").slice(1, -1).map((c) => inline(c.trim().replaceAll(PIPE, "|")));

/** `name` says what a table holds: a table can scroll sideways on a phone, so it is a region the keyboard reaches. */
export function markdown(text, name = "Table") {
  return text.trim().split(/\n{2,}/).map((block) => {
    if (block.startsWith("|")) {
      const [head, , ...rows] = block.split("\n");
      return `<div class="scroll" role="region" aria-label="${esc(name)}" tabindex="0"><table><thead><tr>${cells(head).map((c) => `<th scope="col">${c}</th>`).join("")}</tr></thead><tbody>${
        rows.map((r) => `<tr>${cells(r).map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    }
    if (/^(```|#|- |\* |\d+\. |>|<)/.test(block)) throw new Error(`site/markdown.mjs can't show this block: ${block.slice(0, 60)}`);
    return `<p>${inline(block.replace(/\n/g, " "))}</p>`;
  }).join("\n");
}

/** The same for a guide, which has lists and code too: a block of "- " or "1. " lines, and a fenced block. */
export const blocks = (text, name = "Code") => text.trim().split(/^```\w+\n([\s\S]*?)\n```$/m).map((part, i) => {
  if (i % 2) return `<div class="code"><pre tabindex="0" role="region" aria-label="${esc(name)}">${esc(part)}</pre></div>`;
  return part.trim().split(/\n{2,}/).filter(Boolean).map((block) => {
    const lines = block.split("\n"), mark = [/^- /, /^\d+\. /].find((m) => lines.every((l) => m.test(l)));
    if (!mark) return markdown(block, name);
    const tag = mark.test("- ") ? "ul" : "ol";
    return `<${tag}>${lines.map((l) => `<li>${inline(l.replace(mark, ""))}</li>`).join("")}</${tag}>`;
  }).join("\n");
}).join("\n");

/** The text under "## <name>" in a page. */
export function section(md, name) {
  const text = md.split(`\n## ${name}\n`)[1];
  if (text === undefined) throw new Error(`The docs page has no "## ${name}" section.`);
  return text.split("\n## ")[0].trim();
}

/** Up to the first full stop that a new sentence follows. */
export const firstSentence = (text) => text.split(/(?<=\.) (?=[A-Z])/)[0];
