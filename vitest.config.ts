import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  test: {
    projects: [
      {
        // The whole stylesheet as text is the build's; here a short stand-in.
        resolve: { alias: { "agentic-ui:css": r("./tests/unit/fakes/library-css.ts") } },
        test: {
          name: "unit",
          environment: "happy-dom",
          include: ["tests/unit/**/*.test.ts"],
          setupFiles: ["tests/unit/setup.ts"],
        },
      },
      {
        // The React wrapper against React 18 (react@19 is the default install).
        resolve: {
          alias: [
            { find: /^react$/, replacement: r("./tests/fixtures/react18/node_modules/react/index.js") },
            { find: /^react-dom\/client$/, replacement: r("./tests/fixtures/react18/node_modules/react-dom/client.js") },
            { find: /^react-dom\/server$/, replacement: r("./tests/fixtures/react18/node_modules/react-dom/server.node.js") },
            { find: /^react-dom$/, replacement: r("./tests/fixtures/react18/node_modules/react-dom/index.js") },
          ],
        },
        test: {
          name: "react18",
          environment: "happy-dom",
          include: ["tests/unit/react.test.ts", "tests/unit/react-ssr.test.ts", "tests/unit/react-components.test.ts", "tests/unit/react-removed-props.test.ts"],
          setupFiles: ["tests/unit/setup.ts"],
          env: { REACT_VERSION: "18" },
        },
      },
    ],
  },
});
