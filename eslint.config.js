import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist/", "site/dist/", "node_modules/", "examples/*/.next/", "examples/*/next-env.d.ts", "tests/fixtures/.build/", "test-results/", "playwright-report/", "screenshots/"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { window: "readonly", document: "readonly", console: "readonly", process: "readonly", globalThis: "readonly" } },
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "no-undef": "off",
    },
  },
  {
    // The library never parses HTML from strings: no innerHTML / outerHTML / insertAdjacentHTML / document.write.
    files: ["src/**/*.ts"],
    rules: {
      "no-restricted-properties": ["error",
        { property: "innerHTML", message: "No innerHTML, ever. Build nodes with h()." },
        { property: "outerHTML", message: "No outerHTML. Build nodes with h()." },
        { property: "insertAdjacentHTML", message: "No HTML strings. Build nodes with h()." },
        { object: "document", property: "write", message: "No document.write." },
      ],
      "no-restricted-syntax": ["error",
        { selector: "CallExpression[callee.property.name='setAttribute'][arguments.0.value='style']", message: "No style attributes (strict CSP). Use the CSSOM (el.style.setProperty)." },
      ],
    },
  },
);
