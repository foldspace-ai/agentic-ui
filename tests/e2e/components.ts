// The library's own list of components, for the tests that run on every one of them: a folder in src/components is a
// component, and a canvas (docs/which-one.json) also has its Card. A new component is in every such test without a change.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "../..");
const pascal = (dir: string) => dir.split("-").map((w) => w[0]!.toUpperCase() + w.slice(1)).join("");
const patterns = JSON.parse(readFileSync(join(ROOT, "docs/which-one.json"), "utf8")).patterns as { name: string; surface: string }[];

export const COMPONENTS: string[] = readdirSync(join(ROOT, "src/components"))
  .filter((dir) => existsSync(join(ROOT, "src/components", dir, "index.ts")))
  .map(pascal)
  .sort()
  .flatMap((name) => (patterns.find((p) => p.name === name)?.surface === "canvas" ? [name, `${name}.Card`] : [name]));
