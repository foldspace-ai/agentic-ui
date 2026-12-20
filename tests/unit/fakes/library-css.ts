// What `import css from "agentic-ui:css"` gives in the unit tests (vitest.config.ts): a short stand-in for the whole
// stylesheet, which only the build has. The real one is proven in the browser (tests/e2e/inline.spec.ts).
export default "@layer agentic-ui { .aui { color: rgb(1, 2, 3); } }";
