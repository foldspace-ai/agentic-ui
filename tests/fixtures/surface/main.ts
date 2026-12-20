// A test-only component with an expandable step (view state), mounted with size "auto".
// The panel's width is changed by the test; every size switch is counted.
import { defineComponent } from "../../../src/core/define.ts";
import { h, patch } from "../../../src/core/dom.ts";
import type { BaseProps } from "../../../src/core/types.ts";

interface Data { steps: { id: string; title: string; detail: string }[] }
const open = new WeakMap<HTMLElement, Set<string>>();
let renders = 0;

const Steps = defineComponent<Data, never, BaseProps<Data>>({
  name: "SurfaceSteps", tag: "aui-surface-steps", block: "steps", kind: "canvas",
  meta: { title: "", whenToUse: "", whenNotToUse: "", mobile: "variant" },
  parts: ["step"], labels: {}, events: {}, reports: [],
  render(ctx) {
    renders++;
    const expanded = open.get(ctx.root) ?? new Set<string>();
    open.set(ctx.root, expanded);
    const paint = () => patch(ctx.root, h("ul", { class: `list list--${ctx.size}` }, ctx.data.steps.map((s) =>
      h("li", { key: s.id, class: ctx.part("step"), "data-expanded": expanded.has(s.id) || null },
        h("button", { type: "button", onclick: () => { if (!expanded.delete(s.id)) expanded.add(s.id); paint(); } }, s.title),
        expanded.has(s.id) && h("p", { class: "detail" }, s.detail)))));
    paint();
  },
});

const panel = document.getElementById("panel")!;
Steps.mount(panel, { data: { steps: [
  { id: "a", title: "Connect", detail: "Link your CRM." },
  { id: "b", title: "Invite", detail: "Add two teammates." },
  { id: "c", title: "Launch", detail: "Go live." },
] } });

const switches: string[] = [];
const root = panel.querySelector(".aui")!;
new MutationObserver(() => switches.push(root.getAttribute("data-size")!)).observe(root, { attributes: true, attributeFilter: ["data-size"] });
Object.assign(window, {
  switches,
  renders: () => renders,
  setWidth: (px: number) => { panel.style.width = `${px}px`; },
});
