import { h } from "../core/dom.ts";
import { uid } from "../core/ids.ts";

/** A sparkline: line + soft area in the current color. Fewer than 2 finite points draw nothing. */
export function Sparkline(points: number[], { width = 120, height = 32, label, className }: { width?: number; height?: number; label?: string; className?: string } = {}): SVGSVGElement | null {
  const pts = (Array.isArray(points) ? points : []).filter((p) => typeof p === "number" && Number.isFinite(p));
  if (pts.length < 2) return null;
  const min = Math.min(...pts), max = Math.max(...pts);
  const span = max - min || 1;
  const xy = pts.map((p, i) => [(i / (pts.length - 1)) * width, height - 3 - ((p - min) / span) * (height - 6)] as const);
  const line = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const id = uid("aui-spark");
  return h<SVGSVGElement>("svg", { class: ["aui-spark", className], viewBox: `0 0 ${width} ${height}`, preserveAspectRatio: "none", role: "img", "aria-label": label ?? "Trend" },
    h("defs", {}, h("linearGradient", { id, x1: 0, y1: 0, x2: 0, y2: 1 },
      h("stop", { offset: "0%", "stop-color": "currentColor", "stop-opacity": 0.22 }),
      h("stop", { offset: "100%", "stop-color": "currentColor", "stop-opacity": 0 }))),
    h("path", { d: `${line} L${width} ${height} L0 ${height} Z`, fill: `url(#${id})`, stroke: "none" }),
    h("path", { d: line, fill: "none", stroke: "currentColor", "stroke-width": 1.75, "stroke-linecap": "round", "stroke-linejoin": "round", "vector-effect": "non-scaling-stroke" }));
}
