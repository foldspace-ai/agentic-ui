// The pull request title and body check (CI: .github/workflows/pr.yml). No dependencies: node scripts/check-pr.mjs
// reads PR_TITLE, PR_BODY and PR_BRANCH from the environment (never from a shell line, the text is untrusted).
//   Title: type(scope): outcome, at most 72 characters; `!` before the colon marks a breaking change.
//   Body:  our own branches (feat/ or fix/ plus a ticket key) carry a "Ticket: <key>" line; outside branches need none.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const TYPES = ["feat", "fix", "docs", "test", "refactor", "perf", "build", "ci", "chore"];
const SHARED_SCOPES = ["core", "primitives", "theme", "elements", "react", "inline", "testing", "cdn", "docs", "deps", "repo"];
const MAX = 72;
const TICKET = /\bPLG-\d+\b/;
const OUR_BRANCH = /^(feat|fix)\/PLG-\d+/;
const TICKET_LINE = /^Ticket:\s*PLG-\d+\b/m;

/** The allowed scopes: every component folder (src/components/<name>) plus the shared ones. */
export function scopes(root = process.cwd()) {
  const dir = join(root, "src/components");
  const components = existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name) : [];
  return [...components.sort(), ...SHARED_SCOPES];
}

/** What's wrong with a PR title ([] when it's fine). */
export function checkTitle(title, allowed = scopes()) {
  const t = String(title ?? "");
  const errors = [];
  const m = /^([a-z]+)\(([^()\s]+)\)(!?): (\S.*)$/.exec(t);
  if (!m) {
    errors.push(`The title must read "type(scope): outcome", e.g. "fix(kpi-tiles): long labels no longer overflow on mobile". Got: "${t}".`);
  } else {
    const [, type, scope] = m;
    if (!TYPES.includes(type)) errors.push(`Unknown type "${type}". Use one of: ${TYPES.join(", ")}.`);
    if (!allowed.includes(scope)) errors.push(`Unknown scope "${scope}". Use a component folder name or one of: ${allowed.join(", ")}.`);
  }
  if (t.length > MAX) errors.push(`The title is ${t.length} characters; keep it to ${MAX}.`);
  if (TICKET.test(t)) errors.push('Move the ticket key out of the title into the body, as a line "Ticket: <key>".');
  return errors;
}

/** What's wrong with a PR body for its branch ([] when it's fine). */
export function checkBody({ branch, body }) {
  if (!OUR_BRANCH.test(String(branch ?? ""))) return [];
  if (TICKET_LINE.test(String(body ?? ""))) return [];
  return [`Branch "${branch}" names a ticket: add a line "Ticket: <its key>" to the PR body.`];
}

function main() {
  const { PR_TITLE, PR_BODY, PR_BRANCH } = process.env;
  const errors = [...checkTitle(PR_TITLE), ...checkBody({ branch: PR_BRANCH, body: PR_BODY })];
  for (const e of errors) console.error(`::error::${e}`);
  if (errors.length) process.exit(1);
  console.log(`PR title and body OK: ${PR_TITLE}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
