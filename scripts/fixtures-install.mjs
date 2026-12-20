// Installs the fixture apps and the agent framework examples (examples/) the way an app installs the package.
//   1. Their own dependencies (React 18, Next.js, Tailwind, MUI, Jest), once, and again when
//      package.json or package-lock.json changed since (a pull, a restored cache).
//   2. The package itself, from the tarball `npm pack ./dist` makes (what npm would get), extracted into
//      tests/fixtures/.build/package and copied into each fixture's node_modules. Fresh on every run, after the build;
//      skipped before the first build (no dist/ yet).
import { execFileSync, execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const DEPS = ["tests/fixtures/react18", "tests/fixtures/next", "tests/fixtures/tailwind", "tests/fixtures/mui", "tests/fixtures/jest-jsdom"];
/** The framework examples: exact versions from their lockfiles, no install scripts. AUI_EXAMPLES=0 leaves them out (a run that doesn't use them). */
const EXAMPLES = process.env.AUI_EXAMPLES === "0" ? [] : readdirSync("examples").map((d) => `examples/${d}`);
/** The fixtures that import the package by name. */
const APPS = ["tests/fixtures/next", "tests/fixtures/tailwind", "tests/fixtures/jest-jsdom", "tests/fixtures/types"];
const BUILD = "tests/fixtures/.build";
export const PACKED = join(BUILD, "package");

/** What an app's dependencies are installed from. */
const source = (dir) => ["package.json", "package-lock.json"]
  .reduce((hash, f) => hash.update(readFileSync(join(dir, f))).update("\0"), createHash("sha256")).digest("hex");

/** Runs the install unless node_modules says it was made from these same files. */
function install(dir, command) {
  const stamp = join(dir, "node_modules/.installed-from");
  if (existsSync(stamp) && readFileSync(stamp, "utf8") === source(dir)) return;
  rmSync(stamp, { force: true }); // an install that fails halfway leaves no stamp: the next run starts over
  execSync(`npm ${command} --prefix ${dir} --no-audit --no-fund`, { stdio: "inherit" });
  writeFileSync(stamp, source(dir));
}

for (const dir of DEPS) install(dir, "install");
for (const dir of EXAMPLES) install(dir, "ci --ignore-scripts");

if (existsSync("dist/package.json")) {
  const name = JSON.parse(readFileSync("dist/package.json", "utf8")).name;
  mkdirSync(BUILD, { recursive: true });
  const [packed] = JSON.parse(execFileSync("npm", ["pack", "./dist", "--json", "--pack-destination", BUILD], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }));
  rmSync(PACKED, { recursive: true, force: true });
  execFileSync("tar", ["-xzf", join(BUILD, packed.filename), "-C", BUILD]);
  rmSync(join(BUILD, packed.filename));
  for (const app of [...APPS, ...EXAMPLES]) {
    const target = join(app, "node_modules", name);
    rmSync(target, { recursive: true, force: true });
    mkdirSync(join(target, ".."), { recursive: true });
    cpSync(PACKED, target, { recursive: true });
  }
  console.log(`fixtures: ${name} from npm pack ./dist → ${PACKED} and ${APPS.length + EXAMPLES.length} apps`);
}
