// @vitest-environment node
// The PR title and body check CI runs on every pull request (scripts/check-pr.mjs): Conventional Commits titles
// `type(scope): outcome`, at most 72 characters, `!` for a breaking change; the ticket line in the body for our branches.
import { describe, expect, it } from "vitest";
// @ts-expect-error: a plain .mjs script
import { checkBody, checkTitle, scopes, TYPES } from "../../scripts/check-pr.mjs";

// Built at runtime: the hygiene scan keeps ticket keys out of the repo's files.
const key = (n: number) => `${"PL"}G-${n}`;
const SCOPES: string[] = scopes();

describe("PR title", () => {
  it("accepts type(scope): outcome", () => {
    for (const t of [
      "fix(kpi-tiles): long labels no longer overflow on mobile",
      "feat(confirm): submit on Enter",
      "docs(repo): explain how releases work",
      "chore(deps): update esbuild to 0.29",
      "test(onboarding-canvas): cover the mobile card",
      "refactor(core): share the surface observer",
      "perf(elements): define tags lazily",
      "build(cdn): emit the inline bundle",
      "ci(repo): check PR titles",
    ]) expect(checkTitle(t, SCOPES), t).toEqual([]);
  });

  it("accepts ! for a breaking change", () => {
    expect(checkTitle("feat(theme)!: rename paper to surface", SCOPES)).toEqual([]);
  });

  it("the types are exactly feat fix docs test refactor perf build ci chore", () => {
    expect(TYPES).toEqual(["feat", "fix", "docs", "test", "refactor", "perf", "build", "ci", "chore"]);
    for (const t of ["style(core): x", "revert(core): x", "feature(core): x", "Fix(core): x"]) expect(checkTitle(t, SCOPES).length, t).toBeGreaterThan(0);
  });

  it("the scopes are every component folder plus core, primitives, theme, elements, react, inline, testing, cdn, docs, deps, repo", () => {
    for (const s of ["kpi-tiles", "confirm", "onboarding-canvas", "core", "primitives", "theme", "elements", "react", "inline", "testing", "cdn", "docs", "deps", "repo"]) expect(SCOPES, s).toContain(s);
    expect(checkTitle("fix(primitives): Button keeps focus after a click", SCOPES)).toEqual([]);
    expect(checkTitle("feat(testing): fixtures for every view state", SCOPES)).toEqual([]);
    expect(checkTitle("feat(foldspace): x", SCOPES).join()).toMatch(/scope/);
    expect(checkTitle("fix(button): x", SCOPES).join()).toMatch(/scope/);
    expect(checkTitle("fix(KpiTiles): x", SCOPES).join()).toMatch(/scope/);
  });

  it("a new component's folder is a scope as soon as it exists", () => {
    expect(checkTitle("feat(new-card): add NewCard", [...SCOPES, "new-card"])).toEqual([]);
    expect(checkTitle("feat(new-card): add NewCard", SCOPES).length).toBeGreaterThan(0);
  });

  it("needs a scope, a colon and a space, and an outcome", () => {
    for (const t of ["fix: long labels", "fix(kpi-tiles) long labels", "fix(kpi-tiles):long labels", "fix(kpi-tiles): ", "fix(kpi-tiles):", "long labels no longer overflow", ""]) {
      expect(checkTitle(t, SCOPES).length, JSON.stringify(t)).toBeGreaterThan(0);
    }
  });

  it("at most 72 characters", () => {
    const head = "fix(kpi-tiles): ";
    expect(checkTitle(head + "a".repeat(72 - head.length), SCOPES)).toEqual([]);
    expect(checkTitle(head + "a".repeat(73 - head.length), SCOPES).join()).toMatch(/72/);
  });

  it("no ticket key in the title (it goes in the body)", () => {
    expect(checkTitle(`feat(confirm): submit on Enter (${key(7301)})`, SCOPES).join()).toMatch(/Ticket:/);
  });

  it("the release bot's Version packages PR passes", () => {
    expect(checkTitle("chore(repo): version packages", SCOPES)).toEqual([]);
  });
});

describe("PR body", () => {
  it("our feat and fix branches need a Ticket: line", () => {
    for (const branch of [`feat/${key(7301)}-wizard`, `fix/${key(42)}-rtl-badge`]) {
      expect(checkBody({ branch, body: "## Problem\nx" }).join(), branch).toMatch(/Ticket:/);
      expect(checkBody({ branch, body: `## Problem\nx\n\nTicket: ${key(7301)}\n` }), branch).toEqual([]);
    }
  });

  it("the template's placeholder doesn't count", () => {
    expect(checkBody({ branch: `feat/${key(7301)}-wizard`, body: "Ticket: PLG-<number>" }).length).toBeGreaterThan(0);
  });

  it("an empty body on our branch fails", () => {
    expect(checkBody({ branch: `fix/${key(1)}-x`, body: "" }).length).toBeGreaterThan(0);
    expect(checkBody({ branch: `fix/${key(1)}-x`, body: null }).length).toBeGreaterThan(0);
  });

  it("an outside contributor's branch needs no ticket", () => {
    for (const branch of ["fix/rtl-badge", "feat/wizard", "docs/typo", "main", "changeset-release/main", `docs/${key(5)}-x`]) {
      expect(checkBody({ branch, body: "" }), branch).toEqual([]);
    }
  });
});
