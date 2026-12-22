// cdn/agentic-ui.mjs: everything in one ES module (no bundler needed). Registers the <aui-…> elements on import,
// so a page can use the tags or the same imports as with npm. The styles are their own file, cdn/agentic-ui.css; where
// that can't load, cdn/agentic-ui-inline.mjs (src/cdn/inline.ts).
export * from "../index.ts";
export { defineElements } from "../elements/index.ts";
export { startTesting } from "../testing/start.ts";
