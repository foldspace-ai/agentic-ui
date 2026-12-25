// @vitest-environment node
// How the public repo works, as files: AGENTS.md for whoever changes the repo, the community files, the changesets
// config and the workflows (PR checks, release, snapshot, Claude review). These tests keep them true to each other.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(f, "utf8");
const pkg = JSON.parse(read("package.json"));

describe("AGENTS.md (the contributor one, at the repo root)", () => {
  const agents = read("AGENTS.md");

  it("is under 8 KB and carries no dated status", () => {
    expect(Buffer.byteLength(agents)).toBeLessThan(8 * 1024);
    expect(agents).not.toMatch(/\b20\d\d-\d\d-\d\d\b/);
  });

  it("every npm script it names exists", () => {
    const named = [...agents.matchAll(/npm run ([a-z0-9:-]+)/g)].map((m) => m[1]!);
    expect(named.length).toBeGreaterThan(3);
    for (const s of named) expect(pkg.scripts, s).toHaveProperty(s);
  });

  it("every folder it names exists", () => {
    for (const d of ["src/core", "src/primitives", "src/components", "src/elements", "src/react", "src/inline", "src/reporter", "src/cdn", "scripts", "docs", "tests/unit", "tests/e2e", "tests/fixtures"]) {
      expect(agents, d).toContain(`\`${d}/\``);
      expect(existsSync(d), d).toBe(true);
    }
  });

  it("has the sections a contributor needs", () => {
    for (const h of ["## Commands", "## Where things live", "## Adding a component", "## Public API", "## Tests", "## Pull requests", "## Don't", "## Editing this file"]) expect(agents, h).toContain(h);
  });

  it("CLAUDE.md is one line pointing to it", () => {
    const claude = read("CLAUDE.md").trim();
    expect(claude.split("\n")).toHaveLength(1);
    expect(claude).toContain("AGENTS.md");
  });

  it("CLAUDE.local.md is ignored; AGENTS.md is not", () => {
    const ignore = read(".gitignore").split("\n").map((l) => l.trim());
    expect(ignore).toContain("CLAUDE.local.md");
    expect(ignore.some((l) => /^\/?AGENTS\.md$/.test(l))).toBe(false);
  });
});

describe("community files", () => {
  it("CONTRIBUTING.md covers setup, branches, titles, changesets, tests first, PRs, drafts and releasing", () => {
    const c = read("CONTRIBUTING.md");
    for (const s of ["## Setup", "## Branches", "## Pull request titles", "## Changesets", "## Tests first", "## Pull requests", "draft", "one concern", "issue first", "## Releasing", "NPM_TOKEN", "CDN", "release: snapshot", "no-changeset", "feat/PLG-<number>-", "`primitives`", "`testing`", "The npm release works today", "Our own CDN comes later", "The version moves in the pull request that carries the change"]) {
      expect(c, s).toContain(s);
    }
  });

  it("the code of conduct is the Contributor Covenant 2.1, reported through GitHub, no email", () => {
    const c = read("CODE_OF_CONDUCT.md");
    expect(c).toContain("Contributor Covenant");
    expect(c).toContain("2.1");
    expect(c).not.toMatch(/[\w.+-]+@[\w-]+\.[a-z]{2,}/i);
  });

  it("SECURITY.md: GitHub private vulnerability reporting, latest 0.x supported, no email", () => {
    const s = read("SECURITY.md");
    expect(s).toContain("security/advisories/new");
    expect(s).toMatch(/0\.x/);
    expect(s).not.toMatch(/[\w.+-]+@[\w-]+\.[a-z]{2,}/i);
  });

  it("the PR template has Problem, Change, Tests (case, test, red, green), Screenshots, Public API, AI and Ticket", () => {
    const t = read(".github/pull_request_template.md");
    for (const s of ["## Problem", "## Change", "## Tests", "| Case | Test | Red | Green |", "## Screenshots", "Desktop", "Mobile", "## Public API changed?", "## How AI was used", "Ticket:"]) expect(t, s).toContain(s);
  });

  it("issue forms: bug, feature, new component; blank issues off", () => {
    expect(readdirSync(".github/ISSUE_TEMPLATE").sort()).toEqual(["bug.yml", "config.yml", "feature.yml", "new-component.yml"]);
    expect(read(".github/ISSUE_TEMPLATE/config.yml")).toMatch(/^blank_issues_enabled: false$/m);
    for (const f of ["bug", "feature", "new-component"]) expect(read(`.github/ISSUE_TEMPLATE/${f}.yml`), f).toMatch(/^name: .+\ndescription: .+/m);
  });

  it("CODEOWNERS owns everything", () => {
    expect(read(".github/CODEOWNERS")).toMatch(/^\* @[\w/-]+$/m);
  });

  it("the README links CONTRIBUTING.md (from docs/readme.md, which generates it)", () => {
    expect(read("docs/readme.md")).toContain("CONTRIBUTING.md");
  });
});

describe("changesets", () => {
  const config = JSON.parse(read(".changeset/config.json"));

  it("public access, base branch main, changelog with PR links, the private root still versioned and tagged", () => {
    expect(config.access).toBe("public");
    expect(config.baseBranch).toBe("main");
    expect(config.changelog).toEqual(["@changesets/changelog-github", { repo: "foldspace-ai/agentic-ui" }]);
    expect(config.privatePackages).toEqual({ version: true, tag: true });
    expect(pkg.devDependencies).toHaveProperty("@changesets/cli");
    expect(pkg.devDependencies).toHaveProperty("@changesets/changelog-github");
  });

  it("the first release's changeset was applied: CHANGELOG.md has 0.1.0 as a minor, with its PR link, and what is pending is for this package", () => {
    for (const f of readdirSync(".changeset").filter((x) => x.endsWith(".md") && x !== "README.md")) expect(read(`.changeset/${f}`), f).toMatch(/^---\n"@foldspace_npm\/agentic-ui": (patch|minor|major)\n---\n/);
    const log = read("CHANGELOG.md");
    expect(log.startsWith(`# ${pkg.name}\n\n## `)).toBe(true);
    expect(log).toContain("\n## 0.1.0\n\n### Minor Changes\n\n");
    expect(log).toContain("https://github.com/foldspace-ai/agentic-ui/pull/1");
    expect(log).toContain("First release.");
  });

  it("the version step a maintainer runs for a version PR rebuilds, so README.md (version, paths, hashes) follows the new version", () => {
    expect(read("scripts/cdn-upload.mjs")).toContain("Uploading to our own CDN is not part of this release yet");
    expect(pkg.scripts["version-packages"]).toBe("changeset version && npm install --package-lock-only --no-audit --no-fund && npm run build");
    expect(read("CONTRIBUTING.md")).toContain("npm run version-packages");
  });
});

describe("workflows", () => {
  const wf = (f: string) => read(`.github/workflows/${f}`);
  const all = () => readdirSync(".github/workflows").map((f) => [f, wf(f)] as const);

  it("every action, GitHub's own included, is pinned by commit SHA with its version in a comment", () => {
    let seen = 0;
    for (const [f, text] of all()) {
      for (const m of text.matchAll(/uses:\s*([^\s#]+)([^\n]*)/g)) {
        const [ref, rest] = [m[1]!, m[2]!];
        if (ref.startsWith("./")) continue;
        seen++;
        expect(ref, `${f}: ${ref}`).toMatch(/^[\w.-]+\/[\w./-]+@[0-9a-f]{40}$/);
        expect(rest, `${f}: ${ref} says which version`).toMatch(/^\s+#\s*v\d+(\.\d+){0,2}\s*$/);
      }
    }
    expect(seen).toBeGreaterThan(10);
  });

  it("GitHub can read every file: no unquoted value holds a colon and a space, which YAML refuses", () => {
    for (const [f, text] of all()) {
      for (const [i, line] of text.split("\n").entries()) {
        const value = /^\s*(?:- )?(?:run|if|name|uses): (?![|>"'])(.*)$/.exec(line)?.[1]?.replace(/\s#.*$/, "");
        expect(value ?? "", `${f}:${i + 1}`).not.toMatch(/: /);
      }
    }
  });

  it("a fresh clone passes with the documented order (npm ci, then npm run check), and CI runs exactly that", () => {
    // check builds dist/, then installs the packed package into the fixture apps, before anything reads them.
    const steps = (pkg.scripts.check as string).split("&&").map((x) => x.trim());
    const at = (cmd: string) => steps.indexOf(cmd);
    for (const cmd of ["npm run build", "npm run fixtures", "npm run typecheck", "npm test", "npm run typecheck:dist"]) expect(at(cmd), cmd).toBeGreaterThanOrEqual(0);
    expect(at("npm run build")).toBeLessThan(at("npm run fixtures"));
    for (const reader of ["npm run typecheck", "npm test", "npm run typecheck:dist"]) expect(at("npm run fixtures"), reader).toBeLessThan(at(reader));
    expect(read("CONTRIBUTING.md")).toMatch(/npm ci\n(?:.*\n)*?npm run check/);
    const ci = wf("ci.yml");
    const runs = [...ci.slice(0, ci.indexOf("npm run check") + 20).matchAll(/- run: (.+)/g)].map((m) => m[1]!.trim());
    expect(runs, "the check job's steps up to the check").toEqual(["npm ci", "npm run check"]);
  });

  it("WebKit runs in parts (it is the slowest on GitHub's machine), and the parts of each browser are the whole suite", () => {
    const job = wf("ci.yml").split(/^ {2}e2e-browsers:$/m)[1]!;
    const parts = [...job.matchAll(/- \{ browser: (\w+), part: (\d+), of: (\d+) \}/g)].map((m) => [m[1]!, +m[2]!, +m[3]!] as const);
    for (const browser of ["chromium", "webkit", "firefox"]) {
      const mine = parts.filter(([b]) => b === browser), of = mine[0]?.[2] ?? 0;
      expect(mine.map(([, part]) => part).sort(), browser).toEqual(Array.from({ length: of }, (_, i) => i + 1));
      expect(mine.every((p) => p[2] === of), browser).toBe(true);
      expect(of, browser).toBeGreaterThanOrEqual(browser === "webkit" ? 2 : 1);
    }
    expect(job).toContain("--project=${{ matrix.browser }} --shard=${{ matrix.part }}/${{ matrix.of }}");
    expect(job, "one report per part").toContain("name: playwright-report-${{ matrix.browser }}-${{ matrix.part }}");
  });

  it("no workflow runs on pull_request_target (fork PRs never see our secrets)", () => {
    for (const [f, text] of all()) expect(text, f).not.toMatch(/^\s*pull_request_target\s*:/m);
  });

  it("PR checks: the title and body check and the changeset check, from our own scripts", () => {
    const pr = wf("pr.yml");
    expect(pr).toContain("node scripts/check-pr.mjs");
    expect(pr).toContain("node scripts/check-changeset.mjs");
    for (const t of ["opened", "edited", "synchronize", "reopened", "labeled", "unlabeled"]) expect(pr, t).toContain(t);
    // Untrusted text reaches the scripts through env, never pasted into a shell line.
    expect(pr).not.toMatch(/run:.*\$\{\{\s*github\.event\.pull_request\.(title|body)/);
  });

  it("release: never opens a PR (a maintainer opens the version PR); publishing only with NPM_TOKEN; the CDN step only with its own secret", () => {
    const r = wf("release.yml");
    expect(r).toMatch(/changesets\/action@[0-9a-f]{40}/);
    // GitHub Actions may not create pull requests in this repo: with a changeset pending, the action (which would open the
    // version PR) doesn't run, and the run says what is waiting.
    expect(r).not.toMatch(/version-script|pr-title|pull-requests: write/);
    expect(r).toMatch(/if: steps\.pending\.outputs\.count == '0'/);
    expect(r).toContain("::notice::");
    expect(r).toContain("NPM_TOKEN");
    expect(r).toContain("CDN_UPLOAD_TOKEN");
    expect(r).toContain("npm run release");
    expect(r).toMatch(/branches:\s*\[main\]/);
  });

  it("snapshot: on the release: snapshot label, to the npm tag snapshot", () => {
    const s = wf("snapshot.yml");
    expect(s).toContain("release: snapshot");
    expect(s).toContain("npm run release -- --snapshot");
    expect(s).toContain("NPM_TOKEN");
  });

  it("Claude review: claude-code-action pinned, skipped without ANTHROPIC_API_KEY, read-only plus PR comments", () => {
    const c = wf("claude-review.yml");
    expect(c).toMatch(/anthropics\/claude-code-action@[0-9a-f]{40}/);
    expect(c).toMatch(/^on:\n\s+pull_request:/m);
    expect(c).toContain("ANTHROPIC_API_KEY");
    expect(c).toMatch(/permissions:\n\s+contents: read\n\s+pull-requests: write\n/);
    expect(c).not.toMatch(/contents: write|id-token: write/);
  });

  it("site: tested on every PR (ci.yml); published only when a person starts it, from main, after the same checks", () => {
    const s = wf("site.yml");
    const [before, publish] = s.split(/^ {2}publish:$/m);
    expect(s).toMatch(/^on:\n\s+workflow_dispatch:\n\npermissions:/m); // no push and no PR: merging publishes nothing
    expect(before).toContain("npm run build");
    expect(before).toContain("npx playwright test site.spec --project=chromium");
    expect(before).toMatch(/permissions:\n {2}contents: read\n/);
    expect(before, "a PR can't publish").not.toMatch(/pages: write|id-token: write|deploy-pages/);
    expect(publish).toContain("needs: check");
    expect(publish).toContain("if: github.ref == 'refs/heads/main'");
    expect(publish).toContain("actions/deploy-pages@");
    expect(publish).toMatch(/permissions:\n {6}pages: write[^\n]*\n {6}id-token: write[^\n]*\n/);
  });

  it("the release script is a package script", () => {
    expect(pkg.scripts.release).toBe("node scripts/release.mjs");
    expect(existsSync("scripts/release.mjs")).toBe(true);
  });
});
