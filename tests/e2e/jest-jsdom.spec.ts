// An app's own Jest + jsdom + Testing Library project (tests/fixtures/jest-jsdom) finds the controls of KpiTiles,
// Confirm and OnboardingCanvas (and its Card) by role and name, and with motion "none" their snapshots don't change
// between runs. Runs the fixture's Jest twice with --ci
// (a missing or different snapshot fails; nothing is written), in ESM mode as the docs say.
import { expect, test } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";

const APP = resolve("tests/fixtures/jest-jsdom");

const jest = () => {
  const r = spawnSync(process.execPath, ["--experimental-vm-modules", join(APP, "node_modules/jest/bin/jest.js"), "--ci"], { cwd: APP, encoding: "utf8", env: { ...process.env, FORCE_COLOR: "0" } });
  return { status: r.status, output: `${r.stdout}${r.stderr}` };
};

/** Each component's test files, and a part its snapshot must show (the live component, not a skeleton). */
const SNAPSHOTS = {
  "kpi-tiles.test.js.snap": "aui-kpi__tile",
  "kpi-tiles.react.test.js.snap": "aui-kpi__tile",
  "confirm.test.js.snap": "aui-confirm__row",
  "onboarding-canvas.test.js.snap": "aui-onboarding__step",
  "components.react.test.js.snap": "aui-confirm__row",
};

test("the fixture's snapshots are committed, one file per test file, each of the live component", () => {
  const dir = join(APP, "__snapshots__");
  expect(existsSync(dir)).toBe(true);
  expect(readdirSync(dir).filter((f) => f.endsWith(".snap")).sort()).toEqual(Object.keys(SNAPSHOTS).sort());
  for (const [f, part] of Object.entries(SNAPSHOTS)) expect(readFileSync(join(dir, f), "utf8"), f).toContain(part);
  // The canvas's Card has its own snapshot (in the same file as the canvas).
  expect(readFileSync(join(dir, "onboarding-canvas.test.js.snap"), "utf8")).toContain("aui-canvas-card");
  expect(readFileSync(join(dir, "components.react.test.js.snap"), "utf8")).toContain("aui-onboarding__step");
});

test("Jest + jsdom + Testing Library: passes twice in a row with the same snapshots", () => {
  test.setTimeout(180_000);
  for (const run of [1, 2]) {
    const r = jest();
    expect(r.output, `run ${run}`).toMatch(/Test Suites:\s+5 passed, 5 total/);
    expect(r.output, `run ${run}`).toMatch(/Tests:\s+\d+ passed, \d+ total/);
    expect(r.output, `run ${run}`).toMatch(/Snapshots:\s+\d+ passed, \d+ total/);
    expect(r.output).not.toMatch(/written|obsolete|failed/i);
    expect(r.status, r.output).toBe(0);
  }
});

test("the jsdom notes the fixture needed are in the docs (and so in AGENTS.md)", () => {
  const notes = readFileSync("docs/sections/testing.md", "utf8");
  const setup = readFileSync(join(APP, "jest.config.cjs"), "utf8");
  expect(notes).toContain("--experimental-vm-modules");
  expect(notes).toContain('"type": "module"');
  // Every option the fixture had to set is explained in the docs.
  for (const option of setup.matchAll(/^\s+(\w+):/gm)) expect(notes, `testing.md explains ${option[1]}`).toContain(option[1]!);
});
