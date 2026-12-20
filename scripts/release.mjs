// Publishes the package: dist/, which `npm run build` writes whole (its own package.json, README, LICENSE, the consumer
// AGENTS.md, the AI files). The repo root is private and can't be published. CI only (the release and snapshot workflows),
// with NPM_TOKEN; it refuses to run anywhere else.
//   npm run release                 build, publish to "latest" unless this version is already on npm, tag it (changeset git-tag)
//   npm run release -- --snapshot   PR_NUMBER and PR_SHA set: a test build "<version>-snapshot-pr<N>-<sha>" on "snapshot"
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { releaseVersion } from "./version.mjs";

/** The npm publish arguments: always dist/, public; latest, or snapshot for a test build. */
export function publishArgs({ snapshot }) {
  return ["publish", "./dist", "--access", "public", "--tag", snapshot ? "snapshot" : "latest"];
}

/** A snapshot's version: a prerelease of the next release's version naming the PR and the commit. */
export function snapshotVersion(base, pr, sha) {
  if (!pr) throw new Error("release --snapshot: PR_NUMBER (the PR number) is missing.");
  if (!sha) throw new Error("release --snapshot: PR_SHA (the commit) is missing.");
  return `${base}-snapshot-pr${pr}-${String(sha).slice(0, 7)}`;
}

const run = (cmd, args, env = process.env) => execFileSync(cmd, args, { stdio: "inherit", env });

function onNpm(name, version) {
  try {
    return execFileSync("npm", ["view", `${name}@${version}`, "version"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim() === version;
  } catch {
    return false; // E404: not published yet (or the package doesn't exist yet)
  }
}

function main() {
  if (process.env.CI !== "true" || !process.env.NODE_AUTH_TOKEN) {
    console.error("release: runs only in the release or snapshot workflow (CI with NPM_TOKEN). Nothing was published.");
    process.exit(1);
  }
  const snapshot = process.argv.includes("--snapshot");
  const pkg = JSON.parse(readFileSync("package.json", "utf8"));
  // A snapshot builds with AUI_VERSION (scripts/version.mjs): its docs, banner and dist/package.json name the snapshot.
  const env = { ...process.env };
  if (snapshot) {
    pkg.version = env.AUI_VERSION = snapshotVersion(releaseVersion("."), process.env.PR_NUMBER, process.env.PR_SHA);
  } else if (onNpm(pkg.name, pkg.version)) {
    console.log(`release: ${pkg.name}@${pkg.version} is already on npm. Nothing to publish.`);
    return;
  }
  run("npm", ["run", "build"], env);
  run("npm", publishArgs({ snapshot }), env);
  if (snapshot) {
    console.log(`release: published ${pkg.name}@${pkg.version} on the snapshot tag. Try it: npm install ${pkg.name}@${pkg.version}`);
    return;
  }
  // The git tag. changeset git-tag also reports it to changesets/action (through CHANGESETS_OUTPUT), which pushes it and
  // writes the GitHub release.
  run("npx", ["changeset", "git-tag"]);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
