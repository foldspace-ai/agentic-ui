// A tiny static server for the e2e fixtures: serves the repo root (dist/, tests/fixtures/, site/dist/) on PORT.
//   node tests/e2e/server.mjs [folder] [port]    another folder: `npm run site:serve` shows the built site this way
// dist/cdn/ has CORS on, as a CDN does: a sandboxed frame (an opaque origin) can import a module from it.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";

const [folder = ".", otherPort = "4417"] = process.argv.slice(2);
const root = resolve(folder);
const port = Number(process.env.PORT ?? otherPort);
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".md": "text/markdown; charset=utf-8", ".txt": "text/plain; charset=utf-8", ".svg": "image/svg+xml", ".map": "application/json" };

createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  let path = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, "");
  if (path.endsWith("/")) path += "index.html";
  try {
    const body = await readFile(join(root, path));
    res.writeHead(200, { "content-type": types[extname(path)] ?? "application/octet-stream", "cache-control": "no-store", ...(path.startsWith("/dist/cdn/") ? { "access-control-allow-origin": "*" } : {}) });
    res.end(body);
  } catch {
    res.writeHead(404, { "content-type": "text/plain" });
    res.end("not found");
  }
}).listen(port, "127.0.0.1", () => console.log(`${folder === "." ? "fixtures" : folder} on http://127.0.0.1:${port}`));
