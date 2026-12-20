// node build.mjs: one self-contained HTML file per card. The host's sandbox loads nothing from other origins by default.
import { build } from "esbuild";
import { mkdirSync, writeFileSync } from "node:fs";

mkdirSync("dist", { recursive: true });
for (const view of ["pipeline", "seats"]) {
  const { outputFiles: [js] } = await build({ entryPoints: [`${view}.ts`], bundle: true, minify: true, format: "esm", write: false });
  writeFileSync(`dist/${view}.html`, `<!doctype html><meta charset="utf-8"><body></body><script type="module">${js.text}</script>`);
}
