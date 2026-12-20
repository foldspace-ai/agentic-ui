// @vitest-environment node
// scripts/build-examples.mjs proves that the examples build. It keeps none of Next's output (hundreds of megabytes),
// whether the build passes or fails. next is a stand-in here: it leaves a .next folder and passes, or fails when told to.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";

const SCRIPT = resolve("scripts/build-examples.mjs");
const APPS = ["ai-sdk", "copilotkit", "assistant-ui"];
let root: string;

const NEXT = `const fs = require("node:fs");
fs.mkdirSync(".next/cache", { recursive: true });
fs.writeFileSync("built", "");
if (fs.existsSync("fails")) process.exit(1);
`;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "build-examples-"));
  for (const app of APPS) {
    mkdirSync(join(root, `examples/${app}/node_modules/next/dist/bin`), { recursive: true });
    writeFileSync(join(root, `examples/${app}/node_modules/next/dist/bin/next`), NEXT);
  }
  mkdirSync(join(root, "examples/mcp-apps"));
  writeFileSync(join(root, "examples/mcp-apps/build.mjs"), "");
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const run = () => spawnSync(process.execPath, [SCRIPT], { cwd: root }).status;
const has = (file: string) => APPS.filter((app) => existsSync(join(root, "examples", app, file)));

it("leaves no .next behind when every build passes", () => {
  expect(run()).toBe(0);
  expect(has("built")).toEqual(APPS);
  expect(has(".next")).toEqual([]);
});

it("leaves no .next behind when a build fails, and still fails", () => {
  writeFileSync(join(root, "examples/copilotkit/fails"), "");
  expect(run()).not.toBe(0);
  expect(has("built")).toEqual(["ai-sdk", "copilotkit"]);
  expect(has(".next")).toEqual([]);
});
