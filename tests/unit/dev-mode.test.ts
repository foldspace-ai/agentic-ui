// How src/ asks "is this development?": `if (DEV) if (process.env.NODE_ENV !== "production")`, word for word. The reasons
// for each half are in src/core/dev.ts; the real setups (Vite, esbuild, no bundler) are in tests/e2e/dev-warnings.spec.ts.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]));
const code = files("src").filter((f) => /\.tsx?$/.test(f) && !/cdn[\\/]env\.ts$/.test(f))
  .flatMap((f) => readFileSync(f, "utf8").split("\n").map((line, i) => ({ at: `${f}:${i + 1}`, line })))
  .filter((l) => !/^\s*(?:\/\/|\*|\/\*)/.test(l.line));

describe("the development test", () => {
  it("never asks for typeof process", () => {
    expect(code.filter((l) => /typeof process/.test(l.line)).map((l) => l.at)).toEqual([]);
  });

  it("reads process.env only behind DEV (and once inside DEV itself, where it may throw)", () => {
    const reads = code.filter((l) => l.line.includes("process.env"));
    expect(reads.length).toBeGreaterThan(5);
    expect(reads.filter((l) => !l.line.includes('if (DEV) if (process.env.NODE_ENV !== "production")')).map((l) => l.at)).toEqual([expect.stringMatching(/dev\.ts:\d+$/)]);
  });
});

describe("DEV", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });
  const load = async (process: unknown) => {
    vi.resetModules();
    vi.stubGlobal("process", process);
    return ((await import("../../src/core/dev.ts")) as { DEV?: boolean }).DEV;
  };

  it.each([
    ["development", { env: { NODE_ENV: "development" } }, true],
    ["test (Jest)", { env: { NODE_ENV: "test" } }, true],
    ["Node with no NODE_ENV", { env: {} }, true],
    ["production", { env: { NODE_ENV: "production" } }, false],
    ["no process", undefined, false],
    ["a process with no env", {}, false],
  ])("%s", async (_name, process, want) => {
    expect(await load(process)).toBe(want);
  });
});
