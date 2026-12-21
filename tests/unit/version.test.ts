// @vitest-environment node
// The version the docs and the build name (scripts/version.mjs): the one the next release publishes. package.json holds
// the last released version (0.0.0 before the first release) and the pending changesets say how it moves, so llms.txt,
// AGENTS.md, README.md, the CDN URLs, their integrity hashes, the bundles' banner and dist/package.json all name the
// version the "version packages" PR will publish, never the current one.
import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error: a plain .mjs script
import { bump, nextVersion, releaseVersion } from "../../scripts/version.mjs";

const NAME = "@foldspace_npm/agentic-ui";
const cs = (body: string) => `---\n${body}\n---\n\nSomething changed.\n`;

describe("nextVersion", () => {
  it("bumps by the biggest pending changeset", () => {
    expect(nextVersion("0.0.0", [cs(`"${NAME}": minor`)], NAME)).toBe("0.1.0");
    expect(nextVersion("0.1.0", [cs(`"${NAME}": patch`)], NAME)).toBe("0.1.1");
    expect(nextVersion("0.1.3", [cs(`"${NAME}": patch`), cs(`"${NAME}": minor`)], NAME)).toBe("0.2.0");
    expect(nextVersion("0.4.2", [cs(`'${NAME}': major`)], NAME)).toBe("1.0.0");
  });

  it("no changeset (or none for this package): the current version", () => {
    expect(nextVersion("0.1.0", [], NAME)).toBe("0.1.0");
    expect(nextVersion("0.1.0", [cs(`"other-package": minor`)], NAME)).toBe("0.1.0");
    expect(nextVersion("0.1.0", [cs("")], NAME)).toBe("0.1.0");
  });

  it("bump", () => {
    expect([bump("1.2.3", "patch"), bump("1.2.3", "minor"), bump("1.2.3", "major")]).toEqual(["1.2.4", "1.3.0", "2.0.0"]);
  });

  it("reads the repo: package.json and .changeset/*.md (not the README); AUI_VERSION overrides it (snapshots)", () => {
    const dir = mkdtempSync(join(tmpdir(), "aui-version-"));
    mkdirSync(join(dir, ".changeset"));
    writeFileSync(join(dir, "package.json"), JSON.stringify({ name: NAME, version: "0.0.0" }));
    writeFileSync(join(dir, ".changeset/README.md"), cs(`"${NAME}": major`));
    writeFileSync(join(dir, ".changeset/first.md"), cs(`"${NAME}": minor`));
    expect(releaseVersion(dir, {})).toBe("0.1.0");
    expect(releaseVersion(dir, { AUI_VERSION: "0.1.0-snapshot-pr1-abc1234" })).toBe("0.1.0-snapshot-pr1-abc1234");
  });
});

describe("this repo at its first release", () => {
  const root = JSON.parse(readFileSync("package.json", "utf8"));

  it("package.json is 0.1.0, no changeset moves it, and the README no longer says it's coming soon", () => {
    expect(root.version).toBe("0.1.0");
    expect(releaseVersion(".", {})).toBe("0.1.0");
    expect(readFileSync("README.md", "utf8")).not.toContain("Coming soon");
  });

  it("the docs, the package and the bundles name 0.1.0, never 0.0.0", () => {
    const files = ["README.md", "dist/AGENTS.md", "dist/llms.txt", "dist/components.json", "dist/agentic-ui.css", "dist/cdn/agentic-ui.js", "dist/cdn/agentic-ui.mjs", "dist/cdn/agentic-ui.css", "dist/cdn/agentic-ui-inline.mjs"];
    for (const f of files) expect(readFileSync(f, "utf8"), f).not.toMatch(/0\.0\.0/);
    expect(readFileSync("dist/llms.txt", "utf8").split("\n")[0]).toBe(`# ${NAME} 0.1.0`);
    expect(readFileSync("dist/AGENTS.md", "utf8").split("\n")[0]).toBe(`# ${NAME} 0.1.0`);
    expect(readFileSync("README.md", "utf8")).toContain("This README describes version 0.1.0.");
    expect(readFileSync("dist/cdn/agentic-ui.js", "utf8")).toContain(`/*! ${NAME} 0.1.0 | MIT */`);
    expect(JSON.parse(readFileSync("dist/package.json", "utf8")).version).toBe("0.1.0");
  });

  it("the script-tag URLs name 0.1.0 and their integrity hashes are those of the files the release publishes", () => {
    const json = JSON.parse(readFileSync("dist/components.json", "utf8"));
    expect(json.version).toBe("0.1.0");
    expect(json.cdn.base).toBe("/agentic-ui/0.1.0/");
    const readme = readFileSync("README.md", "utf8");
    for (const [file, sri] of Object.entries<string>(json.cdn.integrity)) {
      expect(sri, file).toBe(`sha384-${createHash("sha384").update(readFileSync(join("dist/cdn", file))).digest("base64")}`);
      expect(readme, file).toContain(sri);
    }
  });
});
