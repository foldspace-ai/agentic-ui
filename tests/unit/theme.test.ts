// The theme engine.
import { describe, expect, it } from "vitest";
import { applyTheme, COLOR_VARS, DARK, DARK_PRIMARY_TEXT, INK, LIGHT, themeVars, type Theme } from "../../src/core/theme.ts";
import { captureWarnings, contrast } from "./helpers.ts";

const v = (el: HTMLElement, name: string) => el.style.getPropertyValue(name).trim();

describe("applyTheme", () => {
  it("sets --aui-* variables on the target only, numbers become px, and returns a remover", () => {
    const outside = document.createElement("div");
    const box = document.createElement("div");
    document.body.append(outside, box);
    const remove = applyTheme(box, { primary: "#7c3aed", radius: 12, fontFamily: "Inter, sans-serif", fontSize: 15 });
    expect(v(box, "--aui-primary")).toBe("#7c3aed");
    expect(v(box, "--aui-radius")).toBe("12px");
    expect(v(box, "--aui-font")).toBe("Inter, sans-serif");
    expect(v(box, "--aui-font-size")).toBe("15px");
    expect(v(outside, "--aui-primary")).toBe("");
    expect(v(document.documentElement, "--aui-primary")).toBe("");
    remove();
    expect(v(box, "--aui-primary")).toBe("");
    expect(v(box, "--aui-radius")).toBe("");
  });

  it("the remover puts back what was there before", () => {
    const box = document.createElement("div");
    box.style.setProperty("--aui-primary", "#111111");
    box.setAttribute("data-aui-mode", "light");
    const remove = applyTheme(box, { mode: "dark", primary: "#7c3aed" });
    expect(box.getAttribute("data-aui-mode")).toBe("dark");
    remove();
    expect(v(box, "--aui-primary")).toBe("#111111");
    expect(box.getAttribute("data-aui-mode")).toBe("light");
  });

  it("an explicit mode sets the whole palette for that mode (so a light scope inside a dark one is light)", () => {
    const box = document.createElement("div");
    applyTheme(box, { mode: "light" });
    expect(box.getAttribute("data-aui-mode")).toBe("light");
    for (const name of ["--aui-primary", "--aui-on-primary", "--aui-text", "--aui-text-2", "--aui-bg", "--aui-paper",
      "--aui-border", "--aui-divider", "--aui-success", "--aui-warning", "--aui-error"]) {
      expect(v(box, name), name).not.toBe("");
    }
    expect(contrast(v(box, "--aui-text"), v(box, "--aui-paper"))).toBeGreaterThanOrEqual(7);
  });

  it("dark mode with only light colors given derives the dark ones, keeping text AA", () => {
    const box = document.createElement("div");
    applyTheme(box, { mode: "dark", primary: "#3248f2", paper: "#ffffff", text: "#121926", background: "#f8fafc" });
    const paper = v(box, "--aui-paper");
    const text = v(box, "--aui-text");
    const primary = v(box, "--aui-primary");
    expect(contrast(paper, "#000000")).toBeLessThan(2); // dark paper
    expect(contrast(text, paper)).toBeGreaterThanOrEqual(7);
    expect(contrast(primary, paper)).toBeGreaterThanOrEqual(4.5); // primary is used as link text
    expect(contrast(v(box, "--aui-on-primary"), primary)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(v(box, "--aui-text-2"), paper)).toBeGreaterThanOrEqual(4.5);
  });

  it("auto sets a light and a dark value for each color; CSS picks by prefers-color-scheme (no JS at render)", () => {
    const box = document.createElement("div");
    applyTheme(box, { mode: "auto", primary: "#7c3aed" });
    expect(box.getAttribute("data-aui-mode")).toBe("auto");
    expect(v(box, "--aui-l-primary")).toBe("#7c3aed");
    expect(v(box, "--aui-d-primary")).not.toBe("");
    expect(v(box, "--aui-d-primary")).not.toBe("#7c3aed");
    expect(v(box, "--aui-primary")).toBe(""); // resolved by the stylesheet
  });

  it("motion none and density are attributes the stylesheet reads", () => {
    const box = document.createElement("div");
    applyTheme(box, { motion: "none", density: "compact" });
    expect(box.getAttribute("data-aui-motion")).toBe("none");
    expect(box.getAttribute("data-aui-density")).toBe("compact");
  });

  it("without a mode, colors follow the inherited mode: dark scope above means derived dark values", () => {
    const outer = document.createElement("div");
    const inner = document.createElement("div");
    outer.append(inner);
    document.body.append(outer);
    applyTheme(outer, { mode: "dark" });
    applyTheme(inner, { primary: "#3248f2" });
    expect(contrast(v(inner, "--aui-primary"), v(outer, "--aui-paper"))).toBeGreaterThanOrEqual(4.5);
  });

  it("a color it can't parse is used as given", () => {
    const box = document.createElement("div");
    applyTheme(box, { mode: "dark", primary: "oklch(60% 0.2 280)" });
    expect(v(box, "--aui-primary")).toBe("oklch(60% 0.2 280)");
  });

  it("a value it can't use is dropped with a development warning naming the theme key", async () => {
    const box = document.createElement("div");
    const warnings = await captureWarnings(() => applyTheme(box, {
      primary: "red}body{display:none", paper: "#fdf6e3", fontSize: {} as never, mode: "dim" as never, fontFamily: 12 as never, density: "tight" as never,
    }));
    expect(warnings).toHaveLength(5);
    for (const key of ["primary", "fontSize", "mode", "fontFamily", "density"]) {
      expect(warnings.some((w) => w.startsWith("[agentic-ui] applyTheme: theme.") && w.includes(`theme.${key} `) && w.includes("dropped")), key).toBe(true);
    }
    expect(v(box, "--aui-paper")).toBe("#fdf6e3");
    expect(v(box, "--aui-primary")).toBe("");
    expect(v(box, "--aui-font-size")).toBe("");
    expect(box.getAttribute("data-aui-mode")).toBeNull();
  });

  it("a usable theme warns about nothing; in production a dropped value is silent", async () => {
    expect(await captureWarnings(() => applyTheme(document.createElement("div"), { mode: "auto", primary: "#7c3aed", fontFamily: '"Inter", sans-serif', radius: 8, fontSize: "15px", density: "compact", motion: "none" }))).toEqual([]);
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      const box = document.createElement("div");
      expect(await captureWarnings(() => applyTheme(box, { primary: "x;y" }))).toEqual([]);
      expect(v(box, "--aui-primary")).toBe("");
    } finally { process.env.NODE_ENV = previous; }
  });
});

const colorKeys = Object.keys(COLOR_VARS) as (keyof typeof COLOR_VARS)[];

describe("theme.dark: the exact dark colors", () => {
  const exact = Object.fromEntries(colorKeys.map((k, i) => [k, `#0${i.toString(16)}0000`])) as Required<NonNullable<Theme["dark"]>>;

  it("mode dark: every color in dark is used exactly as given, and the light ones are not", () => {
    const { vars } = themeVars({ mode: "dark", primary: "#ff8800", paper: "#ffffff", text: "#121926", dark: exact });
    for (const k of colorKeys) expect(vars[`--aui-${COLOR_VARS[k]}`], k).toBe(exact[k]);
  });

  it("mode light: dark changes nothing", () => {
    const light: Theme = { mode: "light", primary: "#ff8800", paper: "#fffdf8" };
    expect(themeVars({ ...light, dark: exact })).toEqual(themeVars(light));
  });

  it("mode auto: the light colors for light, the exact dark ones for dark", () => {
    const { vars, attrs } = themeVars({ mode: "auto", primary: "#ff8800", paper: "#ffffff", dark: { paper: "#000000", text: "#fefefe" } });
    expect(attrs["data-aui-mode"]).toBe("auto");
    expect(vars["--aui-l-paper"]).toBe("#ffffff");
    expect(vars["--aui-d-paper"]).toBe("#000000");
    expect(vars["--aui-l-text"]).toBe(LIGHT.text);
    expect(vars["--aui-d-text"]).toBe("#fefefe");
  });

  it("a color that isn't in dark is worked out from the light one, as without dark", () => {
    const light: Theme = { mode: "dark", primary: "#7c3aed", paper: "#fdf6e3", border: "#ddccbb" };
    const without = themeVars(light).vars;
    const { vars } = themeVars({ ...light, dark: { text: "#ffffff" } });
    expect(vars).toEqual({ ...without, "--aui-text": "#ffffff" });
    expect(vars["--aui-paper"]).not.toBe("#fdf6e3");
  });

  it("dark alone, with no light color: exact in dark, the defaults for the rest, nothing in light", () => {
    const { vars } = themeVars({ mode: "dark", dark: { paper: "#000000" } });
    expect(vars["--aui-paper"]).toBe("#000000");
    expect(vars["--aui-text"]).toBe(DARK.text);
    expect(themeVars({ dark: { paper: "#000000" } }, "light").vars).toEqual({});
  });

  it("onPrimary in dark: the given one, else the readable one on the dark primary that is used", () => {
    const on = (theme: Theme) => themeVars({ mode: "dark", ...theme }).vars["--aui-on-primary"]!;
    expect(on({ primary: "#ffffff", onPrimary: "#000000", dark: { primary: "#222222", onPrimary: "#eeeeee" } })).toBe("#eeeeee");
    expect(on({ primary: "#ffeb3b", onPrimary: "#000000", dark: { primary: "#1a237e" } })).toBe("#ffffff");
    expect(on({ primary: "#1a237e", onPrimary: "#ffffff", dark: { primary: "#ffeb3b" } })).toBe(INK);
    expect(on({ dark: { primary: "#1a237e" } })).toBe("#ffffff");
    expect(on({ onPrimary: "#ffffff" }), "on the default dark primary").toBe(DARK.onPrimary);
    expect(on({})).toBe(DARK.onPrimary);
  });

  it("nested scopes: without a mode the inherited one decides, and the nearest scope's dark color wins", () => {
    const outer = document.createElement("div"), inner = document.createElement("div");
    outer.append(inner);
    document.body.append(outer);
    applyTheme(outer, { mode: "dark", dark: { paper: "#000000", primary: "#ff0000" } });
    applyTheme(inner, { dark: { primary: "#00ff00" } });
    expect(v(inner, "--aui-primary")).toBe("#00ff00");
    expect(v(inner, "--aui-on-primary")).toBe(INK);
    expect(v(inner, "--aui-paper"), "comes from the outer scope").toBe("");
    const auto = document.createElement("div"), child = document.createElement("div");
    auto.append(child);
    applyTheme(auto, { mode: "auto" });
    applyTheme(child, { dark: { primary: "#00ff00" } });
    expect(child.getAttribute("data-aui-mode")).toBe("auto"); // the stylesheet picks here too
    expect(v(child, "--aui-d-primary")).toBe("#00ff00");
    expect(v(child, "--aui-l-primary")).toBe("");
  });

  it("the remover takes the dark colors away", () => {
    const box = document.createElement("div");
    applyTheme(box, { mode: "auto", dark: exact })();
    expect(box.style.length).toBe(0);
    expect(box.hasAttribute("data-aui-mode")).toBe(false);
  });

  it("a value it can't use is dropped with a warning naming theme.dark.<key>; the others stay", async () => {
    const box = document.createElement("div");
    const warnings = await captureWarnings(() => applyTheme(box, {
      mode: "dark", dark: { primary: "red}body{display:none", text: 12 as never, paper: "#000000", border: undefined, radius: 8 } as never,
    }));
    expect(warnings).toHaveLength(3);
    for (const key of ["primary", "text", "radius"]) expect(warnings.some((w) => w.startsWith(`[agentic-ui] applyTheme: theme.dark.${key} was dropped`)), key).toBe(true);
    expect(v(box, "--aui-paper")).toBe("#000000");
    expect(v(box, "--aui-primary")).toBe(DARK.primary);
    expect(v(box, "--aui-radius")).toBe("");
    for (const dark of ["#000000", ["#000000"], 1]) {
      const said = await captureWarnings(() => applyTheme(document.createElement("div"), { mode: "dark", dark: dark as never }));
      expect(said).toHaveLength(1);
      expect(said[0]).toContain("theme.dark was dropped");
    }
  });

  it("a usable dark warns about nothing", async () => {
    expect(await captureWarnings(() => applyTheme(document.createElement("div"), { mode: "auto", dark: exact }))).toEqual([]);
  });
});

describe("an app's own CSS variables as colors", () => {
  const pair: Theme = { primary: "var(--primary)", onPrimary: "var(--primary-foreground)", paper: "var(--card)", text: "var(--foreground)" };

  it("light, dark and auto: used exactly as given, so they follow the app's own switch", () => {
    for (const mode of ["light", "dark"] as const) {
      const { vars } = themeVars({ mode, ...pair });
      expect(vars["--aui-primary"], mode).toBe("var(--primary)");
      expect(vars["--aui-on-primary"], mode).toBe("var(--primary-foreground)");
      expect(vars["--aui-paper"], mode).toBe("var(--card)");
      expect(vars["--aui-text"], mode).toBe("var(--foreground)");
    }
    const { vars } = themeVars({ mode: "auto", ...pair });
    for (const at of ["l", "d"]) {
      expect(vars[`--aui-${at}-primary`]).toBe("var(--primary)");
      expect(vars[`--aui-${at}-on-primary`]).toBe("var(--primary-foreground)");
    }
  });

  it("onPrimary left out: the browser works it out from the primary it really has, in light, dark and auto", () => {
    const computed = /^color\(from var\(--primary\) xyz-d65 .*\by\b.*\)$/;
    expect(themeVars({ mode: "light", primary: "var(--primary)" }).vars["--aui-on-primary"]).toMatch(computed);
    expect(themeVars({ primary: "var(--primary)" }, "light").vars["--aui-on-primary"]).toMatch(computed);
    expect(themeVars({ mode: "dark", primary: "var(--primary)" }).vars["--aui-on-primary"]).toMatch(computed);
    const { vars } = themeVars({ mode: "auto", primary: "var(--primary)" });
    expect(vars["--aui-l-on-primary"]).toMatch(computed);
    expect(vars["--aui-d-on-primary"]).toMatch(computed);
  });

  it("another dark primary doesn't get the light onPrimary: only a primary used in both modes keeps it", () => {
    const on = (theme: Theme) => themeVars({ mode: "dark", ...theme }).vars["--aui-on-primary"]!;
    expect(on({ ...pair, dark: { primary: "var(--night)" } })).toMatch(/^color\(from var\(--night\) /);
    expect(on({ ...pair, dark: { primary: "#ffeb3b" } })).toBe(INK);
    expect(on({ ...pair, dark: { primary: "var(--night)", onPrimary: "var(--on-night)" } })).toBe("var(--on-night)");
  });
});

describe("the text on a light brand color", () => {
  const on = (theme: object) => themeVars(theme as never).vars["--aui-on-primary"];
  it("is dark where white can't be read (under 3:1), and stays white on an ordinary brand color", () => {
    for (const primary of ["#ffeb3b", "#22c55e", "#f97316", "#ffffff"]) expect(on({ primary }), primary).toBe("#0b1020");
    for (const primary of ["#3248f2", "#0f766e", "#3b82f6", "#dc2626", "#000000"]) expect(on({ primary }), primary).toBe("#ffffff");
  });
  it("the one you give wins", () => expect(on({ primary: "#ffeb3b", onPrimary: "#ffffff" })).toBe("#ffffff"));
  it("in auto mode too, in the light half", () => expect(themeVars({ mode: "auto", primary: "#ffeb3b" }).vars["--aui-l-on-primary"]).toBe("#0b1020"));
  it("a dark color inside a light one has its own white text", () => {
    const [outer, inner] = [document.createElement("div"), document.createElement("div")];
    document.body.append(outer);
    outer.append(inner);
    applyTheme(outer, { primary: "#ffeb3b" });
    applyTheme(inner, { primary: "#0f766e" });
    expect(inner.style.getPropertyValue("--aui-on-primary")).toBe("#ffffff");
  });
  it("the default primary is the brand blue in both modes, with white text on it", () => {
    expect(LIGHT.primary).toBe("#1842ef");
    expect(DARK.primary).toBe("#1842ef");
    expect(themeVars({ mode: "dark" }).vars["--aui-on-primary"]).toBe("#ffffff");
  });

  it("as text, the default primary in dark is the lighter blue worked out from it; an app's own primary is its own text color", () => {
    const text = (theme: Theme) => themeVars(theme).vars;
    expect(text({ mode: "dark" })["--aui-primary-text"]).toBe(DARK_PRIMARY_TEXT);
    expect(DARK_PRIMARY_TEXT).toBe(themeVars({ mode: "dark", primary: LIGHT.primary }).vars["--aui-primary"]); // readable on the dark paper
    expect(text({ mode: "light" })["--aui-primary-text"]).toBe(LIGHT.primary);
    const own = text({ mode: "dark", primary: "#7c3aed" });
    expect(own["--aui-primary-text"]).toBe(own["--aui-primary"]);
    expect(text({ mode: "dark", dark: { primary: "#00ff00" } })["--aui-primary-text"]).toBe("#00ff00");
    const auto = text({ mode: "auto" });
    expect(auto["--aui-l-primary-text"]).toBe(LIGHT.primary);
    expect(auto["--aui-d-primary-text"]).toBe(DARK_PRIMARY_TEXT);
    expect(text({ radius: 8 })["--aui-primary-text"]).toBeUndefined(); // a theme with no color says nothing about it
  });
});
