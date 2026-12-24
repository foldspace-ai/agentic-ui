// @vitest-environment node
// The changeset check CI runs on every pull request (scripts/check-changeset.mjs): a PR that changes src/ adds a
// changeset, unless a maintainer put the `no-changeset` label on it (docs or tests only, nothing a user sees).
import { describe, expect, it } from "vitest";
// @ts-expect-error: a plain .mjs script
import { checkChangeset, parseNameStatus } from "../../scripts/check-changeset.mjs";

const f = (status: string, path: string) => ({ status, path });

describe("changeset check", () => {
  it("src/ changed and no changeset: fails, and says how to fix it", () => {
    const errors = checkChangeset({ files: [f("M", "src/components/confirm/index.ts")], labels: [] });
    expect(errors.length).toBe(1);
    expect(errors[0]).toMatch(/npx changeset/);
    expect(errors[0]).toMatch(/no-changeset/);
  });

  it("src/ changed with a new changeset: passes", () => {
    expect(checkChangeset({ files: [f("M", "src/core/theme.ts"), f("A", ".changeset/brave-cats-run.md")], labels: [] })).toEqual([]);
  });

  it("an edited changeset counts too", () => {
    expect(checkChangeset({ files: [f("M", "src/core/theme.ts"), f("M", ".changeset/brave-cats-run.md")], labels: [] })).toEqual([]);
  });

  it("the no-changeset label lets it through", () => {
    expect(checkChangeset({ files: [f("M", "src/core/theme.ts")], labels: ["no-changeset"] })).toEqual([]);
  });

  it("other labels don't", () => {
    expect(checkChangeset({ files: [f("M", "src/core/theme.ts")], labels: ["documentation"] }).length).toBe(1);
  });

  it("docs, tests, scripts and CI only: no changeset needed", () => {
    expect(checkChangeset({ files: [f("M", "README.md"), f("A", "tests/unit/x.test.ts"), f("M", "docs/sections/styling.md"), f("M", ".github/workflows/ci.yml")], labels: [] })).toEqual([]);
  });

  it("the changesets README, the config and a deleted changeset don't count as a changeset", () => {
    for (const other of [f("M", ".changeset/README.md"), f("M", ".changeset/config.json"), f("D", ".changeset/old-one.md")]) {
      expect(checkChangeset({ files: [f("M", "src/core/theme.ts"), other], labels: [] }).length, other.path).toBe(1);
    }
  });

  it("a file deleted from src/ is a change too", () => {
    expect(checkChangeset({ files: [f("D", "src/primitives/Chip.ts")], labels: [] }).length).toBe(1);
  });

  it("the Version packages PR (changesets consumed, version and CHANGELOG written) passes", () => {
    expect(checkChangeset({ files: [f("D", ".changeset/brave-cats-run.md"), f("M", "package.json"), f("A", "CHANGELOG.md")], labels: [] })).toEqual([]);
  });

  it("a code PR that carries its own version (src/ changed, changeset consumed, version and CHANGELOG written) passes", () => {
    expect(checkChangeset({ files: [f("M", "src/core/theme.ts"), f("M", "package.json"), f("M", "CHANGELOG.md")], labels: [] })).toEqual([]);
  });

  it("the version without the changelog, or the changelog without the version, is not a release note", () => {
    expect(checkChangeset({ files: [f("M", "src/core/theme.ts"), f("M", "package.json")], labels: [] }).length).toBe(1);
    expect(checkChangeset({ files: [f("M", "src/core/theme.ts"), f("M", "CHANGELOG.md")], labels: [] }).length).toBe(1);
  });

  it("reads git diff --name-status, renames included", () => {
    expect(parseNameStatus("M\tsrc/a.ts\nA\t.changeset/x.md\nR100\tsrc/old.ts\tsrc/new.ts\n\n")).toEqual([f("M", "src/a.ts"), f("A", ".changeset/x.md"), f("R", "src/new.ts")]);
  });
});
