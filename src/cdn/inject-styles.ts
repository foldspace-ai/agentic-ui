// AgenticUI.injectStyles({ nonce }) for pages that can't add the <link> (a strict style-src with a nonce).
// Adds the library CSS once, as one <style> in <head>; nothing happens unless it's called.
import { addStylesheet, type StylesheetOptions } from "../core/stylesheet.ts";

export type InjectStylesOptions = StylesheetOptions;

export function createInjectStyles(css: string): (options?: InjectStylesOptions) => void {
  return (options) => {
    if (typeof document !== "undefined") addStylesheet(document, css, options);
  };
}
