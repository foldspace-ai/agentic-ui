// @vitest-environment node
// createReporter's headers are checked by the platform's own Headers (happy-dom's accepts anything, Node's follows the
// standard like the browsers do).
import { describe, expect, it } from "vitest";
import { createReporter } from "../../src/reporter/index.ts";

describe("createReporter: headers", () => {
  const options = { endpoint: "https://collect.example.test/e", root: new EventTarget() };

  it("headers the browser refuses throw on create, not silently on every send", () => {
    expect(() => createReporter({ ...options, headers: { "bad name": "x" } })).toThrow(/createReporter: headers/);
    expect(() => createReporter({ ...options, headers: { "x-key": "line\nbreak" } })).toThrow(/createReporter: headers/);
  });

  it("good ones don't", () => {
    expect(() => createReporter({ ...options, headers: { authorization: "Bearer t" } }).stop()).not.toThrow();
  });
});
