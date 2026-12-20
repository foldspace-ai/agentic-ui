// @vitest-environment node
// scripts/fixtures-install.mjs installs an app's dependencies once, and again when its package files changed since (a
// pull that adds a dependency, a restored cache). npm is a stand-in here: it logs the app and leaves what npm leaves.
import { execFileSync } from "node:child_process";
import { appendFileSync, chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const SCRIPT = resolve("scripts/fixtures-install.mjs");
const FIXTURES = ["react18", "next", "tailwind", "mui", "jest-jsdom"].map((f) => `tests/fixtures/${f}`);
const APPS = [...FIXTURES, "examples/chat", "examples/views"];
let root: string;

const NPM = `#!/bin/sh
while [ "$1" != "--prefix" ]; do shift; done
echo "$2" >> npm.log
mkdir -p "$2/node_modules"
[ -f npm-fails ] && exit 1
cp "$2/package-lock.json" "$2/node_modules/.package-lock.json"
`;

/** Runs the script; the apps it installed. */
function run(): string[] {
  rmSync(join(root, "npm.log"), { force: true });
  execFileSync(process.execPath, [SCRIPT], { cwd: root, stdio: "pipe", env: { ...process.env, AUI_EXAMPLES: "", PATH: `${join(root, "bin")}${delimiter}${process.env.PATH}` } });
  return existsSync(join(root, "npm.log")) ? readFileSync(join(root, "npm.log"), "utf8").trim().split("\n") : [];
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "fixtures-install-"));
  mkdirSync(join(root, "bin"));
  writeFileSync(join(root, "bin/npm"), NPM);
  chmodSync(join(root, "bin/npm"), 0o755);
  for (const app of APPS) {
    mkdirSync(join(root, app), { recursive: true });
    for (const f of ["package.json", "package-lock.json"]) writeFileSync(join(root, app, f), "{}");
  }
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("fixtures-install", () => {
  it("installs every app once", () => {
    expect(run()).toEqual(APPS);
    expect(run()).toEqual([]);
  });

  for (const app of ["examples/views", "tests/fixtures/next"]) for (const file of ["package-lock.json", "package.json"]) {
    it(`installs ${app} again when its ${file} changed, and only that app`, () => {
      run();
      appendFileSync(join(root, app, file), "\n");
      expect(run()).toEqual([app]);
      expect(run()).toEqual([]);
    });
  }

  it("installs again over a node_modules that doesn't say what it was installed from", () => {
    for (const app of APPS) {
      mkdirSync(join(root, app, "node_modules"));
      writeFileSync(join(root, app, "node_modules/.package-lock.json"), "{}");
    }
    expect(run()).toEqual(APPS);
  });

  it("installs again after an install that failed halfway", () => {
    run();
    appendFileSync(join(root, "examples/views/package-lock.json"), "\n");
    writeFileSync(join(root, "npm-fails"), "");
    expect(run).toThrow();
    rmSync(join(root, "npm-fails"));
    expect(run()).toEqual(["examples/views"]);
  });
});
