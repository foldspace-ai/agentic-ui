// What an agent that reads only llms-full.txt or the package's AGENTS.md needs to write working code, with no guessing: every
// CDN file with its URL and hash, a canvas's edits in both ways and a saved answer as code, what happens to a prop you
// leave out or remove, what onDataChange gets, and the framework pages inside the package.
import { createElement, act } from "react";
import { createRoot } from "react-dom/client";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as core from "../../src/index.ts";
import { SIZE } from "../../src/core/define.ts";
import { KpiTiles as ReactKpiTiles } from "../../src/react/index.ts";
import { fixtures } from "../../src/testing/index.ts";

const read = (f: string) => readFileSync(f, "utf8");
const FILES = ["dist/llms-full.txt", "dist/AGENTS.md"];
const json = JSON.parse(read("dist/components.json"));
const pages = readdirSync("docs/agents").filter((f) => f.endsWith(".md"));
const still = { theme: { motion: "none" as const } };

afterEach(() => { document.body.innerHTML = ""; });

describe("llms-full.txt and AGENTS.md: the CDN files", () => {
  it.each(FILES)("%s: each file with its URL and its hash", (f) => {
    expect(Object.keys(json.cdn.files)).toContain("agentic-ui-inline.mjs");
    for (const [name, url] of Object.entries<string>(json.cdn.files)) {
      const row = read(f).split("\n").find((l) => l.startsWith("|") && l.includes(`\`${url}\``));
      expect(row, name).toContain(`\`${json.cdn.integrity[name]}\``);
    }
  });
});

describe("a canvas's edits, both ways", () => {
  const block = () => [...read("docs/sections/inside-your-agent.md").matchAll(/```js\n([\s\S]*?)\n```/g)].map((m) => m[1]!).find((c) => c.includes("OnboardingCanvas"))!;

  it.each(FILES)("%s has the code", (f) => {
    expect(block()).toBeTruthy();
    expect(read(f)).toContain(block());
  });

  it("the code does what it says: the user's tick reaches the agent; the agent's edit shows, but not a done it can't set", () => {
    const body = block().replace(/^import .*\n/m, "").split("\n}\n")[0]! + "\n}\nreturn openGuide;";
    const openGuide = new Function("OnboardingCanvas", body)(core.OnboardingCanvas);
    const el = document.body.appendChild(document.createElement("div"));
    const steps = [{ id: "a", title: "First", done: false }, { id: "b", title: "Second", done: false }];
    const tell = vi.fn();
    const agentEdits = openGuide(el, { title: "T", steps, current: "a" }, tell);
    const done = () => [...el.querySelectorAll("[data-step]")].map((s) => s.getAttribute("data-state"));

    el.querySelector<HTMLElement>('[data-step="a"] .aui-onboarding__markDone')!.click();
    expect(tell).toHaveBeenCalledTimes(1);
    expect(tell.mock.calls[0]![0]).toMatchObject({ steps: [{ id: "a", done: true }, { id: "b", done: false }], current: "b" });
    expect(done()).toEqual(["done", "todo"]);

    agentEdits({ title: "Shorter", steps: [{ id: "a", title: "First", done: false }, { id: "b", title: "Second, reworded", done: true }, { id: "c", title: "New", done: true }], current: "b" });
    expect(el.textContent).toContain("Shorter");
    expect(el.textContent).toContain("Second, reworded");
    expect(done()).toEqual(["done", "todo", "todo"]);
    expect(tell, "the agent's own edit isn't sent back to it").toHaveBeenCalledTimes(1);
  });
});

describe("a saved answer", () => {
  const block = () => [...read("docs/sections/inside-your-agent.md").matchAll(/```js\n([\s\S]*?)\n```/g)].map((m) => m[1]!).find((c) => c.includes("answer:"))!;

  it.each(FILES)("%s has the code", (f) => {
    expect(block()).toBeTruthy();
    expect(read(f)).toContain(block());
  });

  it.each([["confirm", "5 seats added"], ["cancel", "Cancelled. Nothing changed."]])("the code does what it says: %s, and after a reload the card shows the answer, with nothing to press", (button, line) => {
    const run = () => {
      document.body.innerHTML = ""; // a new page
      new Function("Confirm", block().replace(/^import .*\n/m, ""))(core.Confirm);
      return document.querySelector(".aui-confirm")!;
    };
    localStorage.clear();
    const first = run();
    expect(first.querySelectorAll("button")).toHaveLength(2);
    first.querySelector<HTMLElement>(`.aui-confirm__${button}`)!.click();
    expect(first.textContent).toContain(line);
    const again = run();
    expect(again.textContent).toContain(line);
    expect(again.querySelectorAll("button")).toHaveLength(0);
    localStorage.clear();
  });
});

/** A section's text and its one example, as a function of the components it imports. */
const page = (file: string) => {
  const text = read(`docs/sections/${file}`), [block, ...more] = [...text.matchAll(/```js\n([\s\S]*?)\n```/g)].map((m) => m[1]!);
  return { text, block: block!, more, run: () => new Function(...Object.keys(core), block!.replace(/^import .*\n/m, ""))(...Object.values(core)) };
};

describe("sizes", () => {
  const { text, block, more, run } = page("sizes.md");

  it.each(FILES)("%s has the page, with its one example", (f) => {
    expect(more).toEqual([]);
    expect(read(f)).toContain("\n## Sizes\n");
    expect(read(f)).toContain(block);
  });

  it("says that canvases are for desktop, what shows without room, and that the chat box is optional", () => {
    for (const x of ["Canvases are for desktop", `"${core.ReportCanvas.def.labels.onComputer}"`, "chat box is optional"]) expect(text).toContain(x);
    expect(text).not.toMatch(/phone/i);
  });

  it("the widths are the ones in the code", () => {
    expect(text).toContain(`${SIZE.card} px`);
    expect(text).toContain(`${SIZE.canvas} px`);
    expect(text).toContain(`${SIZE.hysteresis / 2} px`);
    expect(read("docs/readme.md")).toMatch(new RegExp(`${SIZE.card} px[\\s\\S]*${SIZE.canvas} px`));
  });

  it("the code does what it says: the chat box opens the canvas, and counts what the user does in it", () => {
    run();
    const line = () => document.querySelector(".aui-canvas-card__line")!.textContent, button = () => document.querySelector<HTMLButtonElement>(".aui-canvas-card button")!;
    expect([line(), button().textContent, document.querySelector("[data-canvas]")]).toEqual(["0 of 2 done", "Open", null]);
    button().click();
    expect([line(), button().textContent]).toEqual(["Open beside the chat", "Opened"]);
    const canvas = document.querySelector<HTMLElement>("[data-canvas]")!;
    canvas.querySelector<HTMLElement>(".aui-onboarding__markDone")!.click();
    expect(canvas.textContent).toContain("1 of 2 done");
  });
});

describe("file upload", () => {
  const { text, block, more, run } = page("file-upload.md");

  it.each(FILES)("%s has the page, with its one example", (f) => {
    expect(more).toEqual([]);
    expect(read(f)).toContain("\n## File upload\n");
    expect(read(f)).toContain(block);
  });

  it("the forms with a field of type file are the ones it names", () => {
    const forms = json.components.filter((c: any) => c.name !== "FileUpload" && c.callbacks?.some((p: any) => p.name === "onUpload")).map((c: any) => c.name);
    expect(forms.length).toBeGreaterThan(0);
    for (const c of forms) expect(text, c).toContain(c);
  });

  it("the code does what it says: real progress, then only the reference goes on; taken away, the request stops", async () => {
    const sent: any[] = [];
    vi.stubGlobal("XMLHttpRequest", class {
      upload: any = {}; status = 200; responseText = '{"id":"file_81"}'; abort = vi.fn(() => (this as any).onabort());
      open() {}
      send(body: FormData) { sent.push(Object.assign(this, { body })); }
    });
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    run();
    const root = document.querySelector(".aui")!, input = root.querySelector<HTMLInputElement>("input[type=file]")!;
    const add = (name: string) => {
      Object.defineProperty(input, "files", { configurable: true, value: [new File(["secret words"], name, { type: "application/pdf" })] });
      input.dispatchEvent(new Event("change", { bubbles: true }));
    };
    add("lease.pdf");
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].body.get("file").name).toBe("lease.pdf");
    sent[0].upload.onprogress({ loaded: 3, total: 12 });
    await vi.waitFor(() => expect(root.innerHTML).toContain("25"));
    sent[0].onload();
    await vi.waitFor(() => expect(root.querySelector<HTMLButtonElement>(".aui-file-upload__submit")!.disabled).toBe(false));
    root.querySelector<HTMLButtonElement>(".aui-file-upload__submit")!.click();
    await vi.waitFor(() => expect(log).toHaveBeenCalled());
    expect(log.mock.calls[0]!.at(-1)).toEqual([{ id: "file_81", name: "lease.pdf", size: 12 }]);
    expect(JSON.stringify(log.mock.calls)).not.toContain("secret words");

    document.body.innerHTML = "";
    run();
    const again = document.querySelector<HTMLInputElement>(".aui input[type=file]")!;
    Object.defineProperty(again, "files", { configurable: true, value: [new File(["x"], "plan.pdf")] });
    again.dispatchEvent(new Event("change", { bubbles: true }));
    await vi.waitFor(() => expect(sent).toHaveLength(2));
    document.querySelector<HTMLButtonElement>(".aui-file-upload__cancel")!.click();
    expect(sent[1].abort).toHaveBeenCalledTimes(1);
    log.mockRestore();
    vi.unstubAllGlobals();
  });
});

describe("a prop you leave out: update() keeps it, React puts it back to its default", () => {
  const PAGES = [...FILES, ...json.components.map((c: any) => `dist/${c.docs}`)];

  it.each(PAGES)("%s says both", (f: string) => {
    expect(read(f)).toMatch(/update\([^)]*\)`? merges: a prop you leave out keeps its last value/i);
    expect(read(f)).toMatch(/In React, a prop you remove goes back to its default/i);
  });

  it("no page still says that React keeps it", () => {
    for (const f of [...PAGES, ...pages.map((p) => `docs/agents/${p}`), ...readdirSync("docs/sections").map((p) => `docs/sections/${p}`)]) {
      expect(read(f), f).not.toMatch(/re-render merge|and on a React re-render|said out loud|is there because \[a prop/i);
    }
  });

  const state = (el: Element) => el.querySelector(".aui-kpi")!.getAttribute("data-state");

  it("update(): so does it; undefined clears a prop", () => {
    const el = document.body.appendChild(document.createElement("div"));
    const handle = core.KpiTiles.mount(el, { ...still, state: "loading" });
    handle.update({ data: fixtures.KpiTiles.default.data });
    expect(state(el)).toBe("loading");
    handle.update({ state: undefined });
    expect(state(el)).toBe("ready");
  });

  it("React: so does it, like undefined, and a callback you remove isn't called", () => {
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    const el = document.body.appendChild(document.createElement("div"));
    const root = createRoot(el);
    const link = { ...fixtures.KpiTiles.default.data!, link: { label: "Open", href: "#x" } };
    const onLinkClick = vi.fn();
    act(() => root.render(createElement(ReactKpiTiles, { ...still, state: "loading", onLinkClick })));
    expect(state(el)).toBe("loading");
    act(() => root.render(createElement(ReactKpiTiles, { ...still, data: link })));
    expect(state(el)).toBe("ready");
    act(() => root.render(createElement(ReactKpiTiles, { ...still, data: link, state: "loading" })));
    act(() => root.render(createElement(ReactKpiTiles, { ...still, data: link, state: undefined })));
    expect(state(el)).toBe("ready");
    el.querySelector<HTMLElement>(".aui-kpi__link")!.click();
    expect(onLinkClick).not.toHaveBeenCalled();
    act(() => root.unmount());
  });
});

describe("onDataChange", () => {
  it.each(FILES)("%s: one argument, the event's detail { data, reason }", (f) => {
    expect(read(f)).toContain("`onDataChange={({ data, reason }) => …}`");
  });

  it("the events table, components.json and the type name the same detail", () => {
    const event = json.components.find((c: any) => c.name === "OnboardingCanvas").events.find((e: any) => e.callback === "onDataChange");
    expect(event.detail).toBe('{ data: OnboardingCanvasData; reason: "step-done" }');
    expect(read("src/core/types.ts")).toMatch(/interface DataChangeDetail<D> \{\n {2}data: D;\n {2}reason: string;\n\}/);
    expect(read("src/core/types.ts")).toContain("onDataChange?(detail: DataChangeDetail<D>): void;");
  });
});

describe.each([["agents", pages], ["themes", readdirSync("docs/themes")]])("the pages of docs/%s are in the package", (dir, pages) => {
  it("every page is shipped, the same text (links out of the package go to GitHub)", () => {
    expect(existsSync(`dist/docs/${dir}`)).toBe(true);
    expect(readdirSync(`dist/docs/${dir}`).sort()).toEqual([...pages].sort());
    for (const f of pages) {
      const code = (md: string) => [...md.matchAll(/```[\s\S]*?```/g)].map((m) => m[0]);
      expect(code(read(`dist/docs/${dir}/${f}`)), f).toEqual(code(read(`docs/${dir}/${f}`)));
    }
  });

  it("no relative link in them is broken inside the package", () => {
    for (const f of existsSync(`dist/docs/${dir}`) ? pages : ["missing"]) {
      for (const [, to] of read(`dist/docs/${dir}/${f}`).matchAll(/\]\((?!https?:|#)([^)#]+)[^)]*\)/g)) {
        expect(existsSync(normalize(join(dirname(`dist/docs/${dir}/${f}`), to!))), `${f}: ${to}`).toBe(true);
      }
    }
  });

  it.each(FILES)("%s names each page by its path, without its code (the file stays small)", (f) => {
    for (const p of pages) expect(read(f)).toContain(`docs/${dir}/${p}`);
    for (const p of pages) for (const [, code] of read(`docs/${dir}/${p}`).matchAll(/```tsx?\n([\s\S]*?)\n```/g)) expect(read(f)).not.toContain(code);
  });
});

describe("the theme pages", () => {
  const url = "https://github.com/foldspace-ai/agentic-ui/(?:tree|blob)/main/docs/themes";

  it("are linked from the README and from what the package gives agents", () => {
    for (const p of ["shadcn-tailwind.md", "mui.md", "css-variables.md"]) expect(read("README.md"), p).toContain(`docs/themes/${p}`);
    for (const f of ["README.md", ...FILES]) expect(read(f), f).toMatch(new RegExp(url));
  });

  it("the overview links every page", () => {
    for (const p of readdirSync("docs/themes")) if (p !== "README.md") expect(read("docs/themes/README.md")).toContain(`(${p})`);
  });

  it("each shows light and dark, the app's own switch, and another look for one component", () => {
    for (const p of readdirSync("docs/themes")) {
      expect(read(`docs/themes/${p}`), p).toMatch(/dark/);
      expect(read(`docs/themes/${p}`), p).toMatch(/another look for one component/i);
      expect(read(`docs/themes/${p}`), p).toMatch(/Confirm/);
    }
  });

  it("name the versions their code is tested with", () => {
    const version = (app: string, name: string) => JSON.parse(read(`tests/fixtures/${app}/package.json`)).dependencies[name];
    expect(read("docs/themes/mui.md")).toContain(`\`@mui/material\` ${version("mui", "@mui/material")}`);
    expect(read("docs/themes/shadcn-tailwind.md")).toContain(`\`tailwindcss\` ${version("tailwind", "tailwindcss")}`);
  });

  it("the names in the table of CSS variables are the library's", async () => {
    const { COLOR_VARS } = await import("../../src/core/theme.ts");
    const text = read("docs/themes/css-variables.md");
    for (const [key, name] of Object.entries(COLOR_VARS)) {
      expect(text).toContain(`\`${key}\``);
      expect(text).toContain(`\`--aui-${name}\``);
    }
  });
});
