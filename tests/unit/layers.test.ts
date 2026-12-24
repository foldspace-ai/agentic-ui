// @vitest-environment node
// The line between the shared core and each component, so a component can ship as a file of its own:
// a component's code and styles are in its folder, it uses only the core and the primitives, and nothing shared uses a component.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = resolve("src");
const COMPONENTS = readdirSync(join(SRC, "components")).filter((d) => statSync(join(SRC, "components", d)).isDirectory());

const files = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? files(path) : /\.(ts|tsx|css)$/.test(name) ? [path] : [];
});

/** Every file in src this file takes in: `import … from`, `export … from`, `import("…")` and a stylesheet's `@import`. */
const uses = (file: string): string[] => [...readFileSync(file, "utf8").matchAll(/(?:from\s+|import\s*\(\s*|^\s*import\s+|@import\s+)["'](\.[^"']+)["']/gm)]
  .map((m) => relative(SRC, resolve(dirname(file), m[1]!)).replaceAll("\\", "/"));

const layer = (path: string) => path.split("/")[0]!;
const componentOf = (path: string) => (layer(path) === "components" ? path.split("/")[1]! : null);

describe("the core and the components stay apart", () => {
  for (const name of COMPONENTS) {
    it(`${name}: uses only its own folder, the core and the primitives, and has its own stylesheet`, () => {
      const outside = files(join(SRC, "components", name)).flatMap((file) => uses(file)
        .filter((to) => componentOf(to) !== name && !["core", "primitives"].includes(layer(to)))
        .map((to) => `${relative(SRC, file)} uses ${to}`));
      expect(outside).toEqual([]);
      expect(existsSync(join(SRC, "components", name, "styles.css"))).toBe(true);
    });
  }

  it("the core and the primitives use no component (only the list of schemas that validate() reads) and no entry point", () => {
    const shared = [...files(join(SRC, "core")), ...files(join(SRC, "primitives"))];
    const wrong = shared.flatMap((file) => {
      const from = relative(SRC, file).replaceAll("\\", "/");
      return uses(file)
        .filter((to) => !["core", "primitives"].includes(layer(to)) && !(from === "core/schemas.gen.ts" && /^components\/[^/]+\/schema\.gen\.ts$/.test(to)))
        .map((to) => `${from} uses ${to}`);
    });
    expect(wrong).toEqual([]);
  });

  it("only validate() takes in the list of every component's schema", () => {
    const readers = files(SRC).filter((file) => uses(file).includes("core/schemas.gen.ts")).map((file) => relative(SRC, file).replaceAll("\\", "/"));
    expect(readers).toEqual(["core/validate.ts"]);
  });
});
