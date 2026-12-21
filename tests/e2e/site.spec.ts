// The library's site as a visitor has it (site/dist/, built by global-setup). Every example of every component draws with no
// error and no console message, light and dark; its frame is as high as it; the toolbar changes it; the code on the page
// compiles and draws the same thing; the pages work by keyboard, on a phone, for axe, and under any folder.
// The components come from the library's own list: a new one is in here by itself, with its examples.
// Chromium runs all of it. What can't differ per browser runs only there: the code on the page (snippets.spec.ts runs each form
// in every browser), and axe at phone width (it reads the same markup and CSS; every browser runs it on each page, light and dark).
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Frame, type Locator, type Page } from "@playwright/test";
import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(".");
const SITE = "/site/dist/";
const json = JSON.parse(readFileSync("dist/components.json", "utf8"));
const components: any[] = json.components;
/** The canvases whose card is the small one with Open (its tag has the event for it). */
const OWN_CARD = new Set<string>(JSON.parse(readFileSync("dist/custom-elements.json", "utf8")).modules.flatMap((m: any) => m.declarations ?? [])
  .filter((d: any) => d.tagName?.endsWith("-canvas-card") && d.events?.some((e: any) => e.name === "aui-open"))
  .map((d: any) => components.find((c) => c.card?.tag === d.tagName)!.id));
const address = (c: any) => `${SITE}components/${c.id}/`;
const examplesOf = (c: any): any[] => JSON.parse(readFileSync(`site/dist/data/${c.id}.json`, "utf8")).examples;

function watch(page: Page) {
  const problems: string[] = [];
  // Firefox's own, with no script of ours: it lays out a frame that loads while the reader scrolls. The frame is still empty then.
  const OWN = "Layout was forced before the page was fully loaded.";
  page.on("console", (m) => { if (!m.text().includes(OWN)) problems.push(`${m.type()}: ${m.text()}`); });
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  // "ResizeObserver loop": every browser tells the page, only WebKit's reaches pageerror. An app's error tracking gets it too.
  void page.addInitScript(() => addEventListener("error", (e) => { if (e.message.includes("ResizeObserver")) console.error(`on window: ${e.message}`); }));
  page.on("requestfailed", (r) => problems.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));
  page.on("response", (r) => { if (r.status() >= 400) problems.push(`${r.status()}: ${r.url()}`); });
  return problems;
}

const mode = (page: Page, value: string) => page.addInitScript((m) => { if (!localStorage.getItem("mode")) localStorage.setItem("mode", m); }, value);

/** Every live component on the page, drawn. They load when they come near the screen, so each is scrolled to. */
async function drawn(page: Page): Promise<Frame[]> {
  const frames: Frame[] = [];
  // After a click on a link the page can still be on its way: its HTML has the places, and its script (site.js) puts the frames in them.
  await page.waitForLoadState("domcontentloaded");
  await expect(page.locator(".live:not(:has(iframe))")).toHaveCount(0);
  for (const el of await page.locator(".live iframe").all()) {
    await el.scrollIntoViewIfNeeded();
    const frame = (await (await el.elementHandle())!.contentFrame())!;
    // Not waitForFunction: it looks once per animation frame, and Firefox pauses those in a frame that is out of sight.
    // A canvas that moves loads again, so a look in between finds no page: the next one does.
    await expect.poll(() => frame.evaluate(() => document.documentElement?.dataset.drawn).catch(() => undefined), { timeout: 30_000 }).toBeTruthy();
    await expect(frame.locator(".aui[data-state]")).toHaveCount(1);
    frames.push(frame);
  }
  await page.evaluate(() => scrollTo(0, 0));
  return frames;
}

/** A frame that cuts its component off, or leaves something to scroll, in either direction. */
const badlySized = async (frames: Frame[]) => (await Promise.all(frames.map((f) => f.evaluate(() => {
  const name = new URLSearchParams(location.search).get("example"), el = document.documentElement, out: string[] = [];
  // A canvas beside the chat has the panel's height and scrolls in itself, as in an app.
  if (el.dataset.at === "beside") return el.scrollWidth > innerWidth ? [`${name}: ${el.scrollWidth}px wide in a panel of ${innerWidth}px`] : [];
  const high = Math.ceil(Math.max(document.getElementById("root")!.getBoundingClientRect().height, document.body.scrollHeight));
  if (Math.abs(high - innerHeight) > 1) out.push(`${name}: the component is ${high}px high, its frame ${innerHeight}px`);
  if (document.body.scrollWidth > innerWidth) out.push(`${name}: ${document.body.scrollWidth}px wide in a frame of ${innerWidth}px`);
  if (el.clientWidth !== innerWidth || el.clientHeight !== innerHeight) out.push(`${name}: a scrollbar`);
  return out;
})))).flat();

const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** What an open canvas leaves in the chat: its own small card, in a frame. A canvas that has none yet gets the site's. */
const smallCard = async (example: Locator) => ((await example.locator(".small iframe").count()) ? example.frameLocator(".small iframe") : example.locator(".small"));
const OPEN = /^Open /, OPENED = /^Opened /;

/** A choice in the header's Theme menu. */
const theme = async (page: Page, name: string) => {
  await page.getByRole("button", { name: "Theme", exact: true }).click();
  await page.getByRole("group", { name: "Theme" }).getByRole("button", { name, exact: true }).click();
};
/** In a frame: the color its component has. */
const primary = () => getComputedStyle(document.querySelector(".aui")!).getPropertyValue("--aui-primary").trim();

/** Only the violations in full: the same findings, a fifth faster. */
const serious = async (page: Page) => (await new AxeBuilder({ page }).options({ resultTypes: ["violations"] }).analyze()).violations
  .filter((v) => v.impact === "serious" || v.impact === "critical").flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")}`));

test.use({ contextOptions: { reducedMotion: "reduce" } });

for (const c of components) {
  test.describe(c.name, () => {
    for (const m of ["light", "dark"]) {
      test(`every example draws, in a frame as high as it, with no serious accessibility issue: ${m}`, async ({ page }) => {
        test.slow();
        const problems = watch(page);
        await mode(page, m);
        await page.goto(address(c));
        const frames = await drawn(page);
        expect(frames).toHaveLength(examplesOf(c).length);
        for (const f of frames) {
          await expect(f.locator(`.aui-${c.block}`)).toHaveAttribute("data-state", "ready");
          expect(await f.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe(m);
        }
        await expect.poll(() => badlySized(frames)).toEqual([]);
        expect(await serious(page)).toEqual([]);
        expect(problems).toEqual([]);
      });
    }

    test("the toolbar: every choice redraws every example", async ({ page }) => {
      test.slow();
      const problems = watch(page);
      await mode(page, "light");
      await page.goto(address(c));
      const frames = await drawn(page);
      const press = (group: string, name: string) => page.getByRole("group", { name: group }).getByRole("button", { name, exact: true }).click();
      const each = (read: () => unknown) => Promise.all(frames.map((f) => f.evaluate(read)));
      const all = (value: unknown) => frames.map(() => value);
      const state = () => document.querySelector(".aui[data-state]")?.getAttribute("data-state");

      const answered = (await each(() => !document.querySelector(".aui button"))).map((done, i) => done && "answer" in examplesOf(c)[i].props);
      for (const name of ["Loading", "Empty", "Error", "Ready"]) {
        await press("State", name);
        await expect(page.getByRole("button", { name, exact: true })).toHaveAttribute("aria-pressed", "true");
        // A saved answer wins over any state.
        await expect.poll(async () => (await each(state)).map((s, i) => (answered[i] ? "answered" : s)), name).toEqual(answered.map((a) => (a ? "answered" : name.toLowerCase())));
        await expect.poll(() => badlySized(frames), name).toEqual([]);
      }
      // Light or dark, and the theme, are the site's: in its header, for every example.
      await page.getByRole("button", { name: "Dark mode" }).click();
      await expect.poll(() => each(() => document.documentElement.style.colorScheme)).toEqual(all("dark"));
      await expect.poll(() => badlySized(frames)).toEqual([]);
      const before = await each(primary);
      await theme(page, "Teal");
      await expect.poll(async () => (await each(primary)).every((now, i) => now !== before[i])).toBe(true);
      for (const name of ["Component", ...(c.surface === "canvas" ? [] : ["Phone"]), "In agent"]) {
        await press("View", name);
        const now = await drawn(page); // a canvas moves to another place, so its frame loads again
        await expect.poll(() => badlySized(now), name).toEqual([]);
      }
      expect(problems).toEqual([]);
    });

    test(`in the agent, ${c.surface === "canvas" ? "" : "on a phone, "}and alone`, async ({ page }) => {
      test.slow();
      const problems = watch(page), canvas = c.surface === "canvas";
      await mode(page, "light");
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(address(c));
      const examples = examplesOf(c);
      const read = async () => Promise.all((await drawn(page)).map(async (f, i) => {
        const inside = await f.evaluate(() => {
          const el = document.querySelector<HTMLElement>(".aui[data-state]")!;
          return { width: Math.round(el.getBoundingClientRect().width), fills: el.getBoundingClientRect().height >= innerHeight - 1, size: el.dataset.size, finger: document.documentElement.getAttribute("data-aui-pointer") };
        });
        return page.locator(`#${examples[i].id} .stage`).evaluate((stage, inside) => {
          const box = (s: string) => {
            const r = stage.querySelector(s)?.getBoundingClientRect();
            return r?.width ? { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) } : undefined;
          };
          return {
            ...inside, agent: box(".agent"), box: box(".box"), panel: box(".panel"), frame: box(".live iframe"),
            inChat: !!stage.querySelector(".agent .live iframe"), text: (stage.querySelector(".agent") as HTMLElement).innerText, stage: stage.getBoundingClientRect().width,
          };
        }, inside);
      }));
      type Seen = Awaited<ReturnType<typeof read>>[number];
      const phone = (v: Seen, e: any) => {
        expect(v.agent, e.id).toMatchObject({ width: 375, height: 740 });
        expect(v, e.id).toMatchObject({ width: 343, finger: "coarse", inChat: true, panel: undefined });
        for (const line of [e.ask, e.say]) expect(v.text, e.id).toContain(line);
      };

      // In agent, without choosing anything.
      await expect(page.getByRole("group", { name: "View" }).getByRole("button", { name: "In agent" })).toHaveAttribute("aria-pressed", "true");
      for (const [i, v] of (await read()).entries()) {
        const e = examples[i];
        expect(v.agent, e.id).toMatchObject({ width: 460, height: 740 });
        expect(v.box, e.id).toBeTruthy();
        expect(v.finger, e.id).toBe(null);
        for (const line of [e.ask, e.say]) expect(v.text, e.id).toContain(line);
        if (!canvas) { expect(v, e.id).toMatchObject({ width: 412, inChat: true, panel: undefined }); continue; }
        // A canvas is never in the chat: it is beside it, as high as it, drawn in full.
        expect(v, e.id).toMatchObject({ inChat: false, size: "full", fills: true });
        expect(v.panel, e.id).toMatchObject({ y: v.agent!.y, height: 740 });
        expect(v.panel!.x + v.panel!.width + 12, e.id).toBe(v.agent!.x);
        expect(v.panel!.width, e.id).toBeGreaterThan(560);
        const example = page.locator(`#${e.id}`), card = await smallCard(example);
        await expect(card.getByText("Open beside the chat"), e.id).toBeVisible();
        await expect(card.getByRole("button", { name: OPENED }), e.id).toBeVisible();
        await expect(example.locator(".small"), `${e.id}: an app can do without it`).toContainText("Optional");
        await expect(example.locator(".small iframe"), `${e.id}: the canvas's own card, if it has one`).toHaveCount(OWN_CARD.has(c.id) ? 1 : 0);
      }

      // Under each example, out of the panel: what the agent is told is on the screen. Only in this view.
      for (const e of examples) {
        const knows = page.locator(`#${e.id} .knows`);
        await expect(knows, e.id).toHaveText(/^What your agent knows\s*\S.{9,}$/);
        await expect(knows.locator("xpath=ancestor::*[contains(@class, 'stage')]"), e.id).toHaveCount(0);
      }

      const onPhone = page.getByRole("button", { name: "Phone", exact: true });
      if (canvas) await expect(onPhone, "a canvas is for desktop").toHaveCount(0);
      else {
        await onPhone.click();
        for (const [i, v] of (await read()).entries()) phone(v, examples[i]);
        for (const e of examples) await expect(page.locator(`#${e.id} .knows`), e.id).toBeHidden();
      }

      await page.getByRole("button", { name: "Component", exact: true }).click();
      for (const [i, v] of (await read()).entries()) {
        const e = examples[i];
        expect(v, e.id).toMatchObject({ box: undefined, panel: undefined, finger: null });
        expect(v.text, e.id).not.toContain(e.ask);
        expect(v.frame!.width, e.id).toBeGreaterThan(v.stage - 60);
      }
      expect(problems).toEqual([]);
    });

    test("375 px: nothing scrolls sideways, no serious accessibility issue", async ({ page, browserName }) => {
      test.slow();
      const problems = watch(page);
      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto(address(c));
      const frames = await drawn(page);
      // No room for a canvas: the visitor sees what a user would.
      if (c.surface === "canvas") {
        for (const f of frames) await expect(f.getByText("Open on a computer", { exact: true })).toBeVisible();
        await expect(page.locator(".got:visible"), "nothing to press").toHaveCount(0);
      }
      expect(await sideways(page)).toBe(0);
      await expect.poll(() => badlySized(frames)).toEqual([]);
      if (browserName === "chromium") expect(await serious(page)).toEqual([]);
      expect(problems).toEqual([]);
    });

    test("the code of every example draws what the example shows: React, JavaScript, HTML", async ({ page, context, browserName }) => {
      test.skip(browserName !== "chromium", "the code on the page is the same in every browser");
      test.slow();
      await context.clock.setFixedTime("2026-11-23T10:00:00Z"); // a running job counts the seconds: the same ones on every page
      await mode(page, "light");
      await page.goto(`${address(c)}?view=component`);
      const frames = await drawn(page);
      await expect.poll(() => badlySized(frames)).toEqual([]); // they have settled
      const examples = [];
      for (const [i, e] of examplesOf(c).entries()) {
        await inSight(frames[i]!);
        examples.push({ e, code: await codeOf(page, e.id), shown: await look(frames[i]!) });
      }
      // The code logs every callback, and some are called with nobody touching anything (onValidate).
      const own = (p: string) => c.events.some((x: any) => p.startsWith(`log: ${x.name}`)) || p.startsWith("info: %cDownload the React DevTools");
      const dir = consumer();
      for (const { e, code, shown } of examples) {
        await Promise.all((["react", "js", "html"] as const).map(async (form) => {
          const other = await context.newPage();
          const problems = watch(other);
          await serve(other, form === "html" ? { html: code.html } : await bundle(dir, c, code, form), shown.width);
          await expect(other.locator(`.aui-${c.block}[data-state="ready"]`), `${e.id}, ${form}`).toHaveCount(1);
          // Soft: one example that differs doesn't hide the next.
          await expect.configure({ soft: true }).poll(() => look(other.mainFrame()), `${e.id}, ${form}`).toEqual(shown);
          expect.soft(problems.filter((p) => !own(p)), `${e.id}, ${form}`).toEqual([]);
          await other.close();
        }));
        expect(JSON.parse(code.data), `${e.id}, the data`).toEqual(e.props.data ?? e.props.defaultData);
      }
    });
  });
}

// ---------------------------------------------------------------- the code on the page, run as an app would

const codeOf = (page: Page, id: string) => page.evaluate((example) => Object.fromEntries(["react", "html", "js", "data"]
  .map((k) => [k, document.getElementById(`${example}-code-${k}`)!.textContent!])) as Record<"react" | "html" | "js" | "data", string>, id);

/** Brings the top of a frame into sight, where a page of its own starts: a canvas marks the section the reader is at. */
const inSight = async (frame: Frame) => {
  await (await frame.frameElement()).evaluate((node) => {
    const el = node as Element;
    el.scrollIntoView({ block: "center" });
    if (el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: "start" });
  });
  await frame.evaluate(() => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 100))));
};

/** What a component looks like, as text to compare: its markup (its ids have a number that depends on the page), its state, its size. */
const look = (frame: Frame) => frame.evaluate(async () => {
  await document.fonts.ready;
  const el = document.querySelector<HTMLElement>(".aui[data-state]")!, { width, height } = el.getBoundingClientRect();
  return {
    html: el.innerHTML.replace(/ (id|for|name|aria-(?:labelledby|describedby|controls|owns|activedescendant))="[^"]*"/g, " $1").replace(/url\([^)]*#[^)]*\)/g, "url(#)"), state: el.dataset.state, size: el.dataset.size,
    width: Math.round(width), height: Math.round(height),
  };
});

/** An app's folder: node_modules links to the packed package and to React. */
function consumer() {
  const dir = mkdtempSync(join(tmpdir(), "aui-site-code-"));
  mkdirSync(join(dir, "node_modules/@foldspace_npm"), { recursive: true });
  symlinkSync(join(root, "tests/fixtures/.build/package"), join(dir, "node_modules/@foldspace_npm/agentic-ui"), "dir");
  for (const m of ["react", "react-dom", "@types"]) symlinkSync(join(root, "node_modules", m), join(dir, "node_modules", m), "dir");
  return dir;
}

async function bundle(dir: string, c: any, code: { react: string; js: string }, form: "react" | "js") {
  const entry = join(dir, form === "react" ? "entry.tsx" : "entry.js");
  if (form === "js") writeFileSync(entry, code.js);
  else {
    writeFileSync(join(dir, "example.tsx"), code.react);
    const fn = /export function (\w+)\(/.exec(code.react)![1]!;
    writeFileSync(entry, `import { StrictMode } from "react";\nimport { createRoot } from "react-dom/client";\nimport { ${fn} } from "./example.tsx";\ncreateRoot(document.getElementById("${c.id}")!).render(<StrictMode><${fn} /></StrictMode>);\n`);
  }
  const { outputFiles } = await build({ entryPoints: [entry], bundle: true, write: false, outdir: join(dir, "out"), format: "esm", jsx: "automatic", logLevel: "silent", define: { "process.env.NODE_ENV": '"development"' } });
  const file = (ext: string) => outputFiles.find((f) => f.path.endsWith(ext))!.text;
  return { html: `<link rel="stylesheet" href="/out.css">\n<div id="${c.id}"></div>\n<script type="module" src="/out.js"></script>`, js: file(".js"), css: file(".css") };
}

/** The code on a page of its own, as wide as the example; the package's cdn/ files come from dist/cdn. */
async function serve(page: Page, files: { html: string; js?: string; css?: string }, width: number) {
  const ORIGIN = "http://app.test";
  await page.route(`${ORIGIN}/**`, (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/out.js") return route.fulfill({ body: files.js, contentType: "text/javascript" });
    if (path === "/out.css") return route.fulfill({ body: files.css, contentType: "text/css" });
    return route.fulfill({ contentType: "text/html", body: `<!doctype html>\n<html lang="en-US"><head><meta charset="utf-8"><link rel="icon" href="data:,"><title>An app</title></head><body style="margin:0"><div style="width:${width}px">\n${files.html}\n</div></body></html>` });
  });
  // After the page's route: the last one added answers first.
  await page.route(`${ORIGIN}${json.cdn.base}**`, (route) => {
    const file = new URL(route.request().url()).pathname.slice(json.cdn.base.length);
    return route.fulfill({ body: readFileSync(join(root, "dist/cdn", file)), headers: { "content-type": file.endsWith(".css") ? "text/css" : "text/javascript", "access-control-allow-origin": "*" } });
  });
  await page.goto(`${ORIGIN}/`);
}

test("the React and JavaScript code of every example type-checks against the package", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "the code on the page is the same in every browser");
  test.slow();
  const dir = consumer();
  const files = { ts: [] as string[], js: [] as string[] };
  for (const c of components) {
    await page.goto(address(c));
    for (const e of examplesOf(c)) {
      const code = await codeOf(page, e.id);
      writeFileSync(join(dir, `${c.id}.${e.id}.tsx`), code.react);
      writeFileSync(join(dir, `${c.id}.${e.id}.js`), code.js);
      files.ts.push(`${c.id}.${e.id}.tsx`);
      files.js.push(`${c.id}.${e.id}.js`);
    }
  }
  const tsc = (options: object, list: string[]) => {
    writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "ES2022", module: "ESNext", moduleResolution: "Bundler", lib: ["ES2023", "DOM", "DOM.Iterable"], noEmit: true, skipLibCheck: true, types: [], strict: true, ...options }, files: list }));
    const r = spawnSync(process.execPath, [join(root, "node_modules/typescript/bin/tsc"), "-p", dir], { encoding: "utf8" });
    return `${r.stdout}${r.stderr}`;
  };
  expect(tsc({ jsx: "react-jsx" }, files.ts), "React").toBe("");
  // Plain JavaScript: getElementById may give null, and the snippet says in words that the element is there.
  expect(tsc({ allowJs: true, checkJs: true, strictNullChecks: false }, files.js), "JavaScript").toBe("");
});

// ---------------------------------------------------------------- the other pages, and what every page does

for (const [name, path] of [["the overview", ""], ["Install and use", "start/"], ["For coding agents", "agents/"], ["WebMCP", "webmcp/"]]) {
  for (const m of ["light", "dark"]) {
    test(`${name}, ${m}: no console message, no serious accessibility issue, also at 375 px with no sideways scroll`, async ({ page, browserName }) => {
      test.slow();
      const problems = watch(page);
      await mode(page, m);
      for (const width of [1280, 375]) {
        await page.setViewportSize({ width, height: 812 });
        await page.goto(`${SITE}${path}`);
        const frames = await drawn(page);
        expect(frames.length).toBe(path ? 0 : components.length + 1); // one more at the top
        // A canvas is drawn whole on a computer, not as the box that asks for one.
        for (const f of frames) {
          const { id, size } = await f.evaluate(() => ({ id: new URLSearchParams(location.search).get("component"), size: document.querySelector<HTMLElement>(".aui[data-state]")!.dataset.size }));
          if (components.find((c) => c.id === id).surface === "canvas") expect(size, `${id} at ${width}px`).toBe(width > 375 ? "full" : "compact");
        }
        await expect.poll(() => badlySized(frames)).toEqual([]);
        expect(await sideways(page), `${width}px`).toBe(0);
        if (width > 375 || browserName === "chromium") expect(await serious(page), `${width}px`).toEqual([]);
      }
      expect(problems).toEqual([]);
    });
  }
}

test("a page whose script is slow: its examples are waited for, not counted as none", async ({ page }) => {
  const c = components[0];
  await page.route("**/site.js*", async (route) => { await new Promise((later) => setTimeout(later, 1000)); await route.continue(); });
  await page.goto(address(c), { waitUntil: "commit" });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(c.name);
  expect(await drawn(page)).toHaveLength(examplesOf(c).length);
});

for (const base of ["/", "/agentic-ui/"]) {
  test(`served at ${base}: the pages, their links and the live components`, async ({ page }) => {
    const problems = watch(page);
    await page.route("http://pages.test/**", (route) => {
      const { pathname } = new URL(route.request().url());
      const file = join(root, "site/dist", pathname.slice(base.length), pathname.endsWith("/") ? "index.html" : "");
      const types: Record<string, string> = { html: "text/html", js: "text/javascript", mjs: "text/javascript", css: "text/css", json: "application/json" };
      if (!pathname.startsWith(base)) return route.fulfill({ status: 404, body: "" });
      try { return route.fulfill({ body: readFileSync(file), contentType: types[file.split(".").pop()!] }); } catch { return route.fulfill({ status: 404, body: "" }); }
    });
    await page.goto(`http://pages.test${base}`);
    expect((await drawn(page)).length).toBeGreaterThan(1);
    const c = components[0];
    await page.getByRole("navigation", { name: "Pages" }).getByRole("link", { name: c.name, exact: true }).click();
    await expect(page).toHaveURL(`http://pages.test${base}components/${c.id}/`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(c.name);
    expect(await drawn(page)).toHaveLength(examplesOf(c).length);
    await page.getByRole("link", { name: "Install and use" }).click();
    await expect(page).toHaveURL(`http://pages.test${base}start/`);
    await page.getByRole("link", { name: "Agentic-UI" }).click();
    await expect(page).toHaveURL(`http://pages.test${base}`);
    expect(problems).toEqual([]);
  });
}

test.describe("a component's page", () => {
  const confirm = components.find((c) => c.name === "Confirm");

  test("by keyboard: skip the menu, the toolbar, into the live component and out, the code tabs", async ({ page, browserName }) => {
    // Safari moves focus to links and buttons with Option+Tab.
    const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
    const focused = () => page.evaluate(() => document.activeElement?.textContent?.trim().slice(0, 40) || document.activeElement?.tagName);
    const ring = () => page.evaluate(() => { const s = getComputedStyle(document.activeElement!); return s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0; });
    const until = async (done: () => Promise<boolean>) => {
      for (let i = 0; i < 60; i++) {
        if (await done()) return;
        await page.keyboard.press(tab);
        if (await page.evaluate(() => !!document.activeElement && !["BODY", "IFRAME"].includes(document.activeElement.tagName))) expect(await ring(), `a visible focus on ${await focused()}`).toBe(true);
      }
      throw new Error(`never reached; the focus is on ${await focused()}`);
    };
    await page.goto(address(confirm));
    const [frame] = await drawn(page);
    await page.keyboard.press(tab);
    expect(await focused()).toBe("Skip to the page");
    await page.keyboard.press("Enter");
    await until(async () => (await focused()) === "Loading");
    await page.keyboard.press("Enter");
    await expect(frame!.locator(".aui")).toHaveAttribute("data-state", "loading");
    expect(await focused(), "the focus stays on the button").toBe("Loading");
    await page.keyboard.press(browserName === "webkit" ? "Alt+Shift+Tab" : "Shift+Tab");
    await page.keyboard.press("Space");
    await expect(frame!.locator(".aui")).toHaveAttribute("data-state", "ready");

    await until(async () => frame!.evaluate(() => document.activeElement?.textContent === "Add 5 seats"));
    await page.keyboard.press("Enter");
    await expect(frame!.locator(".aui [data-phase=done]")).toBeVisible();
    await until(async () => (await focused()) === "React");
    await page.keyboard.press("ArrowRight");
    expect(await focused()).toBe("HTML, Vue");
    await expect(page.locator("#add-seats-code-html")).toBeVisible();
    await expect(page.locator("#add-seats-code-react")).toBeHidden();
    await page.keyboard.press("End");
    expect(await focused()).toBe("What the agent sends");
    await page.keyboard.press("ArrowRight");
    expect(await focused()).toBe("React");
    await page.keyboard.press("ArrowLeft");
    expect(await focused()).toBe("What the agent sends");
    await page.keyboard.press(tab);
    expect(await focused()).toBe("Copy");
    await page.keyboard.press(tab);
    expect(await page.evaluate(() => document.activeElement?.id)).toBe("add-seats-code-data");
  });

  test("what the app gets shows under the example, and the frame follows the component's new height", async ({ page }) => {
    await page.goto(address(confirm));
    const [frame] = await drawn(page);
    const got = page.locator("#add-seats .got");
    await expect(got).toContainText("Press Add 5 seats or Cancel");
    const before = await frame!.evaluate(() => innerHeight);
    await frame!.getByRole("button", { name: "Add 5 seats" }).click();
    await expect(got.locator("p")).toHaveText("Your app gets onSubmit with:");
    expect(JSON.parse((await got.locator("pre").textContent())!)).toEqual({ confirmed: true });
    await expect.poll(() => frame!.evaluate(() => innerHeight)).toBeLessThan(before);
    await expect.poll(() => badlySized([frame!])).toEqual([]);
    // The link on the done line leads into an app: nothing opens here.
    await page.waitForTimeout(600);
    await frame!.getByRole("link", { name: "Billing" }).click();
    expect(page.url()).toContain("/components/confirm/");
    // A choice in the toolbar starts the example again.
    await page.getByRole("button", { name: "Ready", exact: true }).click();
    await expect(frame!.getByRole("button", { name: "Add 5 seats" })).toBeVisible();
    await expect(got.locator("p")).toContainText("Press Add 5 seats or Cancel");
    await frame!.getByRole("button", { name: "Cancel" }).click();
    await expect(got.locator("p")).toHaveText("Your app gets onCancel, with nothing in it.");
    await expect(got.locator("pre")).toBeHidden();
    // Without "press this" the place shows up with the first call.
    await expect(page.locator("#send .got")).toBeHidden();
    const send = page.frames().find((f) => f.url().includes("example=send"))!;
    await send.getByRole("button", { name: "Not yet" }).click();
    await expect(page.locator("#send .got")).toBeVisible();
  });

  test("the server doesn't answer: the card says so, Check for me finds out, and the agent's line follows", async ({ page }) => {
    const problems = watch(page);
    for (const [name, pick, send, done] of [
      ["Picker", "Thu, Dec 3", "Move delivery", "Delivery moved to"],
      ["FormApproval", "", "Send refund", "Refund sent"],
      ["Confirm", "", "Pay $4,180.00", "Invoice paid"],
    ] as const) {
      await page.goto(address(components.find((c) => c.name === name)));
      await drawn(page);
      const example = page.locator("#no-answer"), knows = example.locator(".knows span");
      const frame = page.frames().find((f) => f.url().includes("example=no-answer"))!;
      const said = [await knows.textContent()];
      /** The line changes after each step, to something it didn't say before. */
      const changed = async (step: string) => {
        await expect.poll(async () => said.includes(await knows.textContent()), `${name}: ${step}`).toBe(false);
        said.push(await knows.textContent());
      };
      if (pick) await frame.getByRole("radio", { name: pick }).check();
      await frame.getByRole("button", { name: send }).click();
      await expect(frame.getByText("We don't know if it went through")).toBeVisible();
      await expect(frame.getByRole("button", { name: /again/i }), "no second try before a check").toHaveCount(0);
      await changed("not confirmed");
      await frame.getByRole("button", { name: "Check for me" }).click();
      await expect(frame.getByText(done)).toBeVisible();
      await changed("done");
      await expect(example.locator(".got p")).toHaveText("Your app gets onCheck with:");
    }
    expect(problems).toEqual([]);
  });

  test("two of them fail: the card names them, and a second try is only for those two", async ({ page }) => {
    const problems = watch(page);
    for (const [name, id, send, part, done] of [
      ["FormApproval", "two-fail", "Send 7 invites", "5 of 7 done", "7 invites sent"],
      ["Confirm", "two-fail", "Remove 7 people", "5 of 7 done", "7 people removed"],
      ["Checklist", "some-fail", "Import 5 contacts", "3 of 5 done", "5 contacts imported"],
    ] as const) {
      const c = components.find((x) => x.name === name);
      await page.goto(address(c));
      await drawn(page);
      const example = page.locator(`#${id}`), frame = page.frames().find((f) => f.url().includes(`example=${id}`))!;
      const { returns } = examplesOf(c).find((e) => e.id === id), failed: any[] = returns.fails ?? returns.submit.failed;
      await frame.getByRole("button", { name: send }).click();
      await expect(frame.getByText(part)).toBeVisible();
      for (const f of failed) {
        await expect(frame.getByRole("listitem").filter({ hasText: f.label })).toContainText(f.reason);
        await expect(example.locator(".knows")).toContainText(f.label);
      }
      await frame.getByRole("button", { name: "Try these 2 again" }).click();
      await expect(frame.getByText(done)).toBeVisible();
      await expect.poll(async () => JSON.parse((await example.locator(".got pre").textContent())!), name)
        .toMatchObject({ retry: true, [name === "Checklist" ? "selected" : "only"]: failed.map((f) => f.id) });
    }
    expect(problems).toEqual([]);
  });

  test("the rows that fail are ones the user sent: without them, all of it goes through", async ({ page }) => {
    const checklist = components.find((c) => c.name === "Checklist");
    await page.goto(address(checklist));
    await drawn(page);
    const frame = page.frames().find((f) => f.url().includes("example=some-fail"))!;
    for (const f of examplesOf(checklist).find((e) => e.id === "some-fail").returns.fails) await frame.getByRole("checkbox", { name: f.label }).uncheck();
    await frame.getByRole("button", { name: "Import 3 contacts" }).click();
    await expect(frame.getByText("3 contacts imported")).toBeVisible();
  });

  for (const width of [1440, 375]) test(`the overview at ${width} px: no tile moves while the examples load, or when one gets higher later`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width, height: 900 });
    let load!: () => void;
    const held = new Promise<void>((done) => { load = done; });
    await page.route("**/site.js", async (route) => { await held; await route.continue(); }); // it adds the examples
    /** Each tile's place and size on the page, and its link's. */
    const places = () => page.evaluate(() => [...document.querySelectorAll(".tile, .tile h3 a")].map((el) => {
      const b = el.getBoundingClientRect();
      return [el.textContent!.trim(), ...[b.left, b.top + scrollY, b.width, b.height].map(Math.round)].join(" ");
    }));
    await page.goto(SITE, { waitUntil: "commit" });
    await page.waitForFunction((n) => document.styleSheets.length > 0 && document.querySelectorAll(".tile").length === n, components.length);
    const first = await places();
    expect(await page.locator("iframe").count(), "no example yet").toBe(0);
    load();
    await expect(page.locator(".live iframe")).toHaveCount(components.length + 1); // and the one at the top
    const frames = await drawn(page);
    expect(await places()).toEqual(first);

    // A component that grows: an open menu, an answer, or its next version.
    await frames[1]!.evaluate(() => { document.getElementById("root")!.append(Object.assign(document.createElement("p"), { style: "height: 900px" })); });
    await expect.poll(() => frames[1]!.evaluate(() => innerHeight)).toBeGreaterThan(900);
    expect(await places()).toEqual(first);
    expect(await sideways(page)).toBeLessThanOrEqual(0);
    // What doesn't fit scrolls in its tile, with the keyboard too; where everything fits there is no extra tab stop.
    const box = page.locator(".tile").first().getByRole("group", { name: "a live example" });
    await box.focus();
    await expect(box).toBeFocused();
    await page.keyboard.press("End");
    await expect.poll(() => box.evaluate((el) => el.scrollTop)).toBeGreaterThan(300);
    expect(await page.locator(".room").evaluateAll((all) => all.filter((el) => el.hasAttribute("tabindex") !== el.scrollHeight > el.clientHeight).length)).toBe(0);
    expect(await serious(page)).toEqual([]);
  });

  test("the view stays from page to page and is in the address, also after a reload and from the overview", async ({ page }) => {
    const view = (name: string) => page.getByRole("group", { name: "View" }).getByRole("button", { name, exact: true });
    const go = (name: string) => page.getByRole("navigation", { name: "Pages" }).getByRole("link", { name, exact: true }).click();
    await page.goto(address(confirm));
    await expect(view("In agent")).toHaveAttribute("aria-pressed", "true");
    await view("Phone").click();
    await expect(page).toHaveURL(/\/components\/confirm\/\?view=phone$/);
    await go("Chart");
    await expect(page).toHaveURL(/\/components\/chart\/\?view=phone$/);
    await expect(view("Phone")).toHaveAttribute("aria-pressed", "true");
    await page.reload();
    await expect(view("Phone")).toHaveAttribute("aria-pressed", "true");
    await go("ReportCanvas"); // a canvas has no Phone view
    await expect(view("In agent")).toHaveAttribute("aria-pressed", "true");
    await view("Component").click();
    await go("Overview");
    await page.locator("main").getByRole("link", { name: /^Picker/ }).click();
    await expect(page).toHaveURL(/\/components\/picker\/\?view=component$/);
    await expect(view("Component")).toHaveAttribute("aria-pressed", "true");
    await page.goto(`${address(confirm)}?view=nonsense`);
    await expect(view("In agent")).toHaveAttribute("aria-pressed", "true");
  });

  test("the bar has the view and the state, and nothing else", async ({ page }) => {
    await page.goto(address(confirm));
    const bar = page.getByRole("group", { name: "How the examples look" });
    await expect(bar.getByRole("button")).toHaveText(["In agent", "Phone", "Component", "Ready", "Loading", "Empty", "Error"]);
    await expect(bar.getByRole("group")).toHaveCount(2);
    await expect(bar.getByRole("button", { name: "In agent" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: /^(light|dark)/i }), "light or dark is there once").toHaveCount(1);
  });

  test("the theme: in the header, on every example of every page, and remembered", async ({ page }) => {
    test.slow();
    const problems = watch(page);
    await page.goto(address(confirm));
    const frames = await drawn(page), standard = await frames[0]!.evaluate(primary);
    // Every page's frames are drawn before a poll starts: that may take more than its five seconds.
    const colors = async (of: Frame[]) => new Set(await Promise.all(of.map((f) => f.evaluate(primary))));
    const button = page.getByRole("button", { name: "Theme", exact: true }), menu = page.getByRole("group", { name: "Theme" });
    await expect(menu).toBeHidden();
    await button.click();
    await expect(menu.getByRole("button")).toHaveText(["Default", "Teal", "Orange", "Violet"]);
    await expect(menu.getByRole("button", { name: "Default" })).toHaveAttribute("aria-pressed", "true");
    expect(await serious(page)).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await theme(page, "Teal");
    await expect(menu).toBeHidden();
    await expect.poll(() => colors(frames)).toEqual(new Set([expect.not.stringMatching(`^${standard}$`)]));
    const teal = await colors(frames);
    await page.getByRole("navigation", { name: "Pages" }).getByRole("link", { name: "Chart", exact: true }).click();
    await expect(page).toHaveURL(/\/chart\//);
    const another = await drawn(page);
    await expect.poll(() => colors(another), "another component").toEqual(teal);
    await page.goto(SITE);
    const overview = await drawn(page);
    await expect.poll(() => colors(overview), "the overview").toEqual(teal);
    await button.click();
    await expect(menu.getByRole("button", { name: "Teal" })).toHaveAttribute("aria-pressed", "true");
    await menu.getByRole("button", { name: "Default" }).click();
    await page.evaluate(() => localStorage.setItem("theme", "red; nonsense"));
    await page.reload();
    const reloaded = await drawn(page);
    await expect.poll(() => colors(reloaded), "a saved value that is none of them").toEqual(new Set([standard]));
    expect(problems).toEqual([]);
  });

  test("in the agent, the panel's edge can be dragged, and the component follows", async ({ page }) => {
    const problems = watch(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(address(confirm));
    const [frame] = await drawn(page);
    const agent = page.locator("#add-seats .agent"), grip = page.locator("#add-seats").getByRole("separator", { name: "Width of the agent" });
    const width = () => agent.evaluate((el) => Math.round(el.getBoundingClientRect().width));
    const inside = () => frame!.evaluate(() => Math.round(document.querySelector(".aui")!.getBoundingClientRect().width));
    await frame!.evaluate(() => { (window as any).same = true; });
    await grip.scrollIntoViewIfNeeded();
    const shown = grip.locator("output");
    await expect(shown).toBeHidden();

    const edge = async () => { const b = (await grip.boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
    const at = await edge();
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await page.mouse.move(at.x + 50, at.y, { steps: 5 });
    // The panel is in the middle, so both its sides move, and the edge stays under the pointer.
    expect(await width()).toBe(560);
    await expect(shown).toHaveText("560 px");
    await expect(shown).toBeVisible();
    await expect.poll(inside, "while dragging").toBe(512);
    expect(Math.abs((await edge()).x - at.x - 50)).toBeLessThanOrEqual(1);
    await page.mouse.move(at.x - 600, at.y, { steps: 5 }); // over the frame and out on the other side
    expect(await width(), "never under 360").toBe(360);
    await page.mouse.move(1430, at.y, { steps: 5 }); // inside the window: past its edge, Playwright's Firefox says the pointer is at 0
    const most = await width();
    expect(most, "up to what fits").toBeGreaterThan(900);
    expect(await sideways(page)).toBe(0);
    await page.mouse.up();
    await page.mouse.move(at.x, at.y);
    expect(await width(), "let go").toBe(most);
    await expect(page.locator("#delete .agent"), "only this example's").toHaveCSS("width", "460px");

    await grip.dblclick();
    expect(await width()).toBe(460);
    await expect.poll(inside).toBe(412);

    await grip.focus();
    await page.keyboard.press("ArrowRight");
    expect(await width()).toBe(470);
    await expect(grip).toHaveAttribute("aria-valuenow", "470");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    expect(await width()).toBe(450);
    await page.keyboard.press("Home");
    expect(await width()).toBe(360);
    await page.keyboard.press("End");
    expect(await width()).toBe(most);
    await expect(grip).toHaveAttribute("aria-valuemax", String(most));
    await expect(grip, "a finger drags it, and doesn't scroll the page").toHaveCSS("touch-action", "none");
    expect(await frame!.evaluate(() => (window as any).same), "the same frame all the time").toBe(true);

    for (const name of ["Phone", "Component"]) {
      await page.getByRole("button", { name, exact: true }).click();
      await expect(grip, name).toBeHidden();
    }
    expect(problems).toEqual([]);
  });

  test("with a canvas, the edge is between the two, and both stay in sight", async ({ page }) => {
    const report = components.find((c) => c.name === "ReportCanvas");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(address(report));
    await drawn(page);
    const example = page.locator(`#${examplesOf(report)[0].id}`), grip = example.getByRole("separator", { name: "Width of the agent" });
    const box = async (s: string) => (await example.locator(s).boundingBox())!;
    const before = { panel: await box(".panel"), agent: await box(".agent") };
    await grip.scrollIntoViewIfNeeded();
    const b = (await grip.boundingBox())!, x = b.x + b.width / 2, y = b.y + 200;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 60, y, { steps: 4 });
    expect((await box(".agent")).width).toBeCloseTo(520, 0);
    expect((await box(".panel")).width).toBeCloseTo(before.panel.width - 60, 0);
    await page.mouse.move(x - 1200, y, { steps: 4 });
    await page.mouse.up();
    expect((await box(".panel")).width, "the canvas keeps 360").toBeCloseTo(360, 0);
    await page.setViewportSize({ width: 1240, height: 900 });
    const [panel, agent] = [await box(".panel"), await box(".agent")];
    expect(panel.width, "also in a smaller window").toBeGreaterThanOrEqual(359);
    expect(panel.x + panel.width).toBeLessThan(agent.x);
    expect(await sideways(page)).toBe(0);
    await grip.focus();
    await page.keyboard.press("Home");
    await page.keyboard.press("ArrowLeft"); // the edge goes to the left, and the agent gets wider
    expect((await box(".agent")).width).toBeCloseTo(370, 0);
  });

  test("the agent over the whole window, and back with Escape or its button, with everything the user typed", async ({ page }) => {
    const problems = watch(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(address(components.find((c) => c.name === "FormApproval")));
    const [frame] = await drawn(page);
    const example = page.locator("#new-deal"), button = example.getByRole("button", { name: "Agent in full screen" });
    const field = frame!.getByRole("textbox", { name: "Deal name" });
    await frame!.getByRole("button", { name: "Edit Deal name" }).click(); // in a chat a filled field is a line first
    await field.fill("Typed by the user");
    const stage = () => example.locator(".stage").boundingBox();
    await button.scrollIntoViewIfNeeded();
    const before = { stage: await stage(), y: await page.evaluate(() => scrollY) };

    await button.click();
    expect(await stage()).toEqual({ x: 0, y: 0, width: 1280, height: 800 });
    await expect(button).toHaveAttribute("aria-pressed", "true");
    // One column of 600 px in the middle: the component, and the message box under the chat.
    const inside = await frame!.evaluate(() => document.querySelector(".aui")!.getBoundingClientRect().width);
    expect(inside).toBe(600);
    const messages = (await example.locator(".box").boundingBox())!, talk = (await example.locator(".talk").boundingBox())!;
    expect(messages).toMatchObject({ x: 340, width: 600 });
    expect(messages.y).toBeGreaterThanOrEqual(talk.y + talk.height);
    expect(messages.y + messages.height).toBeLessThan(800);
    await expect(example.getByRole("separator")).toBeHidden();
    // The page behind it is out of reach.
    for (const s of ["header.top", ".tools", "#new-deal .tabs", "#edit-contact"]) expect(await page.locator(s).evaluate((el) => !!el.closest("[inert]")), s).toBe(true);

    // Escape in the component's own frame.
    await field.press("Escape");
    await expect.poll(stage).toEqual(before.stage);
    await expect(button).toBeFocused();
    await expect(button).toHaveAttribute("aria-pressed", "false");
    expect(await page.evaluate(() => scrollY)).toBe(before.y);
    await expect(page.locator("[inert]")).toHaveCount(0);
    await expect(field).toHaveValue("Typed by the user");
    // Escape on the page, and the button.
    await page.keyboard.press("Enter");
    expect((await stage())!.height).toBe(800);
    await page.keyboard.press("Escape");
    expect(await stage()).toEqual(before.stage);
    await button.click();
    await button.click();
    expect(await stage()).toEqual(before.stage);
    await expect(button).toBeFocused();
    await expect(field).toHaveValue("Typed by the user");

    for (const name of ["Phone", "Component"]) {
      await page.getByRole("button", { name, exact: true }).click();
      await expect(button, name).toBeHidden();
    }
    expect(problems).toEqual([]);
  });

  test("the agent over the whole window, with a field the user changed: no serious accessibility issue", async ({ page }) => {
    await page.goto(address(components.find((c) => c.name === "FormApproval")));
    const [frame] = await drawn(page);
    await frame!.getByRole("button", { name: "Edit Deal name" }).click();
    await frame!.getByRole("textbox", { name: "Deal name" }).fill("Typed by the user");
    await page.locator("#new-deal").getByRole("button", { name: "Agent in full screen" }).click();
    expect(await serious(page)).toEqual([]);
  });

  test("an Escape the component has its own use for doesn't leave full screen; the next one does", async ({ page }) => {
    await page.goto(address(components.find((c) => c.name === "Checklist")));
    const [frame] = await drawn(page);
    const example = page.locator("#invoice"), stage = example.locator(".stage"), search = frame!.getByRole("searchbox");
    await example.getByRole("button", { name: "Agent in full screen" }).click();
    await search.fill("ridge");
    await search.press("Escape");
    await expect(search).toHaveValue("");
    await page.waitForTimeout(200); // a message from the frame would have come by now
    await expect(stage).toHaveClass(/full/);
    await search.press("Escape");
    await expect(stage).not.toHaveClass(/full/);
  });

  test("a canvas in full screen: the chat on one side, the canvas in all the rest", async ({ page }) => {
    const form = components.find((c) => c.name === "FormCanvas");
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(address(form));
    await drawn(page);
    const example = page.locator("#event"), button = example.getByRole("button", { name: "Agent in full screen" });
    const field = page.frames().find((f) => f.url().includes("example=event"))!.getByRole("textbox").first();
    await field.fill("Harvest dinner");
    await button.click();
    const panel = (await example.locator(".panel").boundingBox())!, agent = (await example.locator(".agent").boundingBox())!;
    expect(agent).toEqual({ x: 820, y: 0, width: 460, height: 800 });
    expect(panel).toEqual({ x: 0, y: 0, width: 820, height: 800 });
    // Closed, the chat has the window; open again, it is as it was.
    await example.locator(".panel").getByRole("button", { name: "Close" }).click();
    expect((await example.locator(".agent").boundingBox())!.width).toBe(1280);
    await (await smallCard(example)).getByRole("button", { name: OPEN }).click();
    await expect(field).toHaveValue("Harvest dinner");
    // The chat can be out of sight when Escape comes: the focus goes to a button that is there.
    await example.locator(".panel").getByRole("button", { name: "Full screen" }).click();
    await page.keyboard.press("Escape");
    await expect(example.locator(".stage")).not.toHaveClass(/full/);
    await expect(example.locator(".panel").getByRole("button", { name: "Full screen" })).toBeFocused();
    await expect(field).toHaveValue("Harvest dinner");
  });

  test("alone, the width handle makes every example narrower", async ({ page }) => {
    await page.goto(address(confirm));
    const handle = page.getByRole("slider", { name: "Width" });
    await expect(page.locator(".width")).toBeHidden();
    await page.getByRole("button", { name: "Component", exact: true }).click();
    const [frame] = await drawn(page);
    const full = await frame!.evaluate(() => innerWidth);
    expect(full).toBeGreaterThan(700);
    await handle.fill("420");
    await expect.poll(() => frame!.evaluate(() => innerWidth)).toBe(420);
    await expect(page.locator(".width output")).toHaveText("420 px");
    await handle.press("End");
    await expect.poll(() => frame!.evaluate(() => innerWidth)).toBe(full);
  });

  test("a canvas closes and opens from its card in the chat, keeps what was typed, and covers the chat in full screen", async ({ page }) => {
    const form = components.find((c) => c.name === "FormCanvas");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(address(form));
    await drawn(page);
    const example = page.locator("#event"), panel = example.locator(".panel"), agent = example.locator(".agent");
    const frame = page.frames().find((f) => f.url().includes("example=event"))!;
    const field = frame.getByRole("textbox").first();
    await field.fill("Harvest dinner");
    const card = await smallCard(example), opened = card.getByRole("button", { name: OPENED }), reopen = card.getByRole("button", { name: OPEN });
    await expect(opened).toHaveAttribute("aria-disabled", "true");
    await opened.press("Enter");
    await expect(panel, "it only opens").toBeVisible();
    await panel.getByRole("button", { name: "Close" }).click();
    await expect(panel).toBeHidden();
    await expect(reopen).toBeFocused();
    await reopen.press("Enter");
    await expect(panel).toBeVisible();
    await expect(opened, "the button the user pressed keeps the focus").toBeFocused();
    await expect(field).toHaveValue("Harvest dinner");
    const whole = panel.getByRole("button", { name: "Full screen" });
    await whole.click();
    await expect(agent).toBeHidden();
    await expect(whole).toHaveAttribute("aria-pressed", "true");
    await whole.click();
    await expect(agent).toBeVisible();
    await panel.getByRole("button", { name: "Close" }).click();
    await expect(reopen).toBeFocused();
    await expect(page.locator("#vendor .panel"), "only this example's").toBeVisible();

    // No room for both: the canvas is over the chat, and closing it shows the chat again.
    await page.setViewportSize({ width: 1000, height: 900 });
    await reopen.click();
    await expect(panel).toBeVisible();
    await expect(agent).toBeHidden();
    await expect(field).toHaveValue("Harvest dinner");
    await expect(panel.getByRole("button", { name: "Close" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(agent).toBeVisible();
    await expect(reopen).toBeFocused();
    expect(await sideways(page)).toBe(0);
    // On the visitor's own phone a canvas has no room, and says so.
    await page.setViewportSize({ width: 375, height: 812 });
    await expect(page.locator("#vendor .agent .live iframe")).toHaveCount(1);
    await expect(page.locator("#vendor .panel")).toBeHidden();
    await expect(page.locator("#vendor .small")).toBeHidden();
    await page.locator("#vendor .agent .live iframe").scrollIntoViewIfNeeded(); // it moved, so it loads when it comes near the screen
    await expect(page.frameLocator("#vendor .agent .live iframe").getByText("Open on a computer", { exact: true })).toBeVisible();
  });

  test("a canvas's own small card: in the chat's look, and the agent is told when the canvas is closed", async ({ page }) => {
    test.slow();
    const problems = watch(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const id of OWN_CARD) {
      const c = components.find((x) => x.id === id), [first] = examplesOf(c);
      await page.goto(address(c));
      await drawn(page);
      const example = page.locator(`#${first.id}`), knows = example.locator(".knows span"), card = example.frameLocator(".small iframe");
      const open = card.getByRole("button", { name: OPEN });
      await example.locator(".small").scrollIntoViewIfNeeded();
      await expect(card.getByRole("button", { name: OPENED }), id).toBeVisible();
      // Where the chat's text starts (the frame has 4 px around it), and as high as it is.
      await expect.poll(async () => (await example.locator(".small iframe").boundingBox())!.height, id).toBeLessThan(90);
      const own = (await example.locator(".small iframe").boundingBox())!, say = (await example.locator(".say").boundingBox())!;
      expect(Math.abs(own.x + 4 - say.x), id).toBeLessThanOrEqual(1);
      const canvas = (await knows.textContent())!;
      expect(canvas, id).toBeTruthy();
      await example.locator(".panel").getByRole("button", { name: "Close" }).click();
      await expect(open, id).toBeVisible();
      await expect(knows, id).not.toHaveText(canvas);
      // Dark, so drawn again: still closed.
      await page.getByRole("button", { name: "Dark mode" }).click();
      await expect(card.locator("html"), id).toHaveAttribute("style", /dark/);
      await open.click();
      await expect(example.locator(".panel"), id).toBeVisible();
      await expect(knows, id).toHaveText(canvas);
      await page.getByRole("button", { name: "Light mode" }).click();
    }
    expect(problems).toEqual([]);
  });

  test("a menu that opens over the component's edge makes the frame higher, and lower again when it closes", async ({ page }) => {
    await page.goto(address(confirm));
    const [frame] = await drawn(page);
    await expect.poll(() => badlySized([frame!])).toEqual([]);
    const before = await frame!.evaluate(() => innerHeight);
    await frame!.evaluate(() => {
      const menu = Object.assign(document.createElement("div"), { id: "menu" });
      menu.style.cssText = "position: absolute; top: 100%; height: 300px; width: 10px";
      document.querySelector(".aui")!.append(menu);
    });
    await expect.poll(() => frame!.evaluate(() => innerHeight)).toBeGreaterThan(before + 250);
    await frame!.evaluate(() => document.getElementById("menu")!.remove());
    await expect.poll(() => frame!.evaluate(() => innerHeight)).toBe(before);
  });

  test("Copy takes the code that is open; with no clipboard it selects it", async ({ page }) => {
    await page.addInitScript(() => {
      (window as any).copied = [];
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (t: string) => { if ((window as any).refuse) throw new Error("no"); (window as any).copied.push(t); } } });
    });
    await page.clock.install(); // "Copied" stays 1.5 seconds: the test's own, or a slow machine looks too late
    await page.goto(address(confirm));
    await page.clock.pauseAt(Date.now() + 60_000);
    const example = page.locator("#delete"), copy = example.locator(".copy");
    await copy.click();
    await expect(copy).toHaveText("Copied");
    await page.clock.runFor(1000);
    await copy.click(); // again: the time starts again
    await page.clock.runFor(1000);
    await expect(copy).toHaveText("Copied");
    await page.clock.runFor(600);
    await expect(copy).toHaveText("Copy");
    await example.getByRole("tab", { name: "JavaScript" }).click();
    await copy.click();
    const code = await codeOf(page, "delete");
    expect(await page.evaluate(() => (window as any).copied)).toEqual([code.react, code.react, code.js]);
    await page.evaluate(() => { (window as any).refuse = true; });
    await copy.click();
    await expect(copy).toHaveText("Selected");
    expect((await page.evaluate(() => getSelection()!.toString())).trim().slice(0, 40)).toBe(code.js.slice(0, 40));
  });

  test("light or dark: the system's at first, then the visitor's choice, on every page and in the examples", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto(address(confirm));
    const look = () => page.evaluate(() => document.documentElement.dataset.mode);
    expect(await look()).toBe("dark");
    const [frame] = await drawn(page);
    await page.getByRole("button", { name: "Light mode" }).click();
    expect(await look()).toBe("light");
    await expect.poll(() => frame!.evaluate(() => document.documentElement.style.colorScheme)).toBe("light");
    await page.goto(SITE);
    expect(await look()).toBe("light");
    await expect(page.getByRole("button", { name: "Dark mode" })).toBeVisible();
  });

  test("the search narrows the menu", async ({ page }) => {
    await page.goto(address(confirm));
    const links = page.locator("nav [data-group] a:visible");
    await expect(links).toHaveCount(components.length);
    await page.getByRole("searchbox", { name: "Search components" }).fill("  CONF ");
    await expect(links).toHaveText(["Confirm"]);
    await expect(page.locator("nav [data-group]:visible")).toHaveCount(1);
    await page.getByRole("searchbox").fill("");
    await expect(links).toHaveCount(components.length);
  });
});
