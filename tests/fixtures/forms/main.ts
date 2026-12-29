// Every component in every form an app can use it in: window.show(form, component, props, host) puts one on the page.
// The components come from the library's own list (the tags), so a new one is in here without a change.
// Bundled against React 18 and React 19; imports the built package, like an app.
import * as React from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server.browser";
import * as js from "../../../dist/index.js";
import * as inline from "../../../dist/inline.js";
import { components } from "../../../dist/elements.js";
import * as react from "../../../dist/react.js";
import { fixtures } from "../../../dist/testing.js";

type Any = any;
const e = React.createElement;
const still = { motion: "none" } as const;
/** A component of a module by its name ("OnboardingCanvas.Card" is the canvas's card). */
const of = (m: Any, name: string) => name.split(".").reduce((x, key) => x[key], m);
const box = document.getElementById("box")!;
const div = (cls = "") => { const d = document.createElement("div"); d.className = cls; return box.appendChild(d); };

const mount = (m: Any, cls = "") => (name: string, props: Any) => { const h = of(m, name).mount(div(cls), props); return () => h.destroy(); };
const tag = (cls = "") => (name: string, props: Any) => {
  const el = document.createElement(components.find((c: Any) => c.name === name)!.tag);
  el.className = cls;
  Object.assign(el, props);
  box.append(el);
  return () => el.remove();
};
const inReact = (wrap: (el: Any) => Any = (x) => x) => (name: string, props: Any) => {
  const root = createRoot(div());
  root.render(wrap(e(of(react, name), props)));
  return () => root.unmount();
};
/** Functions can't come from the test: "fn" stands for one. */
const real = (v: Any): Any => (v === "fn" ? () => {} : v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, real(x)])) : v);
const propsOf = (name: string, props: Any) => ({ ...(fixtures as Any)[name.split(".")[0]!].default, locale: "en-US", theme: still, ...real(props) });
/** A server page: the server's HTML in the page (with its frame of the component), then hydrated. */
const hydrated = (name: string, props: Any) => {
  const el = e(React.StrictMode, null, e(of(react, name), props)), host = div();
  host.innerHTML = renderToString(el);
  const root = hydrateRoot(host, el);
  return () => root.unmount();
};

const forms: Record<string, (name: string, props: Any) => () => void> = {
  "JS mount": mount(js),
  "JS mount in a display: contents host": mount(js, "contents"),
  "inline (styles in the script)": mount(inline),
  "tag": tag(),
  "tag with display: contents": tag("contents"),
  "React": inReact(),
  "React in StrictMode": inReact((x) => e(React.StrictMode, null, x)),
  "React in a ThemeProvider": inReact((x) => e(react.ThemeProvider, { theme: still }, x)),
  "React on a server page": hydrated,
};

/** What an error tracker on the page would log. */
const errors: string[] = [];
addEventListener("error", (ev) => errors.push(ev.message));

let remove: (() => void) | undefined;
/** How many times a component changed its size since show() (after its first drawing). */
let switches = 0;
const count = (list: MutationRecord[]) => { switches += list.filter((m) => m.oldValue !== null).length; };
const watch = new MutationObserver(count);
watch.observe(box, { subtree: true, attributeFilter: ["data-size"], attributeOldValue: true });
Object.assign(window, {
  reactVersion: React.version, forms: Object.keys(forms), components: components.map((c: Any) => c.name),
  show(form: string, name: string, props: Any = {}) {
    remove?.();
    box.replaceChildren();
    watch.takeRecords();
    switches = 0;
    remove = forms[form]!(name, propsOf(name, props));
  },
  errors,
  /** The component is there, then two frames: it has heard of its width. */
  async settled() {
    const frame = () => new Promise((r) => requestAnimationFrame(r));
    while (!box.querySelector(".aui")) await frame();
    await frame();
    await frame();
    await new Promise((r) => setTimeout(r, 0));
  },
  switches: () => { count(watch.takeRecords()); return switches; },
  /** The server's HTML alone, before any script runs. */
  serverFrame(name: string, props: Any = {}) {
    remove?.();
    remove = undefined;
    box.replaceChildren();
    div().innerHTML = renderToString(e(of(react, name), propsOf(name, props)));
  },
  /** What a reader would see move: the height, the title, the badges and every button, from the top of the card or page. Not rounded: the rule is 1 px. */
  places(more = "") {
    // At rest: the entrance starts 4px down (the server doesn't know the theme's motion).
    for (const a of document.getAnimations()) if ((a as CSSAnimation).animationName === "aui-in") a.finish();
    const root = box.querySelector<HTMLElement>(".aui")!, seen = [...root.children].filter((el) => el.getClientRects().length);
    const at = seen[0]!.getBoundingClientRect(); // not the root: the skeleton may still be sliding in
    const parts = [...root.querySelectorAll(".aui-btn, h2, h3, [role=switch], .aui-input, .aui-badge, .aui-empty__art, .aui-empty__title" + more)].filter((el) => el.getClientRects().length);
    return { shown: seen.length, height: at.height, parts: parts.map((el) => { const r = el.getBoundingClientRect(); return [(/aui-[a-z-]+__\w+/.exec(el.className) ?? /aui-(bone|btn|toggle)/.exec(el.className))?.[0] ?? el.tagName, r.x - at.x, r.y - at.y, r.width, r.height]; }) };
  },
  /** The component as drawn: its size, and every part with its place and size in the component. */
  look() {
    const root = box.querySelector<HTMLElement>(".aui:not(.aui-ssr)");
    if (!root) return null;
    const at = root.getBoundingClientRect(), n = (x: number) => Math.round(x);
    return {
      size: root.dataset.size, width: n(at.width),
      parts: [...root.querySelectorAll("*")].filter((el) => !el.closest("svg")).map((el) => { const r = el.getBoundingClientRect(); return `${el.getAttribute("class") ?? el.tagName} ${n(r.x - at.x)},${n(r.y - at.y)} ${n(r.width)}x${n(r.height)}`; }),
    };
  },
  ready: true,
});
