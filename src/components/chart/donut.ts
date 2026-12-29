// The donut: a ring of slices with the largest one's share in the middle, and a list of them. A slice in the list (or the
// ring) can be picked; under the pointer, a finger or in focus it shows in the middle, with its numbers beside it.
import { control } from "../../core/control.ts";
import { h, patch, type Child } from "../../core/dom.ts";
import type { NumberFormat, RenderContext } from "../../core/types.ts";
import { amount, numbersTable, type Series } from "../../primitives/plot.ts";

/** The most slices drawn; with more, the last one is the sum of the rest. */
const MAX = 5;
/** The picked slice, by the component's root: it outlives a redraw. */
const picks = new WeakMap<object, string>();

export interface Donut {
  box: HTMLElement;
  table: HTMLElement | null;
  /** After the patch: the drawing follows the pointer and the keys from here. Returns the cleanup. */
  live(): () => void;
}

export function donut(ctx: RenderContext<any, any, any>, d: { title: string; labels: string[]; series?: Series; format?: NumberFormat }): Donut {
  const { label, part, format } = ctx;
  const f = (v: number) => format.number(v, d.format);
  const all = d.labels.map((name, i) => ({ name, value: Math.max(0, d.series?.values[i] ?? 0), missing: d.series?.values[i] == null }));
  const total = all.reduce((a, s) => a + s.value, 0);
  const share = (v: number) => format.number(total ? Math.round((v / total) * 100) : 0, { style: "percent", digits: 0 });
  if (!total) {
    const said = d.title ? label("saidNoData", { title: d.title }) : label("noData");
    return { box: h("div", { class: part("donut"), role: "img", "aria-label": said }, h("p", { class: "aui-plot__none" }, label("noData"))), table: null, live: () => () => {} };
  }

  let slices: { name: string; value: number }[] = all.filter((s) => s.value > 0);
  if (slices.length > MAX) slices = [...slices.slice(0, MAX - 1), { name: label("other"), value: slices.slice(MAX - 1).reduce((a, s) => a + s.value, 0) }];
  const lead = slices.reduce((best, s) => (s.value > best.value ? s : best));
  const picked = () => slices.findIndex((s) => s.name === picks.get(ctx.root));
  const gap = slices.length > 1 ? 1.2 : 0;
  let over = -1;
  let box: HTMLElement | null = null;

  /** The readout goes on the outer side of its slice (above, or under in the lower half), so the number in the middle can be read. Inside the card. */
  const place = () => {
    const tip = box?.querySelector<HTMLElement>(".aui-plot__tip"), ring = box?.querySelector<HTMLElement>(".aui-chart__ring");
    if (!tip || !ring) return;
    const before = slices.slice(0, over).reduce((a, s) => a + s.value, 0), turn = ((before + slices[over]!.value / 2) / total) * 2 * Math.PI, d = ring.offsetWidth;
    const x = ring.offsetLeft + d * (0.5 + 0.42 * Math.sin(turn)), y = ring.offsetTop + d * (0.5 - 0.42 * Math.cos(turn));
    tip.style.left = `${Math.round(Math.max(0, Math.min(box!.clientWidth - tip.offsetWidth, x - tip.offsetWidth / 2)))}px`;
    tip.style.top = `${Math.round(Math.cos(turn) >= 0 ? y - tip.offsetHeight - 14 : Math.min(y + 14, box!.clientHeight - tip.offsetHeight + 12))}px`;
  };
  const paint = () => {
    if (!box) return;
    patch(box, ...inside());
    place();
  };
  const show = (i: number) => {
    if (i === over) return;
    over = i;
    paint();
  };
  const hover = (i: number) => () => show(i);
  /** A finger that lifts leaves the readout; a tap elsewhere puts it away. */
  const leave = (e: Event) => { if ((e as PointerEvent).pointerType !== "touch") show(-1); };
  const escape = (e: Event) => {
    if ((e as KeyboardEvent).key !== "Escape" || over < 0) return;
    e.preventDefault();
    e.stopPropagation(); // only the readout goes, not what the chart is in
    show(-1);
  };
  const press = (i: number) => () => {
    if (picked() === i) {
      picks.delete(ctx.root);
      over = -1;
    } else picks.set(ctx.root, slices[i]!.name);
    paint();
  };
  function inside(): Child[] {
    const pick = picked(), on = over >= 0 ? over : pick, mid = slices[on] ?? lead;
    const said = label("saidDonut", { kind: label("donutChart"), title: d.title, slices: all.map((s) => (s.missing ? `${s.name} \u2013` : label("saidSlice", { name: s.name, percent: share(s.value), value: f(s.value) }))).join(", ") });
    let start = 0;
    return [
      h("div", { class: part("ring"), role: "img", "aria-label": said, "data-on": on >= 0 },
        h("svg", { class: "aui-chart__arcs", viewBox: "0 0 100 100", "aria-hidden": "true", focusable: "false" },
          h("circle", { class: "aui-chart__track", cx: 50, cy: 50, r: 42 }),
          slices.map((s, i) => {
            const size = (s.value / total) * 100, length = Math.max(0.4, size - gap), from = start + gap / 2;
            start += size;
            return h("circle", {
              key: i, class: ["aui-chart__arc", `aui-plot--s${i}`, i === on && "aui-chart__arc--on"], cx: 50, cy: 50, r: 42, pathLength: 100,
              "stroke-dasharray": `${length.toFixed(2)} ${(100 - length).toFixed(2)}`, "stroke-dashoffset": (-from).toFixed(2), style: { "--i": i },
              onpointerenter: hover(i), onpointerleave: leave, onclick: press(i),
            });
          })),
        h("div", { class: "aui-chart__center", "aria-hidden": "true" }, h("b", { class: "aui-num" }, share(mid.value)), h("span", { title: mid.name }, mid.name))),
      h("div", { class: part("slices"), role: "group", "aria-label": label("slices"), "data-on": on >= 0 },
        slices.map((s, i) => h("button", {
          ...control("input", "slice", i), key: i, type: "button", class: part("slice"), "aria-pressed": String(i === pick), "data-on": i === on, title: s.name,
          onpointerenter: hover(i), onpointerleave: leave, onfocus: hover(i), onblur: hover(-1), onkeydown: escape, onclick: press(i),
        },
          h("span", { class: `aui-chart__dot aui-plot--s${i}`, "aria-hidden": "true" }),
          h("span", { class: "aui-chart__name" }, s.name),
          h("span", { class: "aui-chart__share aui-num" }, share(s.value)),
          h("span", { class: "aui-chart__amount aui-num" }, f(s.value))))),
      over >= 0 && h("div", { key: "tip", class: "aui-plot__tip", "aria-hidden": "true" },
        h("strong", {}, slices[over]!.name),
        h("span", { class: "aui-plot__row" }, h("span", { class: `aui-chart__dot aui-plot--s${over}` }), h("span", { class: "aui-num" }, share(slices[over]!.value)), h("b", { class: "aui-num" }, f(slices[over]!.value)))),
    ];
  }

  return {
    box: h("div", { class: part("donut") }, inside()),
    table: numbersTable(d.title, [label("slice"), label("value"), label("share")], all.map((s, i) => [s.name, amount(ctx, d.series!.values[i]!, d.format), s.missing ? "\u2013" : share(s.value)])),
    live() {
      box = ctx.root.querySelector<HTMLElement>(".aui-chart__donut");
      const doc = ctx.root.ownerDocument, away = (e: PointerEvent) => { if (over >= 0 && box && !e.composedPath().includes(box)) show(-1); };
      doc.addEventListener("pointerdown", away);
      return () => doc.removeEventListener("pointerdown", away);
    },
  };
}
