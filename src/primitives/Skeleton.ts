// Loading bones, tinted from the text color so they read on any paper.
import { h } from "../core/dom.ts";

const W = [100, 92, 78, 86, 64, 96, 70];

/** One bone; i staggers the shimmer. */
export function bone(width = "100%", height = "10px", { cls = "", i = 0 }: { cls?: string; i?: number } = {}): HTMLElement {
  return h("span", { class: ["aui-bone", cls], style: { width, height, "--aui-delay": `${i * 90}ms` } });
}
/** Lines of text. */
export function skeletonLines(count = 3): HTMLElement {
  return h("div", { class: "aui-sk-lines" }, Array.from({ length: count }, (_, i) => bone(`${i === count - 1 && count > 1 ? 58 : W[i % W.length]}%`, "10px", { i })));
}
/** List rows: avatar, two lines, a value. */
export function skeletonRows(count = 4, { avatar = true, value = true }: { avatar?: boolean; value?: boolean } = {}): HTMLElement {
  return h("div", { class: "aui-sk-rows" }, Array.from({ length: count }, (_, i) =>
    h("div", { class: "aui-sk-row" },
      avatar && bone("28px", "28px", { cls: "aui-bone--round", i }),
      h("div", { class: "aui-sk-stack" }, bone(`${W[i % W.length]! * 0.6}%`, "10px", { i }), bone(`${W[(i + 3) % W.length]! * 0.38}%`, "8px", { i })),
      value && bone("56px", "12px", { i }))));
}
/** KPI-style tiles. */
export function skeletonTiles(count = 4): HTMLElement {
  return h("div", { class: "aui-sk-tiles" }, Array.from({ length: count }, (_, i) =>
    h("div", { class: "aui-sk-tile" }, bone("55%", "9px", { i }), bone("72%", "22px", { i }), bone("40%", "14px", { i }), bone("100%", "24px", { i }))));
}
/** Form fields: label + input. */
export function skeletonFields(count = 3): HTMLElement {
  return h("div", { class: "aui-sk-fields" }, Array.from({ length: count }, (_, i) =>
    h("div", { class: "aui-sk-stack" }, bone(`${24 + (i % 3) * 8}%`, "9px", { i }), bone("100%", "36px", { cls: "aui-bone--box", i }))));
}
/** A row of buttons at the end. */
export function skeletonActions(count = 2): HTMLElement {
  return h("div", { class: "aui-sk-actions" }, Array.from({ length: count }, (_, i) => bone(i === count - 1 ? "96px" : "72px", "34px", { cls: "aui-bone--box", i: i + 4 })));
}

export const Skeleton = { bone, lines: skeletonLines, rows: skeletonRows, tiles: skeletonTiles, fields: skeletonFields, actions: skeletonActions };
