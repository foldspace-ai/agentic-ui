import { h } from "../core/dom.ts";

/** Up to two initials from a name: "Dana Ortiz" -> "DO", "7-Eleven" -> "7E". */
export function initials(name: string): string {
  const parts = String(name ?? "").trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1]![0] : /[\p{L}\p{Nd}]/u.exec(parts[0]?.slice(1) ?? "")?.[0] ?? "")).toUpperCase();
}

/** An avatar: the image when it loads, the initials otherwise. Decorative: the name is shown next to it. */
export function Avatar({ name, url, size = 32, shape = "circle" }: { name: string; url?: string; size?: number; shape?: "circle" | "square" }): HTMLElement {
  const el = h("span", {
    class: ["aui-avatar", `aui-avatar--${shape}`], "aria-hidden": "true",
    style: { width: `${size}px`, height: `${size}px`, fontSize: `${Math.round(size * 0.38)}px` },
  }, initials(name));
  if (url) {
    const img = h<HTMLImageElement>("img", { src: url, alt: "", onerror: (e: Event) => (e.currentTarget as Element).remove() });
    if (img.hasAttribute("src")) el.append(img);
  }
  return el;
}
