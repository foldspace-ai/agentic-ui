// The theme engine: a Theme becomes --aui-* CSS variables on a scope (an element). No global theme object.
// Precedence comes from CSS inheritance: a component's theme prop (on its root) > the nearest applyTheme / ThemeProvider
// scope > :root. mode "auto" is resolved by the stylesheet (prefers-color-scheme), never by script at render time.

import { DEV, warn } from "./dev.ts";

declare const process: { env: Record<string, string | undefined> };

export type Mode = "light" | "dark" | "auto";
export interface Theme {
  mode?: Mode;
  primary?: string; onPrimary?: string; text?: string; textSecondary?: string;
  background?: string; paper?: string; border?: string; divider?: string;
  success?: string; warning?: string; error?: string;
  /** The exact colors for dark. One that isn't here is worked out from the light one above. */
  dark?: Partial<Record<ColorKey, string>>;
  fontFamily?: string; fontSize?: string | number; radius?: string | number;
  density?: "compact" | "comfortable"; motion?: "auto" | "none";
}

type ColorKey = "primary" | "onPrimary" | "text" | "textSecondary" | "background" | "paper" | "border" | "divider" | "success" | "warning" | "error";

/** Theme key → CSS variable (without the leading --aui-). */
export const COLOR_VARS: Record<ColorKey, string> = {
  primary: "primary", onPrimary: "on-primary", text: "text", textSecondary: "text-2", background: "bg", paper: "paper",
  border: "border", divider: "divider", success: "success", warning: "warning", error: "error",
};
const COLOR_KEYS = /* @__PURE__ */ Object.keys(COLOR_VARS) as ColorKey[];

/** Defaults. LIGHT is mirrored as fallbacks in src/core/base.css (a unit test keeps them equal). */
export const LIGHT: Record<ColorKey, string> = {
  primary: "#1842ef", onPrimary: "#ffffff", text: "#121926", textSecondary: "#5b6676", background: "#f8fafc", paper: "#ffffff",
  border: "#e3e8ef", divider: "#e3e8ef", success: "#2e7d32", warning: "#b45309", error: "#d32f2f",
};
export const DARK: Record<ColorKey, string> = {
  primary: "#1842ef", onPrimary: "#ffffff", text: "#e6e9ef", textSecondary: "#a3adbb", background: "#0b0e13", paper: "#151a21",
  border: "#2e3540", divider: "#262c35", success: "#5cc77a", warning: "#f5a54a", error: "#f6787a",
};
/** The default dark primary as text, a line or a ring: the brand blue is a surface there, too dark to read on the paper. */
export const DARK_PRIMARY_TEXT = "#7992f6";
/** The dark text for a primary too light for white. */
export const INK = "#0b1020";
const NEUTRAL = new Set<ColorKey>(["text", "textSecondary", "background", "paper", "border", "divider"]);

// ---------- color math (hex / rgb() / hsl(); anything else is used as given) ----------

type RGB = [number, number, number];

function parse(color: string): RGB | null {
  const c = color.trim().toLowerCase();
  let m = /^#([0-9a-f]{3,4})$/.exec(c);
  if (m) return [...m[1]!.slice(0, 3)].map((x) => parseInt(x + x, 16)) as RGB;
  m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/.exec(c);
  if (m) return [0, 2, 4].map((i) => parseInt(m![1]!.slice(i, i + 2), 16)) as RGB;
  m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(c);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  m = /^hsla?\(\s*([\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%/.exec(c);
  if (m) return hslToRgb([Number(m[1]) / 360, Number(m[2]) / 100, Number(m[3]) / 100]);
  return null;
}

function rgbToHsl([r, g, b]: RGB): RGB {
  const [x, y, z] = [r / 255, g / 255, b / 255];
  const max = Math.max(x, y, z), min = Math.min(x, y, z);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const hue = max === x ? (y - z) / d + (y < z ? 6 : 0) : max === y ? (z - x) / d + 2 : (x - y) / d + 4;
  return [hue / 6, s, l];
}

function hslToRgb([hue, s, l]: RGB): RGB {
  if (s === 0) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t: number) => {
    const u = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
    return u < 1 / 6 ? p + (q - p) * 6 * u : u < 1 / 2 ? q : u < 2 / 3 ? p + (q - p) * (2 / 3 - u) * 6 : p;
  };
  return [f(hue + 1 / 3) * 255, f(hue) * 255, f(hue - 1 / 3) * 255];
}

const hex = (rgb: RGB) => "#" + rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");

function luminance(rgb: RGB): number {
  const [r, g, b] = rgb.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as RGB;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRgb(a: RGB, b: RGB): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

/** The dark counterpart of a light color: neutrals keep their hue at the dark default's lightness; accents get lighter until AA on dark paper. */
function toDark(key: ColorKey, light: string): string {
  const rgb = parse(light);
  if (!rgb) return light;
  const [hue, s] = rgbToHsl(rgb);
  const base = parse(DARK[key])!;
  if (NEUTRAL.has(key)) {
    const [, , l] = rgbToHsl(base);
    return hex(hslToRgb([hue, Math.min(s, 0.25) * 0.6, l]));
  }
  if (key === "onPrimary") return light; // recomputed from the derived primary
  const paper = parse(DARK.paper)!;
  let [, , l] = rgbToHsl(rgb);
  let out = rgb;
  while (contrastRgb(out, paper) < 4.6 && l < 0.97) {
    l += 0.02;
    out = hslToRgb([hue, s, l]);
  }
  return hex(out);
}

/**
 * Text on the color: white or near-black, whichever reads better. A color we can't read (a var(), oklch(), a name) is
 * left to the browser: black or white by the luminance (xyz's y) the color really has there, so it follows a change too.
 */
function onColor(color: string): string {
  const rgb = parse(color);
  if (!rgb) {
    const y = "clamp(0,(.179 - y)*999,1)";
    return `color(from ${color} xyz-d65 calc(.95*${y}) ${y} calc(1.09*${y}))`;
  }
  const white: RGB = [255, 255, 255], ink = parse(INK)!;
  return contrastRgb(white, rgb) >= contrastRgb(ink, rgb) ? "#ffffff" : INK;
}

/** The text on a light theme's primary: white, unless it is too hard to read there (under 3:1). */
function onLight(primary: string): string {
  const rgb = parse(primary);
  return rgb && contrastRgb([255, 255, 255], rgb) >= 3 ? "#ffffff" : onColor(primary);
}

/** The colors of one mode: the exact dark one, else what the light one gives, else (full) the default. */
function palette(theme: Theme, mode: "light" | "dark", full: boolean): Partial<Record<ColorKey, string>> {
  const out: Partial<Record<ColorKey, string>> = {};
  const isDark = mode === "dark", own = (isDark && theme.dark) || {};
  for (const key of COLOR_KEYS) {
    const given = theme[key];
    const color = own[key] ?? (given != null ? (isDark ? toDark(key, given) : given) : full ? (isDark ? DARK : LIGHT)[key] : null);
    if (color != null) out[key] = color;
  }
  const { primary } = out;
  if (primary == null || own.onPrimary != null) return out;
  // A color we can't read is the same in both modes (an app's variable changes by itself), so its onPrimary stays with it.
  const same = !parse(primary) && own.primary == null;
  if (isDark ? !(same && theme.onPrimary != null) : theme.primary != null && theme.onPrimary == null) out.onPrimary = isDark ? onColor(primary) : onLight(primary);
  return out;
}

const px = (v: string | number) => (typeof v === "number" ? `${v}px` : v);

/** A value that would end its declaration or its rule (or a <style> element) can't be a theme value. */
const UNSAFE = /[{};<>\\]/;
const ONE_OF: Partial<Record<keyof Theme, readonly string[]>> = { mode: ["light", "dark", "auto"], density: ["compact", "comfortable"], motion: ["auto", "none"] };

/** Why a theme value can't be used, or "" when it can. */
function unusable(key: keyof Theme, value: unknown): string {
  const allowed = ONE_OF[key];
  if (allowed) return allowed.includes(value as string) ? "" : `must be ${allowed.map((a) => `"${a}"`).join(", ")}`;
  const sized = key === "fontSize" || key === "radius";
  if (sized && typeof value === "number") return Number.isFinite(value) ? "" : "must be a finite number";
  if (key === "dark") return typeof value === "object" && !Array.isArray(value) ? "" : "must be an object of colors";
  if (typeof value !== "string") return sized ? "must be a number or a string" : "must be a string";
  return UNSAFE.test(value) ? "can't contain { } ; < > or \\" : "";
}

/**
 * The theme without the values it can't use (wrong type, not one of the allowed words, or text that would break out of
 * a CSS declaration). In development each dropped value is a warning naming the key, from `where`.
 */
export function usableTheme(theme: Theme, where: string): Theme {
  return usable(theme, `${where}: theme.`);
}

function usable(theme: object, path: string, colors?: boolean): Theme {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(theme ?? {})) {
    if (value == null) continue;
    const why = colors && !COLOR_KEYS.includes(key as ColorKey) ? "is not a color" : unusable(key as keyof Theme, value);
    if (!why) { out[key] = key === "dark" ? usable(value, `${path}dark.`, true) : value; continue; }
    if (DEV) if (process.env.NODE_ENV !== "production") {
      warn(`${path}${key} was dropped (${JSON.stringify(value) ?? String(value)}: ${why}).`);
    }
  }
  return out as Theme;
}

/**
 * The variables and attributes a theme puts on its scope. Pure: ThemeProvider uses it on the server too.
 * inherited: the mode of the nearest scope above (only used when the theme has no mode of its own).
 */
/** The primary where it is text: the primary itself, but the lighter blue when dark shows the default primary. */
function primaryText(theme: Theme, mode: "light" | "dark", primary: string): string {
  return mode === "dark" && theme.primary == null && theme.dark?.primary == null ? DARK_PRIMARY_TEXT : primary;
}

export function themeVars(theme: Theme, inherited: Mode = "light"): { vars: Record<string, string>; attrs: Record<string, string> } {
  const vars: Record<string, string> = {};
  const attrs: Record<string, string> = {};
  const explicit = theme.mode != null;
  const mode = theme.mode ?? inherited;
  const hasColor = COLOR_KEYS.some((k) => (theme[k] ?? theme.dark?.[k]) != null);
  if (mode === "auto") {
    const light = palette(theme, "light", explicit);
    const dark = palette(theme, "dark", explicit);
    for (const k of COLOR_KEYS) {
      if (light[k] != null) vars[`--aui-l-${COLOR_VARS[k]}`] = light[k]!;
      if (dark[k] != null) vars[`--aui-d-${COLOR_VARS[k]}`] = dark[k]!;
    }
    if (light.primary != null) vars["--aui-l-primary-text"] = light.primary;
    if (dark.primary != null) vars["--aui-d-primary-text"] = primaryText(theme, "dark", dark.primary);
    if (explicit || hasColor) attrs["data-aui-mode"] = "auto";
  } else {
    const colors = palette(theme, mode, explicit);
    for (const k of COLOR_KEYS) if (colors[k] != null) vars[`--aui-${COLOR_VARS[k]}`] = colors[k]!;
    if (colors.primary != null) vars["--aui-primary-text"] = primaryText(theme, mode, colors.primary);
    if (explicit) attrs["data-aui-mode"] = mode;
  }
  if (theme.fontFamily != null) vars["--aui-font"] = theme.fontFamily;
  if (theme.fontSize != null) vars["--aui-font-size"] = px(theme.fontSize);
  if (theme.radius != null) vars["--aui-radius"] = px(theme.radius);
  if (theme.density) attrs["data-aui-density"] = theme.density;
  if (theme.motion) attrs["data-aui-motion"] = theme.motion;
  return { vars, attrs };
}

/** The nearest data-aui-mode above el, crossing shadow roots. */
export function inheritedMode(el: Element): Mode {
  let node: Node | null = el.parentNode;
  while (node) {
    if (node.nodeType === 1) {
      const m = (node as Element).getAttribute("data-aui-mode");
      if (m === "light" || m === "dark" || m === "auto") return m;
      node = node.parentNode;
    } else node = (node as ShadowRoot).host ?? null;
  }
  return "light";
}

/** Sets --aui-* variables and data-aui-mode on target. Returns a function that removes them. */
export function applyTheme(target: HTMLElement, theme: Theme): () => void {
  return applyThemeFrom(target, theme, "applyTheme");
}

/** applyTheme, with `where` naming the caller in development warnings (a component's theme prop, …). */
export function applyThemeFrom(target: HTMLElement, theme: Theme, where: string): () => void {
  const { vars, attrs } = themeVars(usableTheme(theme, where), inheritedMode(target));
  const before: [string, string, string][] = [];
  const attrsBefore: [string, string | null][] = [];
  for (const [name, value] of Object.entries(vars)) {
    before.push([name, target.style.getPropertyValue(name), target.style.getPropertyPriority(name)]);
    target.style.setProperty(name, value);
  }
  for (const [name, value] of Object.entries(attrs)) {
    attrsBefore.push([name, target.getAttribute(name)]);
    target.setAttribute(name, value);
  }
  let removed = false;
  return () => {
    if (removed) return;
    removed = true;
    for (const [name, value, priority] of before) {
      if (value) target.style.setProperty(name, value, priority);
      else target.style.removeProperty(name);
    }
    for (const [name, value] of attrsBefore) {
      if (value == null) target.removeAttribute(name);
      else target.setAttribute(name, value);
    }
  };
}

/** Whether motion is off for el: theme motion "none" above it, or the OS asks for reduced motion. */
export function motionOff(el: Element): boolean {
  let node: Node | null = el;
  while (node) {
    if (node.nodeType === 1) {
      const m = (node as Element).getAttribute("data-aui-motion");
      if (m === "none") return true;
      if (m === "auto") break;
      node = node.parentNode;
    } else node = (node as ShadowRoot).host ?? null;
  }
  return !!el.ownerDocument.defaultView?.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}
