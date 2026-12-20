// Builds the agent framework examples the way their pages say (docs/agents/): `next build` where the page lays out a
// Next.js app (it type-checks too), `node build.mjs` for the MCP Apps views. No network, no key: building calls no model.
// Next's output (.next, hundreds of megabytes) is deleted after each build, pass or fail: only the result matters.
//   node scripts/build-examples.mjs             every example
//   node scripts/build-examples.mjs --webpack   the Next.js ones with webpack, which also checks what a route file exports
import { execFileSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";

const env = { ...process.env, NEXT_TELEMETRY_DISABLED: "1", COPILOTKIT_TELEMETRY_DISABLED: "true", DO_NOT_TRACK: "1" };
const webpack = process.argv.includes("--webpack");

for (const stack of ["ai-sdk", "copilotkit", "assistant-ui"]) {
  const cwd = `examples/${stack}`;
  const next = "node_modules/next/dist/bin/next";
  if (!existsSync(`${cwd}/${next}`)) throw new Error(`${cwd}: run npm run fixtures first`);
  console.log(`examples/${stack}: next build`);
  try {
    execFileSync(process.execPath, [next, "build", ...(webpack ? ["--webpack"] : [])], { cwd, env, stdio: "inherit" });
  } finally {
    rmSync(`${cwd}/.next`, { recursive: true, force: true });
  }
}
execFileSync(process.execPath, ["build.mjs"], { cwd: "examples/mcp-apps", env, stdio: "inherit" });
