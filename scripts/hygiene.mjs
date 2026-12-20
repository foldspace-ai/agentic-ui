// Keeps customer names, secrets and internal URLs out of this public repo.
//   node scripts/hygiene.mjs                 scans every tracked file
//   node scripts/hygiene.mjs --base origin/main   scans the files changed since base (what CI runs on a PR)
//   node scripts/hygiene.mjs --hash "Some Name"   prints the line to add to the list of names
//   node scripts/hygiene.mjs --from-folders <dir> adds the names of <dir>'s folders (one per customer or prospect repo) to the local list
// Every scan also covers dist/ and site/dist/ when they are there (what is published), so run it after the build.
// The names to look for are SHA-256 hashes, one per line, and never in this repo: a short hash list can be guessed. They come
// from the HYGIENE_DENYLIST variable (a secret in CI), else from scripts/hygiene-denylist.txt (git ignores it). Without
// either the scan still looks for secrets and internal URLs, and says that it checked no names.
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { appendFileSync, existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const DENYLIST = fileURLToPath(new URL("./hygiene-denylist.txt", import.meta.url));
const sha = (s) => createHash("sha256").update(s).digest("hex");
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Secret shapes. */
const SECRETS = [
  ["Anthropic key", /\bsk-ant-[A-Za-z0-9_-]{20,}/],
  ["OpenAI key", /\bsk-(?!ant-)(?:(?:proj|svcacct|admin)-)?[A-Za-z0-9_-]{32,}/],
  ["GitHub token", /\b(gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})\b/],
  ["AWS access key", /\b(AKIA|ASIA)[0-9A-Z]{16}\b/],
  ["private key", /-----BEGIN [A-Z ]*PRIVATE KEY( BLOCK)?-----/],
  ["Slack token", /\bxox[abprs]-[0-9A-Za-z-]{10,}/],
  ["Google API key", /\bAIza[0-9A-Za-z_-]{35}\b/],
  ["Stripe live key", /\b[sr]k_live_[0-9A-Za-z]{16,}/],
  ["npm token", /\bnpm_[A-Za-z0-9]{36}\b/],
  ["service account", /"private_key_id"\s*:/],
];

/** Internal hosts, projects and paths (regex sources only, so this file doesn't trip itself). */
const INTERNAL = [
  /\.svc\.cluster\.local\b/i,
  /\b[a-z0-9-]+\.atlassian\.net\b/i,
  /slack\.com\/archives\//i,
  /console\.cloud\.google\.com/i,
  /\bfoldspace-workspace\b/i,
  /\bbastion-host\b/i,
  /\/Users\/[a-z][\w.-]*\//i,
  /\b(10\.\d{1,3}|192\.168|172\.(1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}\b/,
  // Internal planning: plan folders and ticket keys (commit messages may name a ticket; files may not).
  /\bplans\//,
  /\bPLG-\d+/,
  // The company's old internal name (GitHub org, packages, cloud projects, type names).
  /eu[c]era/i,
  // Source paths of private repos: describe a shape, don't point into the source.
  /\bweb-real[t]ime\//,
  /\biframe-act[i]ons\//,
  // Words only our team understands: where a component came from, who wrote a line, the numbers of our test matrix.
  // Say what the code does instead.
  /\bfs-k[i]t\b|\bfs[k]-/i,
  /\bport[e]d from\b/i,
  /\bUI cata[l]og\b|\bcata[l]og's\b/i,
  /\bopen quest[i]on \d/i,
  /\b(?:core|later) devel[o]per\b/i,
  /\bro[w]s? \d+(?:(?:\/|, | and )\d+)*(?: \([^)]*\))?(?::| for\b|\)| and the\b)/i,
];

/** First words that are ours or generic, never a name on their own (a folder "control-x" adds "controlx" only). */
const GENERIC = new Set(["canvas", "client", "control", "dev", "foldspace", "gap", "harness", "ops", "planning", "roof", "service", "subscription", "test", "demo", "agent"]);

/**
 * The names in a list of folder names: without an id suffix ("_AB12CD34EF") or a copy suffix (" 2"); a multiword name
 * ("a-b-c") as its words joined ("abc", which the scan matches as "a b c", "a-b-c" or "abc"), and its leading words
 * ("a", "ab") unless the first word is generic. A generic word alone is no name; a dot folder is none either.
 */
export function namesFromFolders(folders) {
  const out = new Set();
  for (const folder of folders) {
    if (folder.startsWith(".")) continue; // a tool's settings (.claude, .git), not a customer
    const words = folder.replace(/_[A-Za-z0-9]{8,}$/, "").replace(/ \d+$/, "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    if (!words.length || (words.length === 1 && GENERIC.has(words[0]))) continue;
    out.add(words.join(""));
    if (GENERIC.has(words[0])) continue;
    for (let k = 1; k < words.length; k++) out.add(words.slice(0, k).join(""));
  }
  return out;
}

export function loadDenylist(list = process.env.HYGIENE_DENYLIST || (existsSync(DENYLIST) ? readFileSync(DENYLIST, "utf8") : "")) {
  const hashes = new Set(list.split("\n").map((l) => l.trim()).filter((l) => /^[0-9a-f]{64}$/.test(l)));
  return { hashes, patterns: INTERNAL };
}

/** The JavaScript a build wrote (the package's, the site's): its variables have names of one or two letters. */
const BUILT_JS = /^(?:site\/)?dist\/.*\.m?js$/;

/** Findings in one text: { file, line, kind: "name" | "secret" | "internal", what }. */
export function scanText(text, file, deny = loadDenylist()) {
  const out = [];
  const minified = BUILT_JS.test(file) ? 2 : 1;
  text.split("\n").forEach((line, i) => {
    const words = line.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    for (let n = 1; n <= 3; n++) {
      for (let j = 0; j + n <= words.length; j++) {
        const gram = words.slice(j, j + n);
        // Several one-letter words in a row are minified identifiers (f(x,y,z)), not a name written out. In built JavaScript two-letter ones are too (a,bc={}).
        if (n > 1 && gram.every((w) => w.length <= minified)) continue;
        if (deny.hashes.has(sha(gram.join("")))) {
          out.push({ file, line: i + 1, kind: "name", what: "a name on the denylist" });
          n = 4;
          break;
        }
      }
    }
    for (const [what, re] of SECRETS) if (re.test(line)) out.push({ file, line: i + 1, kind: "secret", what });
    for (const re of deny.patterns) if (re.test(line)) out.push({ file, line: i + 1, kind: "internal", what: `matches ${re}` });
  });
  return out;
}

/** Every file under dir (relative paths). */
function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

/** The tracked files (or those changed since base), plus everything in dist/ (the package) and site/dist/ (the site) when they are there. */
export function filesToScan({ base } = {}) {
  const list = base
    ? execSync(`git diff --name-only --diff-filter=ACMR ${base}...HEAD`, { encoding: "utf8" })
    : execSync("git ls-files", { encoding: "utf8" });
  const files = list.split("\n").filter(Boolean);
  for (const published of ["dist", "site/dist"]) if (existsSync(published)) files.push(...walk(published));
  return [...new Set(files)].filter((f) => !/\.(png|jpe?g|gif|webp|ico|woff2?|map)$/i.test(f));
}

function main() {
  const args = process.argv.slice(2);
  if (args[0] === "--hash") {
    console.log(sha(norm(args.slice(1).join(" "))));
    return;
  }
  if (args[0] === "--from-folders") {
    const dir = args[1];
    const folders = readdirSync(dir).filter((f) => statSync(join(dir, f)).isDirectory());
    const have = loadDenylist().hashes;
    const add = [...namesFromFolders(folders)].map(sha).filter((h) => !have.has(h));
    if (add.length) appendFileSync(DENYLIST, `\n${add.join("\n")}\n`);
    console.log(`hygiene: ${folders.length} folders, ${add.length} new name(s) added to scripts/hygiene-denylist.txt`);
    return;
  }
  const baseAt = args.indexOf("--base");
  const base = baseAt >= 0 ? args[baseAt + 1] : process.env.HYGIENE_BASE;
  const files = filesToScan({ base });
  const deny = loadDenylist();
  const findings = files.flatMap((f) => {
    try { return scanText(readFileSync(f, "utf8"), f, deny); } catch { return []; }
  });
  if (!deny.hashes.size) console.error("hygiene: no list of names, so customer names were NOT checked (only secrets and internal URLs). Set HYGIENE_DENYLIST, or put the list in scripts/hygiene-denylist.txt.");
  for (const x of findings) console.error(`${x.file}:${x.line}: ${x.kind}: ${x.what}`);
  if (findings.length) {
    console.error(`hygiene: ${findings.length} finding(s). Customer names, secrets and internal URLs can't go into this public repo.`);
    process.exit(1);
  }
  console.log(`hygiene: ${files.length} files clean`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
