// @vitest-environment node
// The release script (scripts/release.mjs), run only by the release and snapshot workflows: it publishes dist/ (the
// package), never the repo root. Only its pure parts run here: nothing is ever published from a test.
import { describe, expect, it } from "vitest";
// @ts-expect-error: a plain .mjs script
import { publishArgs, snapshotVersion } from "../../scripts/release.mjs";

describe("release script", () => {
  it("publishes dist/, public, on latest", () => {
    expect(publishArgs({ snapshot: false })).toEqual(["publish", "./dist", "--access", "public", "--tag", "latest"]);
  });

  it("a snapshot goes to the npm tag snapshot, never latest", () => {
    expect(publishArgs({ snapshot: true })).toEqual(["publish", "./dist", "--access", "public", "--tag", "snapshot"]);
  });

  it("a snapshot's version names the PR and the commit, and is a valid prerelease of the current version", () => {
    expect(snapshotVersion("0.1.0", 42, "0123abcdef9876")).toBe("0.1.0-snapshot-pr42-0123abc");
    expect(snapshotVersion("0.1.0", 42, "0123abcdef9876")).toMatch(/^\d+\.\d+\.\d+-[0-9A-Za-z-]+$/);
  });

  it("a snapshot needs the PR number and the commit", () => {
    expect(() => snapshotVersion("0.1.0", undefined, "abc1234")).toThrow(/PR/);
    expect(() => snapshotVersion("0.1.0", 42, "")).toThrow(/commit/);
  });
});
