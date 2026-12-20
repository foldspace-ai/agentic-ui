// The version the build and the docs name: the one the next release publishes. package.json holds the last released
// version (0.0.0 before the first release); the pending changesets in .changeset/ say how it moves. So llms.txt, AGENTS.md,
// README.md, the CDN URLs and their integrity hashes, the bundles' banner and dist/package.json always describe what the
// "version packages" PR will publish. After that PR (no changesets left) it is package.json's version.
// AUI_VERSION overrides it (the snapshot builds set it).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ORDER = ["patch", "minor", "major"];

/** "1.2.3" moved by patch / minor / major. */
export function bump(version, type) {
  const [major, minor, patch] = version.split("-")[0].split(".").map(Number);
  if (type === "major") return `${major + 1}.0.0`;
  if (type === "minor") return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

/** The version after the pending changesets (their Markdown text) for one package. */
export function nextVersion(version, changesets, name) {
  let biggest = -1;
  for (const text of changesets) {
    const front = /^---\n([\s\S]*?)\n?---/.exec(text)?.[1] ?? "";
    for (const line of front.split("\n")) {
      const m = /^\s*["']?([^"':]+)["']?\s*:\s*(patch|minor|major)\s*$/.exec(line);
      if (m && m[1] === name) biggest = Math.max(biggest, ORDER.indexOf(m[2]));
    }
  }
  return biggest < 0 ? version : bump(version, ORDER[biggest]);
}

/** The release version of the repo at root. */
export function releaseVersion(root = ".", env = process.env) {
  if (env.AUI_VERSION) return env.AUI_VERSION;
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const dir = join(root, ".changeset");
  const changesets = existsSync(dir)
    ? readdirSync(dir).filter((f) => f.endsWith(".md") && f !== "README.md").sort().map((f) => readFileSync(join(dir, f), "utf8"))
    : [];
  return nextVersion(pkg.version, changesets, pkg.name);
}

/** Whether the version the docs name can be installed: false before the first release (package.json has 0.0.0 until then). */
export function isReleased(root = ".", env = process.env) {
  return !!env.AUI_VERSION || JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version !== "0.0.0";
}
