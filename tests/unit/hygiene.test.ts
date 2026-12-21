// @vitest-environment node
// The CI check that keeps customer names, secrets and internal URLs out of the public repo.
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
// @ts-expect-error: plain ESM script
import { filesToScan, loadDenylist, namesFromFolders, scanText } from "../../scripts/hygiene.mjs";

const hash = (s: string) => createHash("sha256").update(s).digest("hex");
// Built at runtime so this file itself never holds a real-looking secret.
const fake = {
  github: ["gh", "p_", "a".repeat(36)].join(""),
  aws: ["AK", "IA", "ABCDEFGHIJKLMNOP"].join(""),
  pem: ["-----BEGIN ", "PRIVATE KEY-----"].join(""),
  slack: ["xo", "xb-", "1234567890-abcdefghij"].join(""),
  google: ["AI", "za", "Sy", "A".repeat(33)].join(""),
};

describe("hygiene scan", () => {
  const deny = { hashes: new Set([hash("acmewidgets"), hash("globex")]), patterns: [new RegExp(`${"eu"}${"cera"}-(dev|prod)`, "i"), /\.svc\.cluster\.local/i, /\/Users\/[a-z]+\//i] };

  it("finds a denylisted name (stored only as a hash), case and spacing ignored", () => {
    expect(scanText("built for Acme Widgets by us", "x.md", deny)).toEqual([expect.objectContaining({ file: "x.md", kind: "name" })]);
    expect(scanText("globex corp", "x.md", deny)[0]?.kind).toBe("name");
    expect(scanText("acme is fine", "x.md", deny)).toEqual([]);
  });

  it("finds secrets", () => {
    for (const s of Object.values(fake)) expect(scanText(`token = "${s}"`, "a.ts", deny)[0]?.kind, s.slice(0, 4)).toBe("secret");
  });

  // One planted example of each shape, put together here at test time (the repo never holds a real-looking key).
  const j = (...parts: string[]) => parts.join("");
  const body = (n: number) => "Ab3".repeat(Math.ceil(n / 3)).slice(0, n);
  const planted: [string, string][] = [
    ["Anthropic key", j("sk-", "ant-", "api03-", body(93), "AA")],
    ["Anthropic key", j("sk-", "ant-", "admin01-", body(80))],
    ["OpenAI key", j("sk-", "proj-", body(120))],
    ["OpenAI key", j("sk-", "svcacct-", body(60))],
    ["OpenAI key", j("sk-", body(48))],
    ["GitHub token", j("gh", "p_", body(36))],
    ["GitHub token", j("gh", "o_", body(36))],
    ["GitHub token", j("git", "hub_pat_", body(22), "_", body(59))],
    ["Google API key", j("AI", "za", body(35))],
    ["Slack token", j("xo", "xa-", "2-", body(20))],
    ["Slack token", j("xo", "xb-", "1234567890-", body(24))],
    ["Slack token", j("xo", "xp-", "1234567890-", body(30))],
    ["Slack token", j("xo", "xr-", body(30))],
    ["AWS access key", j("AK", "IA", "ABCDEFGHIJKLMNOP")],
    ["AWS access key", j("AS", "IA", "QRSTUVWXYZ234567")],
    ["npm token", j("np", "m_", body(36))],
    ["private key", j("-----BEGIN ", "RSA PRIVATE KEY-----")],
    ["private key", j("-----BEGIN ", "OPENSSH PRIVATE KEY-----")],
    ["private key", j("-----BEGIN ", "EC PRIVATE KEY-----")],
    ["private key", j("-----BEGIN ", "ENCRYPTED PRIVATE KEY-----")],
    ["private key", j("-----BEGIN ", "PGP PRIVATE KEY BLOCK-----")],
  ];

  it.each(planted)("finds a planted %s", (what, secret) => {
    for (const line of [`KEY=${secret}`, `const key = "${secret}";`, `  "token": "${secret}",`, secret]) {
      expect(scanText(line, "a.ts", deny).filter((f: { kind: string }) => f.kind === "secret").map((f: { what: string }) => f.what), line).toContain(what);
    }
  });

  it("no false alarm on words that only look like a key's start", () => {
    for (const s of ["task-runner and disk-usage", "risk-free", "sk-short", "a mask-image", "ask-ant-colony", "npm_config_cache", "the xoxo sign-off", "AKIA is a prefix"]) {
      expect(scanText(s, "a.ts", deny), s).toEqual([]);
    }
  });

  it("finds internal URLs and paths", () => {
    expect(scanText(`see https://${"eu"}${"cera"}-dev.example/x`, "a.ts", deny)[0]?.kind).toBe("internal");
    expect(scanText(`${"/Us"}ers/someone/projects`, "a.ts", deny)[0]?.kind).toBe("internal");
  });

  it("one-letter words next to each other are minified code, not a name: f(x,y,z) passes; the name as a word is still found", () => {
    const short = { ...deny, hashes: new Set([hash("xyz")]) };
    expect(scanText("return f(x,y,z),g(x)", "dist/cdn/a.mjs", short)).toEqual([]);
    expect(scanText("built for XYZ", "x.md", short)[0]?.kind).toBe("name");
    expect(scanText("built for xy z", "x.md", short)[0]?.kind).toBe("name");
  });

  it("in built JavaScript, one- and two-letter words next to each other are minified code too; a whole name there, and a split one anywhere else, is still found", () => {
    const short = { ...deny, hashes: new Set([hash("xyz")]) }, minified = 'var q=(e,t,x)=>e===1?t:x,yz={label:"Code"};';
    for (const file of ["dist/cdn/a.mjs", "dist/cdn/a.js", "site/dist/assets/a.js"]) {
      expect(scanText(minified, file, short), file).toEqual([]);
      expect(scanText('var q={label:"Built for XYZ"};', file, short)[0]?.kind, file).toBe("name");
    }
    for (const file of ["src/core/a.ts", "scripts/a.mjs", "docs/a.md", "dist/docs/a.md", "dist/components.json"]) {
      expect(scanText(minified, file, short)[0]?.kind, file).toBe("name");
    }
    // Longer pieces are words, in a built file too.
    const long = { ...deny, hashes: new Set([hash("acmeco")]) };
    expect(scanText('var q={label:"Acme Co"};', "dist/cdn/a.mjs", long)[0]?.kind).toBe("name");
  });

  it("passes clean text", () => {
    expect(scanText("const x = 1; // https://example.com", "a.ts", deny)).toEqual([]);
  });

  it("the repo's own rules catch internal plan paths, ticket keys and the old internal name", () => {
    const repo = loadDenylist();
    // Built at runtime so this file itself stays clean.
    const samples = [
      `// see ${"pla"}ns/feature-x/contract.md`,
      `// fixed in ${"PL"}G-${"7252"}`,
      `type X = ${"Eu"}ceraComponentContext;`,
      `https://${"eu"}cera.example/app`,
    ];
    for (const s of samples) expect(scanText(s, "a.ts", repo).length, s).toBeGreaterThan(0);
    // Ordinary words stay clean.
    for (const s of ["the team plan / billing", "plan: Team", "PLGX-1 is not a key", "east of here"]) expect(scanText(s, "a.ts", repo), s).toEqual([]);
  });

  it("the repo's own rules catch words only our team understands: where a component came from, who wrote a line, our test matrix", () => {
    const repo = loadDenylist();
    const j = (...parts: string[]) => parts.join(""); // in two parts, so this file stays clean
    const samples = [
      j("/* primitives, por", "ted from the shared kit (", "fs-", "kit) */"), j("/* the shared kit (", "fs-", "kit) */"), j('surface: ".f', 'sk-card"'),
      j("// Por", "ted from the old confirm template."), j("// the UI cata", "log's templates"), j("// measured against the cata", "log's card"),
      j('/** What it receives (see "Open que', 'stion 1"). */'), j("// added by the core devel", "oper"), j("// for a later devel", "oper"),
      j("// Ro", "w 35: a mid-range phone"), j("// Ro", "ws 34 and 35: what is live"), j("<!-- Ro", "w 13: inside a shadow root -->"), j('describe("ro', 'w 19: bad data"'),
      j("// Ro", "w 2 for Confirm"), j("// Ro", "w 23 (browser part): the script"), j("// h() and patch() (ro", "ws 19, 20 and the rest)"), j('it("a bad format is dropped (ro', 'w 19)"'),
    ];
    for (const s of samples) expect(scanText(s, "a.ts", repo).length, s).toBeGreaterThan(0);
    for (const s of ["a product catalog", "imported from", "supported from 0.2", "an app developer", "grid-row 2 / 3", "click row 3 of the table", 'label: "Row 1"', "two rows"]) expect(scanText(s, "a.ts", repo), s).toEqual([]);
  });

  it("the repo's own rules catch source paths of private repos", () => {
    const repo = loadDenylist();
    for (const s of [`// see ${"web-real"}time/src/agent/x.ts`, `// ${"iframe-"}actions/host/frames.ts`]) expect(scanText(s, "a.ts", repo).length, s).toBeGreaterThan(0);
    for (const s of ["a realtime web page", "iframe actions run in a sandbox"]) expect(scanText(s, "a.ts", repo), s).toEqual([]);
  });

  // The names come from the folder names of the customers' and prospects' repos (outside this repo), hashed:
  // node scripts/hygiene.mjs --from-folders <folder>. A folder name with an id or copy suffix is the name without it;
  // a name of several words ("a-b-c") is matched as "a b c", "a-b-c" or "abc", and its first words alone ("a", "a b"),
  // unless a first word is a generic one (control, client, ops, …).
  it("derives the names from folder names: suffixes off, multiword names and their leading words, generic words out", () => {
    const names = namesFromFolders(["Acme-Corp_ABC123XYZ9", "acme-tools", "zenith-control", "control-zenith", "harness", "Widgetry extension 2"]);
    expect([...names].sort()).toEqual(["acme", "acmecorp", "acmetools", "controlzenith", "widgetry", "widgetryextension", "zenith", "zenithcontrol"].sort());
  });

  it("a hyphenated customer name is caught however it is written", () => {
    const name = "control-zenith"; // made up
    const list = { ...deny, hashes: new Set([...namesFromFolders([name])].map(hash)) };
    for (const s of [`// ${name} asked`, `// ${name.replace("-", " ")} asked`, `// ${name.replace("-", "")} asked`, `const x = "${name.toUpperCase()}"`]) {
      expect(scanText(s, "a.ts", list).length, s).toBeGreaterThan(0);
    }
  });

  it("scans dist/ too (what is published), not only the tracked files", () => {
    const files: string[] = filesToScan({});
    expect(files).toContain("dist/components.json");
    expect(files).toContain("dist/cdn/agentic-ui.js");
    expect(files).toContain("README.md");
  });

  it("the list of names is never in the repo: not tracked, and git ignores the local file", () => {
    expect(execFileSync("git", ["ls-files", "*denylist*"], { encoding: "utf8" })).toBe("");
    expect(execFileSync("git", ["check-ignore", "scripts/hygiene-denylist.txt"], { encoding: "utf8" }).trim()).toBe("scripts/hygiene-denylist.txt");
  });

  it("a dot folder (a tool's settings, like .claude or .git) is no customer: no name from it", () => {
    expect([...namesFromFolders([".claude", ".git", ".vscode"])]).toEqual([]);
  });

  it("the repo's own rules let the tools we use be named: CLAUDE.md, the Claude review workflow", () => {
    const repo = loadDenylist();
    for (const s of ["Read CLAUDE.md first.", "uses: anthropics/claude-code-action@v1", "CLAUDE.local.md", "Claude reviews every PR"]) expect(scanText(s, "a.md", repo), s).toEqual([]);
  });

  it("covers the repo's rules and community files, the release config and the workflows", () => {
    const files: string[] = filesToScan();
    for (const f of ["AGENTS.md", "CLAUDE.md", "CONTRIBUTING.md", "CODE_OF_CONDUCT.md", "SECURITY.md", ".changeset/config.json", ".github/pull_request_template.md", ".github/CODEOWNERS",
      ".github/ISSUE_TEMPLATE/bug.yml", ".github/ISSUE_TEMPLATE/feature.yml", ".github/ISSUE_TEMPLATE/new-component.yml", ".github/ISSUE_TEMPLATE/config.yml",
      ".github/workflows/pr.yml", ".github/workflows/release.yml", ".github/workflows/snapshot.yml", ".github/workflows/claude-review.yml"]) expect(files, f).toContain(f);
    // The release notes are public too: the changesets while they wait, then CHANGELOG.md once a version PR applies them.
    expect(files, "CHANGELOG.md").toContain("CHANGELOG.md");
  });
});

describe("where the names come from", () => {
  let repo = "";
  const LIST = "scripts/hygiene-denylist.txt";
  beforeEach(() => {
    repo = mkdtempSync(join(tmpdir(), "aui-hygiene-"));
    mkdirSync(join(repo, "scripts"));
    copyFileSync("scripts/hygiene.mjs", join(repo, "scripts/hygiene.mjs"));
    writeFileSync(join(repo, "a.md"), "Built for Acme Widgets.\n");
    execFileSync("git", ["init", "-q"], { cwd: repo });
    execFileSync("git", ["add", "a.md"], { cwd: repo });
  });
  afterEach(() => rmSync(repo, { recursive: true, force: true }));
  const run = (args: string[] = [], list?: string) => {
    const out = spawnSync(process.execPath, ["scripts/hygiene.mjs", ...args], { cwd: repo, encoding: "utf8", env: { ...process.env, HYGIENE_BASE: "", HYGIENE_DENYLIST: list ?? "" } });
    return { code: out.status, text: out.stdout + out.stderr };
  };
  const names = ["# a note", hash("globex"), hash("acmewidgets")].join("\n");

  it("the HYGIENE_DENYLIST variable (the secret in CI): the name is found, and neither it nor the list is printed", () => {
    for (const list of [names, names.replace(/\n/g, "\r\n") + "\r\n"]) {
      const { code, text } = run([], list);
      expect(code).toBe(1);
      expect(text).toContain("a.md:1: name: a name on the denylist");
      expect(text).not.toMatch(/acme|globex|[0-9a-f]{64}/i);
    }
  });

  it("the local file, when there is no variable", () => {
    writeFileSync(join(repo, LIST), names);
    expect(run().code).toBe(1);
    expect(run([], hash("initech")).code, "the variable wins").toBe(0);
  });

  it("neither: it says that no name was checked, and still finds the rest", () => {
    const { code, text } = run();
    expect(code).toBe(0);
    expect(text).toContain("no list of names");
    expect(text).toContain("HYGIENE_DENYLIST");
    expect(text).toContain(LIST);
    expect(run([], "not a list").text).toContain("no list of names");
    expect(run([], names).text).not.toContain("no list of names");
    writeFileSync(join(repo, "a.md"), fake.aws);
    expect(run().code).toBe(1);
  });

  it("--from-folders starts the local file, then adds only what is new", () => {
    mkdirSync(join(repo, "clients/acme-widgets"), { recursive: true });
    expect(run(["--from-folders", "clients"]).text).toContain("2 new name(s)");
    expect(run(["--from-folders", "clients"]).text).toContain("0 new name(s)");
    expect(readFileSync(join(repo, LIST), "utf8")).toContain(hash("acmewidgets"));
    expect(run().code).toBe(1);
  });

  it("in the workflows: only as a step's env, never in a command, and empty for a pull request from a fork", () => {
    const lines = readdirSync(".github/workflows").flatMap((f) => readFileSync(join(".github/workflows", f), "utf8").split("\n").filter((l) => l.includes("secrets.HYGIENE_DENYLIST")).map((l) => `${f}: ${l.trim()}`));
    expect(lines).toEqual(["ci.yml: HYGIENE_DENYLIST: ${{ !github.event.pull_request.head.repo.fork && secrets.HYGIENE_DENYLIST || '' }}"]);
    const ci = readFileSync(".github/workflows/ci.yml", "utf8");
    expect(ci).not.toContain("pull_request_target");
    expect(/- name: Hygiene[\s\S]*?run: (.*)/.exec(ci)![1]).toBe("node scripts/hygiene.mjs");
  });
});
