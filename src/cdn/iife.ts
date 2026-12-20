// cdn/agentic-ui.js: a classic script. Registers the <aui-…> elements and adds window.AgenticUI, nothing else.
// Loaded twice: the first copy's window.AgenticUI is kept and the elements are skipped with one warning.
import css from "agentic-ui:css";
import * as esm from "./esm.ts";
import { createInjectStyles } from "./inject-styles.ts";

// The bundler builds the `esm` namespace with for…in, so on a page that added enumerable members to Object.prototype
// it also holds those, as getters that run the page's functions (one that copies `this` recurses forever). Copy only
// our own exports: none of them is an Object.prototype member.
const api: Record<string, unknown> = {};
for (const key of Object.keys(esm)) if (!(key in Object.prototype)) api[key] = (esm as Record<string, unknown>)[key];
api.injectStyles = createInjectStyles(css);
const g = globalThis as { AgenticUI?: unknown };
if (!g.AgenticUI) g.AgenticUI = api;
