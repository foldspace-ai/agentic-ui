// AgenticUI.injectStyles({ nonce }) of the classic CDN build: for pages that can't add the <link>.
// Injects the library CSS once, with the page's nonce; nothing happens unless it's called.
import { describe, expect, it } from "vitest";
import { createInjectStyles } from "../../src/cdn/inject-styles.ts";

const CSS = "@layer agentic-ui { .aui { color: red; } }";
const styles = () => [...document.querySelectorAll("style[data-agentic-ui]")] as HTMLStyleElement[];

describe("injectStyles", () => {
  it("does nothing until called", () => {
    createInjectStyles(CSS);
    expect(styles()).toEqual([]);
  });

  it("adds one <style> with the nonce and the library CSS", () => {
    createInjectStyles(CSS)({ nonce: "abc123" });
    const [style, ...rest] = styles();
    expect(rest).toEqual([]);
    expect(style!.parentNode).toBe(document.head);
    expect(style!.textContent).toBe(CSS);
    expect(style!.nonce || style!.getAttribute("nonce")).toBe("abc123");
  });

  it("injects once, even when called again or by a second copy of the library", () => {
    const inject = createInjectStyles(CSS);
    inject({ nonce: "n" });
    inject({ nonce: "n" });
    createInjectStyles(CSS)({ nonce: "n" });
    expect(styles()).toHaveLength(1);
  });

  it("works without a nonce (pages whose CSP allows inline styles)", () => {
    createInjectStyles(CSS)();
    expect(styles()).toHaveLength(1);
    expect(styles()[0]!.hasAttribute("nonce")).toBe(false);
  });
});
