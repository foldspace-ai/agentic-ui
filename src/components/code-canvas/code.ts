// Reading code without running it: its parts (for the colors), the built-in check, and what changed line by line.
import type { codeLabels } from "./labels.ts";
import type { CodeCanvasProblem, CodeLanguage } from "./types.ts";

/** A piece of code and what it is: kw, fn, str, num, lit, key, com, op, punc, id or plain. */
export type Token = [kind: string, text: string];

const SQL_WORDS = new Set(("select from where and or not in is null as join left right inner outer full cross on using group by order having limit offset distinct " +
  "case when then else end union all insert into values update set delete with asc desc between like ilike exists interval true false returning over partition " +
  "window filter lateral natural nulls first last any some cast").split(" "));
const FORMULA_WORDS = new Set(["and", "or", "not", "true", "false", "if", "blank"]);
const OPEN = "([{", CLOSE = ")]}";

// Groups: comment, string, quoted name or {field}, number, word, space; else one character.
const PARTS: Record<Exclude<CodeLanguage, "text">, RegExp> = {
  sql: /(--[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|('(?:[^'\\]|\\.|'')*'?)|("(?:[^"\\\n]|\\.)*"?)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_][\w$]*)|(\s+)|[\s\S]/g,
  json: /(\/\/[^\n]*)|("(?:[^"\\\n]|\\.)*"?)|(?!)()|(-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)|\b(true|false|null)\b|(\s+)|[\s\S]/g,
  formula: /(\/\/[^\n]*)|("(?:[^"\\\n]|\\.)*"?)|(\{[^}\n]*\}?)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_][\w.]*)|(\s+)|[\s\S]/g,
};

export function tokenize(src: string, lang: CodeLanguage): Token[] {
  if (lang === "text") return src ? [["plain", src]] : [];
  const then = (from: number) => /\S/.exec(src.slice(from, from + 64))?.[0];
  return [...src.matchAll(PARTS[lang])].map((m): Token => {
    const [t, comment, string, name, number, word, space] = m;
    const end = m.index + t.length;
    if (comment) return ["com", t];
    if (string) return [lang === "json" && then(end) === ":" ? "key" : "str", t];
    if (name) return ["key", t];
    if (number) return ["num", t];
    if (word) {
      if (lang === "json") return ["lit", t];
      if (then(end) === "(") return ["fn", t];
      return [(lang === "sql" ? SQL_WORDS : FORMULA_WORDS).has(t.toLowerCase()) ? "kw" : "id", t];
    }
    if (space) return ["plain", t];
    return [/[(),.;:[\]{}]/.test(t) ? "punc" : "op", t];
  });
}

/** The tokens of each line, so a line can carry its own mark. */
export function toLines(tokens: Token[]): Token[][] {
  const lines: Token[][] = [[]];
  for (const [kind, words] of tokens) {
    words.split("\n").forEach((part, i) => {
      if (i) lines.push([]);
      if (part) lines[lines.length - 1]!.push([kind, part]);
    });
  }
  return lines;
}

// ---------- the built-in check ----------

/** What is wrong: the label that says it and what goes into it, or the app's own words. */
export type Problem = { key: keyof typeof codeLabels; line?: number; args?: (string | number)[] } | CodeCanvasProblem;

/** The 1-based line of a place in the text. */
export const lineAt = (src: string, at: number): number => src.slice(0, at).split("\n").length;

/** The tokens with the line each starts on. */
function placed(src: string, lang: CodeLanguage): { kind: string; t: string; line: number }[] {
  let line = 1;
  return tokenize(src, lang).map(([kind, t]) => {
    const at = { kind, t, line };
    line += t.split("\n").length - 1;
    return at;
  });
}

function checkBrackets(tokens: ReturnType<typeof placed>): Problem | null {
  const open: { t: string; line: number }[] = [];
  for (const { kind, t, line } of tokens) {
    if (kind === "str" && (t.length < 2 || t[0] !== t[t.length - 1])) return { key: "openQuote", line };
    if (kind === "com" && t.startsWith("/*") && (t.length < 4 || !t.endsWith("*/"))) return { key: "openComment", line };
    if (kind !== "punc") continue;
    if (OPEN.includes(t)) open.push({ t, line });
    else if (CLOSE.includes(t)) {
      const last = open.pop();
      if (!last) return { key: "extraClose", line, args: [t] };
      const wanted = CLOSE[OPEN.indexOf(last.t)]!;
      if (wanted !== t) return { key: "wrongClose", line, args: [wanted, last.line, t] };
    }
  }
  const last = open.pop();
  return last ? { key: last.t === "(" ? "openParenthesis" : "openBracket", line: last.line } : null;
}

/** What can't follow a comma. */
const CLAUSES = new Set(["from", "where", "group", "order", "limit", "having", "union", "join", "on", ")"]);

function checkSql(src: string): Problem | null {
  const all = placed(src, "sql");
  const words = all.filter(({ kind }) => kind !== "plain" && kind !== "com");
  const first = words[0];
  if (!first) return checkBrackets(all) ?? { key: "needQuery", line: 1 };
  if (!/^(select|with)$/i.test(first.t)) return { key: "readOnly", line: first.line };
  const brackets = checkBrackets(all);
  if (brackets) return brackets;
  for (let i = 1; i < words.length; i++) {
    const a = words[i - 1]!, b = words[i]!, next = b.t.toLowerCase();
    if (a.t === "," && CLAUSES.has(next)) return { key: "extraComma", line: a.line, args: [b.t.toUpperCase()] };
    if (a.t === ";") return { key: "oneStatement", line: b.line };
    if (a.kind === "kw" && b.kind === "kw" && a.t.toLowerCase() === next && next !== "end") return { key: "twice", line: b.line, args: [b.t.toUpperCase()] };
  }
  return null;
}

function checkJson(src: string): Problem | null {
  if (!src.trim()) return { key: "needJson", line: 1 };
  try {
    JSON.parse(src);
    return null;
  } catch (err) {
    // Each browser says it in its own words, and most say where.
    const says = (err as Error).message;
    if (/end of (JSON )?(data|input)|unexpected EOF/i.test(says)) return { key: "jsonEnds", line: lineAt(src, src.trimEnd().length) };
    const line = /line (\d+)/i.exec(says)?.[1], at = /position (\d+)/i.exec(says)?.[1];
    return {
      key: "jsonError", line: line ? Number(line) : at ? lineAt(src, Number(at)) : undefined,
      args: [says.replace(/^JSON[. ]parse( error)?: /i, "").replace(/ in JSON at position \d+.*$| at line \d+ column \d+.*$/s, "")],
    };
  }
}

/** What is wrong with the code, or null. It never runs it. */
export function check(code: string, lang: CodeLanguage): Problem | null {
  if (lang === "sql") return checkSql(code);
  if (lang === "json") return checkJson(code);
  if (lang === "formula") return code.trim() ? checkBrackets(placed(code, lang)) : { key: "needFormula", line: 1 };
  return null;
}

// ---------- what changed ----------

/** A line that stayed, came (+) or went (-), with its 0-based place before (a) and after (b). */
export interface DiffLine { op: " " | "+" | "-"; text: string; a?: number; b?: number }

/** The most pairs of lines compared: past it, what differs counts as rewritten. */
const MOST = 1_000_000;

export function diffLines(a: string[], b: string[]): DiffLine[] {
  let head = 0, tail = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const n = a.length - head - tail, m = b.length - head - tail;
  const keep = (i: number, j: number): DiffLine => ({ op: " ", text: a[i]!, a: i, b: j });
  // The longest run of lines both have, from each pair of places on.
  const rows = n * m <= MOST ? Array.from({ length: n + 1 }, () => new Uint32Array(m + 1)) : undefined;
  if (rows) {
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) rows[i]![j] = a[head + i] === b[head + j] ? rows[i + 1]![j + 1]! + 1 : Math.max(rows[i + 1]![j]!, rows[i]![j + 1]!);
    }
  }
  const out = Array.from({ length: head }, (_, i) => keep(i, i));
  let i = 0, j = 0;
  while (i < n || j < m) {
    if (rows && i < n && j < m && a[head + i] === b[head + j]) out.push(keep(head + i++, head + j++));
    else if (j < m && (i >= n || !rows || rows[i]![j + 1]! >= rows[i + 1]![j]!)) out.push({ op: "+", text: b[head + j]!, b: head + j++ });
    else out.push({ op: "-", text: a[head + i]!, a: head + i++ });
  }
  for (let k = tail; k > 0; k--) out.push(keep(a.length - k, b.length - k));
  return out;
}
