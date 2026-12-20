// Uploads dist/cdn/ for this exact version to our CDN (the release workflow runs it after npm publish, only when the
// CDN_UPLOAD_TOKEN secret is set). The files and their integrity hashes are the ones dist/components.json names.
// Not wired yet: our own CDN comes later. Until then this lists what it would upload and stops with an error,
// so setting the secret early can't look like a successful upload. Wiring it: replace upload() below.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** What goes where: the CDN path for each file of this version (the npm layout: <name>@<version>/cdn/<file>). */
export function plan(json) {
  return Object.keys(json.cdn.files).map((file) => ({ file: join("dist/cdn", file), path: `${json.package}@${json.version}/cdn/${file}`, integrity: json.cdn.integrity[file] }));
}

function upload() {
  throw new Error("cdn-upload: Uploading to our own CDN is not part of this release yet. Nothing was uploaded; npm has the release, and the public CDN serves it from there.");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const json = JSON.parse(readFileSync("dist/components.json", "utf8"));
  for (const x of plan(json)) console.log(`${x.file} → ${x.path} (${x.integrity})`);
  if (!process.env.CDN_UPLOAD_TOKEN) {
    console.error("cdn-upload: CDN_UPLOAD_TOKEN is not set. Nothing was uploaded.");
    process.exit(1);
  }
  try {
    upload();
  } catch (e) {
    console.error(String(e.message ?? e));
    process.exit(1);
  }
}
