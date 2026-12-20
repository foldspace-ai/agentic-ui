// No hard-coded color in any component or primitive. Colors come from --aui-* tokens only;
// the token defaults live in src/core/base.css (and must equal theme.ts).
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LIGHT, COLOR_VARS, DARK } from "../../src/core/theme.ts";

const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? files(p) : [p];
});
const NAMED = /(?<![\w-])(white|black|red|green|blue|gray|grey|silver|orange|purple|yellow|pink|navy|teal|maroon|olive|lime|aqua|fuchsia)(?![\w-])/i;
const COLOR = /#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(|\boklch\(|\blab\(/i;
const strip = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

describe("no hard-coded colors", () => {
  const targets = [...files("src/components"), ...files("src/primitives")].filter((f) => /\.(css|ts)$/.test(f));

  it("scans something", () => {
    expect(targets.some((f) => f.endsWith(".css"))).toBe(true);
    expect(targets.length).toBeGreaterThan(18);
  });

  for (const file of targets) {
    it(file, () => {
      const text = strip(readFileSync(file, "utf8"));
      const lines = text.split("\n").filter((l) => !/^\s*(\/\/|\*)/.test(l)); // TS comments
      const hits = lines.filter((l) => COLOR.test(l.replace(/url\(#[^)]*\)|#\$\{[^}]*\}|`#`/g, "")) || (file.endsWith(".css") && NAMED.test(l)));
      expect(hits).toEqual([]);
    });
  }

  it("base.css falls back to exactly the theme.ts light defaults and holds the dark ones", () => {
    const css = readFileSync("src/core/base.css", "utf8");
    for (const [key, name] of Object.entries(COLOR_VARS)) {
      expect(css, name).toContain(`var(--aui-${name}, ${LIGHT[key as keyof typeof LIGHT]})`);
      expect(css, name).toContain(`var(--aui-d-${name}, ${DARK[key as keyof typeof DARK]})`);
    }
  });
});
