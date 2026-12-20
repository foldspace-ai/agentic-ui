// Development warnings. Every call site is written as
//
//   if (DEV) if (process.env.NODE_ENV !== "production") …
//
// word for word, never behind a function.
// - The inner test is for production: an app's bundler replaces process.env.NODE_ENV, folds the test to false and drops
//   the development code (and the schema checker it imports). It has its own `if` because Rollup doesn't fold
//   `DEV && false`.
// - DEV is for a page with no bundler: nothing replaced process.env there, so reading it throws, DEV is false and the
//   inner test never runs.
// Don't ask for `typeof process`: bundlers leave it alone and a browser has no `process`, so the warnings would be off in
// Vite, webpack and esbuild.
// The CDN files have no bundler after them: there globalThis.AUI_DEV = true (set before the script) turns them on
// (see src/cdn/env.ts).

declare const process: { env: Record<string, string | undefined> };

let dev = false;
try { dev = process.env.NODE_ENV !== "production"; } catch { /* no bundler and no process: the checks are off */ }
export const DEV = dev;

export function warn(message: string): void {
  console.warn(`[agentic-ui] ${message}`);
}
