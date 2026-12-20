// h(), safeUrl and patch(): the DOM layer every component draws with (safe URLs, text as text, and what an update keeps).
import { describe, expect, it, vi } from "vitest";
import { h, patch, safeUrl } from "../../src/core/dom.ts";
import { click } from "./helpers.ts";

describe("patch() and buttons", () => {
  it("a button is kept for the same button (its classes), with the focus and the newest handler; another one is a new node", () => {
    const el = document.body.appendChild(document.createElement("div"));
    const calls: string[] = [];
    const button = (cls: string, text: string) => h("button", { class: cls, onclick: () => calls.push(text) }, text);
    patch(el, button("retry", "Try again"));
    const first = el.querySelector("button")!;
    first.focus();
    patch(el, button("retry", "Once more"));
    expect(el.querySelector("button")).toBe(first);
    expect(document.activeElement).toBe(first);
    click(first);
    patch(el, button("cancel", "Cancel"));
    expect(el.querySelector("button")).not.toBe(first);
    expect(document.activeElement).toBe(document.body);
    click(first); // the old node does its old job at most, never the new button's
    click(el.querySelector("button"));
    expect(calls).toEqual(["Once more", "Once more", "Cancel"]);
  });
});

describe("h()", () => {
  it("shows text as text: <script> in a string never becomes an element", () => {
    const el = h("p", { class: "x" }, "<script>alert(1)</script>", 3, null, false, ["a", "b"]);
    expect(el.textContent).toBe("<script>alert(1)</script>3ab");
    expect(el.querySelector("script")).toBeNull();
    expect(el.className).toBe("x");
  });

  it("drops unsafe URLs and keeps safe ones", () => {
    expect(h("a", { href: "javascript:alert(1)" }).hasAttribute("href")).toBe(false);
    expect(h("a", { href: " JaVa\tscript:alert(1)" }).hasAttribute("href")).toBe(false);
    expect(h("a", { href: "https://example.com/x" }).getAttribute("href")).toBe("https://example.com/x");
    expect(h("a", { href: "/reports/1" }).getAttribute("href")).toBe("/reports/1");
    expect(h("img", { src: "data:image/png;base64,AAAA" }).hasAttribute("src")).toBe(false);
    expect(safeUrl("mailto:a@b.co")).toBe("mailto:a@b.co");
    expect(safeUrl("vbscript:x")).toBeNull();
  });

  // That it never goes through a style attribute is proven where it matters: the strict-CSP page (tests/e2e/csp.spec.ts)
  // and the lint rule that forbids setAttribute("style", …) in src/.
  it("sets styles through the CSSOM, from an object or a string", () => {
    const el = h("div", { style: { width: "10px", "--aui-d": "90ms", marginInlineStart: "4px" } });
    expect(el.style.width).toBe("10px");
    expect(el.style.getPropertyValue("--aui-d")).toBe("90ms");
    expect(el.style.getPropertyValue("margin-inline-start")).toBe("4px");
    const s = h("div", { style: "height: 3px; --x: 1" });
    expect(s.style.height).toBe("3px");
    expect(s.style.getPropertyValue("--x")).toBe("1");
  });

  it("wires on<event> handlers, boolean and aria attributes, and SVG in the SVG namespace", () => {
    const fn = vi.fn();
    const b = h("button", { onclick: fn, disabled: false, "aria-pressed": "true", hidden: true });
    click(b);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(b.hasAttribute("disabled")).toBe(false);
    expect(b.getAttribute("aria-pressed")).toBe("true");
    expect(b.hasAttribute("hidden")).toBe(true);
    expect(h("svg").namespaceURI).toBe("http://www.w3.org/2000/svg");
  });
});

describe("patch()", () => {
  it("keeps nodes matched by key, so focus and scroll stay; updates text and attributes; removes the rest", () => {
    const root = document.createElement("div");
    document.body.append(root);
    const list = (ids: string[], label: string) => h("ul", { class: "list" },
      ids.map((id) => h("li", { key: id, "data-id": id }, h("button", { type: "button" }, `${label} ${id}`))));
    patch(root, list(["a", "b", "c"], "v1"));
    const ul = root.querySelector("ul")!;
    const b = root.querySelector<HTMLElement>('[data-id="b"]')!;
    const bButton = b.querySelector("button")!;
    bButton.focus();
    ul.scrollTop = 5;
    patch(root, list(["c", "b", "d"], "v2"));
    expect(root.querySelector("ul")).toBe(ul);
    expect(root.querySelector('[data-id="b"]')).toBe(b);
    expect(document.activeElement).toBe(bButton);
    expect(bButton.textContent).toBe("v2 b");
    expect([...ul.children].map((li) => li.getAttribute("data-id"))).toEqual(["c", "b", "d"]);
    expect(root.querySelector('[data-id="a"]')).toBeNull();
  });

  it("the kept node runs the newest handler, not the first one", () => {
    const root = document.createElement("div");
    const first = vi.fn();
    const second = vi.fn();
    patch(root, h("button", { onclick: first }, "go"));
    const btn = root.querySelector("button")!;
    patch(root, h("button", { onclick: second }, "go"));
    expect(root.querySelector("button")).toBe(btn);
    click(btn);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("replaces a node whose tag changed and drops attributes that are gone", () => {
    const root = document.createElement("div");
    patch(root, h("p", { "data-x": "1", class: "a" }, "hi"));
    patch(root, h("p", { class: "b" }, "hi"));
    expect(root.firstElementChild!.hasAttribute("data-x")).toBe(false);
    expect(root.firstElementChild!.className).toBe("b");
    patch(root, h("span", {}, "hi"));
    expect(root.firstElementChild!.tagName).toBe("SPAN");
  });
});
