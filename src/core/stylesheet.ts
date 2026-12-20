// Adds the library's stylesheet, as text, to a document or a shadow root, for places that can't load the CSS file.
// The marker is shared by every way in (AgenticUI.injectStyles, ./inline), so together they never add it twice.

/** On the <style> element the library adds. */
const MARK = "data-agentic-ui";

export interface StylesheetOptions {
  /** The page's CSP nonce, copied to the <style> element. */
  nonce?: string;
}

/**
 * Once per root node, also when a second copy of the library does it. A style that a CSP refused (a <style> in the page
 * with no sheet: it had no nonce, or a wrong one) is replaced as soon as a caller brings another nonce.
 */
export function addStylesheet(root: Document | ShadowRoot, css: string, options: StylesheetOptions = {}): void {
  const there = root.querySelector<HTMLStyleElement>(`style[${MARK}]`);
  if (there && (there.sheet || !options.nonce || there.nonce === options.nonce)) return;
  there?.remove();
  const doc = root.nodeType === 9 ? (root as Document) : root.ownerDocument!;
  const style = doc.createElement("style");
  style.setAttribute(MARK, "");
  if (options.nonce) style.nonce = options.nonce;
  style.textContent = css;
  if (root === doc) doc.head.append(style);
  else root.prepend(style);
}
