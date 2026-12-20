// The CDN files have no bundler after them, so the build injects these (module-scoped, not globals) in place of what an
// app's bundler would provide: the build maps process.env.NODE_ENV to __aui_node_env (esbuild would otherwise fix it to
// "production" when minifying). Development checks run when globalThis.AUI_DEV is true when the script loads.
export const __aui_node_env = (globalThis as { AUI_DEV?: unknown }).AUI_DEV === true ? "development" : "production";
export const process = { env: { NODE_ENV: __aui_node_env } };
