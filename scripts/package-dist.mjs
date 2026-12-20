// Makes dist/ the npm package (the last step of `npm run build`). The repo root is private: it is never published.
//   dist/package.json  from the root one: the same name and metadata, the release version (scripts/version.mjs), exports and files relative to dist/,
//                      nothing for development (scripts, devDependencies, private)
//   dist/README.md, dist/LICENSE, dist/CHANGELOG.md (once there is one)  copied from the root
//   dist/AGENTS.md     already there: gen-docs writes the consumer one (how to use the package). The root AGENTS.md is
//                      the contributor one (how to change the repo) and never ships.
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { releaseVersion } from "./version.mjs";

const KEEP = ["name", "version", "description", "keywords", "license", "author", "homepage", "bugs", "repository", "type", "engines",
  "main", "module", "types", "exports", "customElements", "sideEffects", "dependencies", "peerDependencies", "peerDependenciesMeta"];

/** "./dist/x" → "./x", "dist/x" → "x"; anything else as is. */
const strip = (v) => (typeof v === "string" ? v.replace(/^(\.\/)?dist\//, "$1") : v);
const deep = (v) => (typeof v === "string" ? strip(v) : Array.isArray(v) ? v.map(deep) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deep(x)])) : v);

/** The published package.json, from the root one. */
export function distManifest(root) {
  const out = {};
  for (const k of KEEP) if (root[k] !== undefined) out[k] = k === "exports" || k === "sideEffects" || ["main", "module", "types", "customElements"].includes(k) ? deep(root[k]) : root[k];
  out.publishConfig = { access: "public" };
  return out;
}

export function packageDist(dir = "dist") {
  if (!existsSync(`${dir}/AGENTS.md`)) throw new Error(`package-dist: ${dir}/AGENTS.md is missing (gen-docs writes it).`);
  const root = { ...JSON.parse(readFileSync("package.json", "utf8")), version: releaseVersion() };
  writeFileSync(`${dir}/package.json`, JSON.stringify(distManifest(root), null, 2) + "\n");
  for (const f of ["README.md", "LICENSE", "CHANGELOG.md"]) if (existsSync(f)) copyFileSync(f, `${dir}/${f}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  packageDist();
  console.log("dist/ is the package: package.json, README.md, LICENSE, AGENTS.md");
}
