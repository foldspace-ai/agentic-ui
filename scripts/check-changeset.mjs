// The changeset check (CI: .github/workflows/pr.yml). A PR that changes src/ adds (or edits) a changeset in .changeset/,
// or carries the version and the changelog written from it, unless a maintainer labels it `no-changeset` (docs, tests or comments only: nothing a user of the package sees).
//   node scripts/check-changeset.mjs --base origin/main   (PR_LABELS: the labels as a JSON array)
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const LABEL = "no-changeset";
const CHANGESET = /^\.changeset\/(?!README\.md$)[^/]+\.md$/;

/** `git diff --name-status` output as { status, path } (a rename is its new path). */
export function parseNameStatus(text) {
  return String(text).split("\n").filter(Boolean).map((line) => {
    const [status, ...paths] = line.split("\t");
    return { status: status[0], path: paths[paths.length - 1] };
  });
}

/** What's wrong ([] when it's fine). */
export function checkChangeset({ files, labels = [] }) {
  const touchesSrc = files.some((f) => f.path.startsWith("src/"));
  const hasChangeset = files.some((f) => f.status !== "D" && CHANGESET.test(f.path));
  // The PR carries its own version: `npm run version-packages` already turned its changeset into the version and the changelog.
  const changed = (path) => files.some((f) => f.status !== "D" && f.path === path);
  const hasVersion = changed("package.json") && changed("CHANGELOG.md");
  if (!touchesSrc || hasChangeset || hasVersion || labels.includes(LABEL)) return [];
  return [`This PR changes src/ but adds no changeset. Run "npx changeset", pick patch or minor (! breaking: major), write one line a user understands, and commit the file. Only docs, tests or comments? A maintainer can add the "${LABEL}" label instead.`];
}

function main() {
  const i = process.argv.indexOf("--base");
  const base = i >= 0 ? process.argv[i + 1] : "origin/main";
  const files = parseNameStatus(execFileSync("git", ["diff", "--name-status", "-M", `${base}...HEAD`], { encoding: "utf8" }));
  const labels = JSON.parse(process.env.PR_LABELS || "[]");
  const errors = checkChangeset({ files, labels });
  for (const e of errors) console.error(`::error::${e}`);
  if (errors.length) process.exit(1);
  console.log(`changeset check OK (${files.length} changed files${labels.includes(LABEL) ? `, "${LABEL}" label` : ""})`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
