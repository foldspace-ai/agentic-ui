// docs/themes/: the code of each page, as it stands there, gives the colors it says: in light, in dark, after the app's own
// switch, and on the one component with its own theme. Against the real Tailwind CSS (and the default variables of
// shadcn/ui) and the real MUI. Also: the text color the browser works out for a primary the library can't read.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(".");
const MUI = join(root, "tests/fixtures/mui/node_modules");
const PAGES = readdirSync("docs/themes");

/** The code blocks of a page, in order: the language, the code, and the file name given above it. */
const blocks = (page: string) => [...readFileSync(`docs/themes/${page}`, "utf8").matchAll(/(?:^`([\w.-]+)`:\n\n)?^```(\w+)\n([\s\S]*?)\n```$/gm)]
  .map((m) => ({ file: m[1], lang: m[2]!, code: m[3]! }));
/** The one block of a page that has this text. */
const block = (page: string, lang: string, text: string) => {
  const found = blocks(page).filter((b) => b.lang === lang && b.code.includes(text));
  expect(found, `${page}: one ${lang} block with ${text}`).toHaveLength(1);
  return found[0]!.code;
};

/** An app: the packed library, React, MUI and these files. */
function app(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), "aui-theme-guides-"));
  mkdirSync(join(dir, "node_modules/@foldspace_npm"), { recursive: true });
  symlinkSync(join(root, "tests/fixtures/.build/package"), join(dir, "node_modules/@foldspace_npm/agentic-ui"), "dir");
  for (const m of ["@mui", "@emotion"]) symlinkSync(join(MUI, m), join(dir, "node_modules", m), "dir");
  for (const m of ["react", "react-dom", "@types"]) symlinkSync(join(root, "node_modules", m), join(dir, "node_modules", m), "dir");
  for (const [name, code] of Object.entries(files)) writeFileSync(join(dir, name), code);
  return dir;
}

const CARD = `{ title: "Add 5 seats", summary: "From 20 to 25 seats.", confirmLabel: "Add 5 seats" }`;
/** The card that has the page's theme, for a page in plain JavaScript. */
const PLAIN = `import { Confirm as Plain } from "@foldspace_npm/agentic-ui";
Plain.mount(document.getElementById("plain"), { data: ${CARD} });`;
/** The same for a React page: an app around it, and the page's own DeleteCard when it has one. */
const reactPage = (imports: string, open: string, close: string, own = "") => `import { createRoot } from "react-dom/client";
import { Confirm } from "@foldspace_npm/agentic-ui/react";
${imports}
createRoot(document.getElementById("plain")!).render(${open}<Confirm data={${CARD}} />${own}${close});`;

/** Opens an empty page with this CSS and runs these files, starting at main.tsx. What the browser complains about is in the result. */
async function open(page: Page, files: Record<string, string>, { css = readFileSync("dist/agentic-ui.css", "utf8"), html = "" } = {}) {
  const problems: string[] = [];
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") problems.push(m.text()); });
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  const dir = app(files);
  const out = await build({
    entryPoints: [join(dir, "main.tsx")], bundle: true, write: false, format: "esm", jsx: "automatic", logLevel: "silent",
    define: { "process.env.NODE_ENV": '"development"' },
    alias: { react: join(root, "node_modules/react"), "react-dom": join(root, "node_modules/react-dom") }, // one React, also for MUI
  });
  await page.goto("/tests/fixtures/static/blank.html");
  await page.evaluate((h) => { document.body.innerHTML = `${h}<main id="plain"></main>`; }, html);
  await page.addStyleTag({ content: css });
  await page.addScriptTag({ content: out.outputFiles[0]!.text, type: "module" });
  await expect(page.locator(".aui-btn--primary").first()).toBeVisible();
  return problems;
}

/** A card's colors as the screen has them, [r, g, b]: its paper, its title, and its main button with its text. */
const look = (page: Page, nth = 0) => page.evaluate((n) => {
  const draw = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  const rgb = (...colors: string[]) => {
    draw.clearRect(0, 0, 1, 1);
    for (const c of colors) { draw.fillStyle = c; draw.fillRect(0, 0, 1, 1); }
    return [...draw.getImageData(0, 0, 1, 1).data.slice(0, 3)].join(" ");
  };
  const card = document.querySelectorAll(".aui-confirm")[n]!, css = (v: string) => getComputedStyle(card).getPropertyValue(v);
  const probe = card.appendChild(document.createElement("i"));
  const color = (v: string) => { probe.style.color = `var(${v})`; return getComputedStyle(probe).color; };
  const paper = color("--k-paper"), button = getComputedStyle(card.querySelector(".aui-btn--primary")!);
  const seen = { paper: rgb(paper), text: rgb(paper, color("--k-text")), primary: rgb(button.backgroundColor), onPrimary: rgb(button.backgroundColor, button.color), success: rgb(color("--k-success")), radius: css("--k-r").trim(), scheme: getComputedStyle(card).colorScheme };
  probe.remove();
  return seen;
}, nth);

/** rgb of a hex color, as look() gives it. */
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(" ");
/** The colors a card gets (a button may be on its way to its new color). */
const gets = async (page: Page, want: Partial<Awaited<ReturnType<typeof look>>>, nth = 0) =>
  expect.poll(() => look(page, nth)).toMatchObject(want);
const readable = async (page: Page) => expect.poll(async () =>
  (await new AxeBuilder({ page }).withRules(["color-contrast"]).analyze()).violations.flatMap((v) => v.nodes.map((n) => n.failureSummary))).toEqual([]);

const LIGHT = { paper: hex("#ffffff"), text: hex("#111827"), primary: hex("#0f766e"), onPrimary: hex("#ffffff") };
const NIGHT = { paper: hex("#000000"), text: hex("#ffffff"), primary: hex("#5eead4"), onPrimary: hex("#042f2e") };
const SUCCESS = { light: hex("#2e7d32"), dark: hex("#5cc77a") };

test("every TS, TSX and JS block of the theme pages type-checks, against the library and MUI", () => {
  const files: Record<string, string> = {};
  for (const page of PAGES) blocks(page).filter((b) => /^(tsx?|js)$/.test(b.lang)).forEach((b, i) => { files[b.file ?? `${page.replace(".md", "")}-${i}.${b.lang}`] = b.code; });
  const names = Object.keys(files);
  expect(names.length).toBeGreaterThan(9);
  // Two pages have an agentic-theme.tsx: each is checked with its own page.
  for (const page of ["mui.md", "shadcn-tailwind.md"]) {
    const dir = app({ ...files, "agentic-theme.tsx": blocks(page).find((b) => b.file)!.code });
    const list = names.filter((f) => page === "mui.md" || !f.startsWith("mui"));
    const tsc = (options: object, some: string[]) => {
      writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "ES2022", module: "ESNext", moduleResolution: "Bundler", lib: ["ES2023", "DOM", "DOM.Iterable"], noEmit: true, skipLibCheck: true, jsx: "react-jsx", types: [], strict: true, ...options }, files: some }));
      return spawnSync(process.execPath, [join(root, "node_modules/typescript/bin/tsc"), "-p", dir], { encoding: "utf8" }).stdout;
    };
    expect(tsc({}, list.filter((f) => f.endsWith("tsx"))), page).toBe("");
    expect(tsc({ allowJs: true, checkJs: true, strictNullChecks: false, noImplicitAny: false }, list.filter((f) => f.endsWith("js"))), page).toBe("");
  }
});

test.describe("set it once (README.md)", () => {
  const PAGE = "README.md";
  const own = () => block(PAGE, "js", "Delete 3 files");

  for (const mode of ["light", "dark"] as const) {
    test(`JavaScript, ${mode}: the exact colors everywhere, and another look for one component`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: mode });
      const problems = await open(page, { "main.tsx": `import "./theme.js";\n${PLAIN}\nimport "./own.js";`, "theme.js": block(PAGE, "js", 'mode: "auto"'), "own.js": own() });
      await expect(page.locator(".aui-confirm")).toHaveCount(2);
      await gets(page, { ...(mode === "light" ? LIGHT : NIGHT), radius: "8px", success: SUCCESS[mode] });
      const red = mode === "light" ? { primary: hex("#b91c1c"), onPrimary: hex("#ffffff") } : { primary: hex("#fca5a5"), onPrimary: hex("#450a0a") };
      await gets(page, { ...(mode === "light" ? LIGHT : NIGHT), ...red }, 1);
      await readable(page);
      expect(problems).toEqual([]);
    });
  }

  test("the script tag: the same, and it follows the system live", async ({ page }) => {
    const html = block(PAGE, "html", "AgenticUI.applyTheme");
    await page.route("**/script-tag.html", (r) => r.fulfill({ contentType: "text/html", body: `<!doctype html><html lang="en"><head><title>t</title>
<link rel="stylesheet" href="/dist/cdn/agentic-ui.css"><script defer src="/dist/cdn/agentic-ui.js"></script></head>
<body><aui-confirm data='{"title":"Add 5 seats","summary":"From 20 to 25 seats."}'></aui-confirm>\n${html}\n</body></html>` }));
    await page.goto("/script-tag.html");
    for (const [colorScheme, want] of [["light", LIGHT], ["dark", NIGHT]] as const) {
      await page.emulateMedia({ colorScheme });
      await gets(page, { primary: want.primary, onPrimary: want.onPrimary });
      await readable(page);
    }
  });

  test("React: the same, and it follows the system live", async ({ page }) => {
    const problems = await open(page, { "app.tsx": block(PAGE, "tsx", "ThemeProvider"), "main.tsx": reactPage(`import { App } from "./app";`, "<App>", "</App>") });
    for (const [colorScheme, want] of [["light", LIGHT], ["dark", NIGHT]] as const) {
      await page.emulateMedia({ colorScheme });
      await gets(page, want);
      await readable(page);
    }
    expect(problems).toEqual([]);
  });

  test("the app's own switch decides, not the system", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await open(page, { "main.tsx": `import "./theme.js";\n${PLAIN}`, "theme.js": block(PAGE, "js", "MutationObserver") });
    for (const [dark, want, success] of [[false, LIGHT, SUCCESS.light], [true, NIGHT, SUCCESS.dark], [false, LIGHT, SUCCESS.light]] as const) {
      await page.evaluate((d) => document.documentElement.classList.toggle("dark", d), dark);
      await gets(page, { primary: want.primary, onPrimary: want.onPrimary, success, scheme: dark ? "dark" : "light" });
      await readable(page);
    }
  });
});

/** CSS through the real Tailwind, from the Tailwind fixture. */
function tailwind(css: string) {
  const dir = resolve("tests/fixtures/tailwind");
  const r = spawnSync(process.execPath, [join(dir, "node_modules/@tailwindcss/cli/dist/index.mjs"), "-i", "-"], { cwd: dir, input: css, encoding: "utf8" });
  if (r.status !== 0 || !r.stdout) throw new Error(`tailwind failed:\n${r.stderr}`);
  return r.stdout;
}

test.describe("shadcn/ui and Tailwind CSS (shadcn-tailwind.md)", () => {
  const PAGE = "shadcn-tailwind.md";

  test("shadcn/ui: its own variables, in light and dark, with its own switch", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" }); // the app says light
    const problems = await open(page, {
      "agentic-theme.tsx": blocks(PAGE).find((b) => b.file === "agentic-theme.tsx")!.code, "own.tsx": block(PAGE, "tsx", "DeleteCard"),
      "main.tsx": reactPage(`import { AgenticTheme } from "./agentic-theme";\nimport { DeleteCard } from "./own";`, "<AgenticTheme>", "</AgenticTheme>", "<DeleteCard />"),
    }, { css: tailwind(readFileSync("tests/fixtures/tailwind/shadcn.css", "utf8")) });
    /** What shadcn/ui's own variables are on the page, as look() gives a color. */
    const theirs = (name: string) => page.evaluate((v) => {
      const draw = document.createElement("canvas").getContext("2d")!, probe = document.body.appendChild(document.createElement("i"));
      probe.style.color = `var(${v})`;
      draw.fillStyle = getComputedStyle(probe).color;
      probe.remove();
      draw.fillRect(0, 0, 1, 1);
      return [...draw.getImageData(0, 0, 1, 1).data.slice(0, 3)].join(" ");
    }, name);
    const seen: string[] = [];
    for (const dark of [false, true, false]) {
      await page.evaluate((d) => document.documentElement.classList.toggle("dark", d), dark);
      const paper = await theirs("--card"), shared = { paper, text: await theirs("--foreground"), radius: "calc(0.625rem * 0.8)", success: dark ? SUCCESS.dark : SUCCESS.light, scheme: dark ? "dark" : "light" };
      await gets(page, { ...shared, primary: await theirs("--primary"), onPrimary: await theirs("--primary-foreground") });
      await gets(page, { ...shared, primary: await theirs("--destructive"), onPrimary: await theirs("--background") }, 1);
      await readable(page);
      seen.push(paper);
    }
    expect(seen[0]).toBe(hex("#ffffff"));
    expect(seen[1]).not.toBe(seen[0]);
    expect(problems).toEqual([]);
  });

  const colors = (page: Page) => page.evaluate(() => Object.fromEntries(["teal-700", "teal-300", "teal-950", "white", "gray-900", "gray-100"].map((c) => {
    const draw = document.createElement("canvas").getContext("2d")!;
    draw.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(`--color-${c}`);
    draw.fillRect(0, 0, 1, 1);
    return [c, [...draw.getImageData(0, 0, 1, 1).data.slice(0, 3)].join(" ")];
  })));
  const tailwindLook = async (page: Page, dark: boolean) => {
    const c = await colors(page);
    expect(new Set(Object.values(c)).size, "Tailwind kept the variables").toBe(6);
    await gets(page, dark
      ? { primary: c["teal-300"], onPrimary: c["teal-950"], paper: c["gray-900"], text: c["gray-100"], success: SUCCESS.dark }
      : { primary: c["teal-700"], onPrimary: c.white, paper: c.white, text: c["gray-900"], success: SUCCESS.light });
    await readable(page);
  };

  test("Tailwind CSS alone, with its default dark mode: the system decides", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await open(page, { "main.tsx": PLAIN }, { css: tailwind(block(PAGE, "css", "@variant dark")) });
    await page.evaluate(() => { document.documentElement.dataset.auiMode = "auto"; });
    await tailwindLook(page, false);
    await page.emulateMedia({ colorScheme: "dark" });
    await tailwindLook(page, true);
  });

  test("Tailwind CSS alone, with a dark class: the app's switch decides", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    const css = block(PAGE, "css", "@variant dark").replace(":root {", "@custom-variant dark (&:where(.dark, .dark *));\n:root {");
    await open(page, { "main.tsx": PLAIN }, { css: tailwind(css) });
    for (const dark of [true, false]) {
      await page.evaluate((d) => { document.documentElement.classList.toggle("dark", d); document.documentElement.dataset.auiMode = d ? "dark" : "light"; }, dark);
      await tailwindLook(page, dark);
    }
  });

  test("a theme in JavaScript with Tailwind's variables: theme(static) keeps the ones nothing uses", () => {
    expect(readFileSync(`docs/themes/${PAGE}`, "utf8")).toContain('`@import "tailwindcss" theme(static);`');
    expect(tailwind('@import "tailwindcss" theme(static);')).toContain("--color-teal-700:");
    expect(tailwind('@import "tailwindcss";')).not.toContain("--color-teal-700:");
  });
});

test.describe("MUI (mui.md)", () => {
  const PAGE = "mui.md";
  const files = (theme?: string) => ({
    "agentic-theme.tsx": blocks(PAGE).find((b) => b.file === "agentic-theme.tsx")!.code,
    "app.tsx": block(PAGE, "tsx", "createTheme").replace(/createTheme\([\s\S]*?\n\}\)/, (all) => theme ?? all),
    "own.tsx": block(PAGE, "tsx", "DeleteCard"),
    "main.tsx": reactPage(`import { useColorScheme } from "@mui/material/styles";
import { App } from "./app";
import { DeleteCard } from "./own";
function Switch() { (window as any).setMode = useColorScheme().setMode; return null; }`, "<App>", "</App>", "<DeleteCard /><Switch />"),
  });
  const ERROR = { light: hex("#d32f2f"), dark: hex("#f44336") };
  const muiLook = async (page: Page, mode: "light" | "dark") => {
    const want = mode === "light" ? { paper: hex("#ffffff"), primary: hex("#0f766e"), success: hex("#2e7d32") } : { paper: hex("#000000"), primary: hex("#5eead4"), success: hex("#66bb6a"), text: hex("#ffffff") };
    await gets(page, { ...want, radius: "4px", scheme: mode });
    await gets(page, { paper: want.paper, primary: ERROR[mode], onPrimary: hex("#ffffff") }, 1);
  };

  const guide = () => /createTheme\(([\s\S]*?\n\})\)/.exec(block(PAGE, "tsx", "createTheme"))![1]!;
  for (const [name, theme] of [["colorSchemes", () => undefined], ["colorSchemes and cssVariables: true", () => `createTheme({ cssVariables: true, ...${guide()} })`],
    ["colorSchemes and a class", () => `createTheme({ cssVariables: { colorSchemeSelector: "class" }, ...${guide()} })`]] as const) {
    test(`${name}: MUI's colors, in light and dark, with the system and with setMode`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: "light" });
      const problems = await open(page, files(theme()));
      await muiLook(page, "light");
      await page.emulateMedia({ colorScheme: "dark" });
      await muiLook(page, "dark");
      if (!name.includes("true")) { // with cssVariables: true alone, MUI itself follows only the system (its docs: colorSchemeSelector)
        await page.evaluate(() => (window as any).setMode("light"));
        await muiLook(page, "light");
      }
      expect(problems).toEqual([]);
    });
  }

  for (const mode of ["light", "dark"] as const) {
    test(`one palette, mode ${mode}: the same, whatever the system says`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: mode === "light" ? "dark" : "light" });
      const problems = await open(page, files(`createTheme({ palette: { mode: "${mode}", primary: { main: "${mode === "light" ? "#0f766e" : "#5eead4"}" }${mode === "dark" ? ', background: { paper: "#000000" }' : ""} } })`));
      await muiLook(page, mode);
      expect(problems).toEqual([]);
    });
  }
});

test.describe("your own CSS variables (css-variables.md)", () => {
  const PAGE = "css-variables.md";
  const library = () => readFileSync("dist/agentic-ui.css", "utf8");

  test("in JavaScript: they change with the app's switch, and one component has another look", async ({ page }) => {
    const problems = await open(page, { "main.tsx": `import "./theme.js";\n${PLAIN}\nimport "./own.js";`, "theme.js": block(PAGE, "js", "MutationObserver"), "own.js": block(PAGE, "js", "Delete 3 files") },
      { css: library() + block(PAGE, "css", "--brand: #0f766e") });
    for (const [mode, want] of [["light", LIGHT], ["dark", NIGHT], ["light", LIGHT]] as const) {
      await page.evaluate((m) => { document.documentElement.dataset.theme = m; }, mode);
      await gets(page, { ...want, success: SUCCESS[mode] });
      await gets(page, { ...want, primary: want.text, onPrimary: want.paper }, 1);
      await readable(page);
    }
    expect(problems).toEqual([]);
  });

  test("in CSS only: the same, and a rule around one component gives it another look", async ({ page }) => {
    const rule = /Or in CSS[^`]*`([^`]+)`/.exec(readFileSync(`docs/themes/${PAGE}`, "utf8"))![1]!;
    await page.emulateMedia({ colorScheme: "dark" });
    await open(page, { "main.tsx": `import "./switch.js";\n${PLAIN}\nPlain.mount(document.querySelector(".delete"), { data: ${CARD} });`, "switch.js": `${block(PAGE, "js", "setDark")}\nwindow.setDark = setDark;` },
      { css: library() + block(PAGE, "css", "--brand: #0f766e") + block(PAGE, "css", "--aui-primary") + rule, html: '<div class="delete"></div>' });
    const both = async (mode: "light" | "dark", want: typeof LIGHT) => {
      await gets(page, { ...want, success: SUCCESS[mode], scheme: mode }, 1);
      await gets(page, { ...want, primary: want.text, onPrimary: want.paper });
      await readable(page);
    };
    await both("dark", NIGHT);
    await page.evaluate(() => (window as any).setDark(false));
    await both("light", LIGHT);
  });
});

test("a primary the library can't read, without onPrimary: the browser picks a text color that reads well, in light, dark and auto", async ({ page }) => {
  await open(page, { "main.tsx": `import { applyTheme } from "@foldspace_npm/agentic-ui";\nimport { Confirm as Plain } from "@foldspace_npm/agentic-ui";\nwindow.applyTheme = applyTheme;\nPlain.mount(document.getElementById("plain"), { data: ${CARD} });` });
  const worst = await page.evaluate(async () => {
    const draw = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const luminance = (c: string) => {
      draw.fillStyle = c;
      draw.fillRect(0, 0, 1, 1);
      const [r, g, b] = [...draw.getImageData(0, 0, 1, 1).data].map((x) => (x / 255 <= 0.03928 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number];
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const button = document.querySelector<HTMLElement>(".aui-btn--primary")!;
    button.style.transition = "none";
    const out: { mode: string; color: string; contrast: number }[] = [];
    for (const mode of ["light", "dark", "auto"]) {
      (window as any).applyTheme(document.body, { mode, primary: "var(--brand)" });
      const colors = ["teal", "#ffeb3b", "#ff8800", "white", "black", "oklch(0.205 0 0)", "oklch(0.922 0 0)", "oklch(0.6 0.25 290)"];
      for (let hue = 0; hue < 360; hue += 30) for (let l = 10; l <= 90; l += 10) colors.push(`hsl(${hue} 90% ${l}%)`);
      for (const color of colors) {
        document.documentElement.style.setProperty("--brand", color);
        const css = getComputedStyle(button), [a, b] = [luminance(css.backgroundColor), luminance(css.color)].sort((x, y) => y - x) as [number, number];
        out.push({ mode, color, contrast: (a + 0.05) / (b + 0.05) });
      }
    }
    return out.sort((a, b) => a.contrast - b.contrast)[0]!;
  });
  expect(worst.contrast, JSON.stringify(worst)).toBeGreaterThanOrEqual(4.5);
});
