// docs/agents/: the code in each page is the code in examples/<stack>/ (type-checked by npm run check and run by
// tests/e2e/examples/), word for word, and the versions a page names are the ones installed.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** Every code file of an example, by its path in the project (what Next generates is left out). */
const codeFiles = (stack: string, dir = ""): string[] => readdirSync(`examples/${stack}/${dir}`, { withFileTypes: true }).flatMap((f) => {
  if (f.isDirectory()) return /^(node_modules|\.next|dist)$/.test(f.name) ? [] : codeFiles(stack, `${dir}${f.name}/`);
  return /\.(tsx?|mjs)$/.test(f.name) && f.name !== "next-env.d.ts" ? [`${dir}${f.name}`] : [];
}).sort();

const read = (f: string) => readFileSync(f, "utf8");
const PAGES: Record<string, string> = { "vercel-ai-sdk.md": "ai-sdk", "copilotkit.md": "copilotkit", "assistant-ui.md": "assistant-ui", "mcp-apps.md": "mcp-apps", "README.md": "react" };
const HEADINGS = ["## What happens on a click", "## On the server", "## On the client", "## Tested with"];

/** The blocks marked `<!-- code: examples/… -->`. */
const embedded = (md: string) => [...md.matchAll(/<!-- code: (\S+) -->\n```\w+\n([\s\S]*?)\n```/g)].map((m) => ({ file: m[1]!, code: m[2]! }));

describe("the agent framework pages", () => {
  it("are the pages in docs/agents, one example each", () => {
    expect(readdirSync("docs/agents").sort()).toEqual(Object.keys(PAGES).sort());
    expect(readdirSync("examples").sort()).toEqual(Object.values(PAGES).sort());
  });

  for (const [page, stack] of Object.entries(PAGES)) {
    const md = () => read(`docs/agents/${page}`);
    const pkg = () => JSON.parse(read(`examples/${stack}/package.json`));

    it(`${page}: every code file of examples/${stack} is in the page, unchanged`, () => {
      const blocks = embedded(md());
      const files = codeFiles(stack).map((f) => `examples/${stack}/${f}`);
      expect(blocks.map((b) => b.file).sort()).toEqual(files.sort());
      for (const b of blocks) expect(b.code, b.file).toBe(read(b.file).trimEnd());
    });

    it(`${page}: says where each file goes, right above its code, and the import paths fit that`, () => {
      for (const f of codeFiles(stack)) expect(md(), f).toContain(`\`${f}\`:\n\n<!-- code: examples/${stack}/${f} -->`);
    });

    it(`${page}: says which environment variables the code and its model need`, () => {
      const code = codeFiles(stack).map((f) => read(`examples/${stack}/${f}`)).join("\n");
      const names = [...code.matchAll(/process\.env\.([A-Z_]+)/g)].map((m) => m[1]!);
      const KEYS: Record<string, string[]> = { "ai-sdk": ["AI_GATEWAY_API_KEY"], "assistant-ui": ["AI_GATEWAY_API_KEY"], copilotkit: ["OPENAI_API_KEY"] };
      const prose = md().replace(/```[\s\S]*?```/g, "");
      for (const name of [...names, ...(KEYS[stack] ?? [])]) expect(prose, name).toContain(name);
    });

    it(`examples/${stack}: private, exact versions, locked`, () => {
      expect(pkg().private).toBe(true);
      for (const [name, version] of Object.entries(pkg().dependencies)) expect(version, name).toMatch(/^\d+\.\d+\.\d+$/);
      expect(existsSync(`examples/${stack}/package-lock.json`)).toBe(true);
    });

    if (page === "README.md") continue;
    it(`${page}: has the same parts as the others, and names the installed versions`, () => {
      const headings = md().match(/^## .*$/gm)!;
      for (const h of HEADINGS) expect(headings).toContain(h);
      const tested = md().split("## Tested with")[1]!;
      for (const [name, version] of Object.entries(pkg().dependencies)) expect(tested).toContain(`\`${name}\` ${version}`);
    });

    it(`the overview links ${page}`, () => {
      expect(read("docs/agents/README.md")).toContain(`(${page})`);
    });
  }

  it("route files export only what Next allows there (next build --webpack refuses anything else)", () => {
    for (const stack of Object.values(PAGES)) for (const f of codeFiles(stack).filter((x) => x.endsWith("route.ts"))) {
      const code = read(`examples/${stack}/${f}`);
      const names = [...code.matchAll(/^export (?:async )?(?:const|let|function) (\w+)/gm)].map((m) => m[1]!);
      for (const m of code.matchAll(/^export \{(.*)\}/gm)) names.push(...m[1]!.split(",").map((x) => x.trim().split(" as ").at(-1)!));
      expect(names.length, f).toBeGreaterThan(0);
      for (const name of names) expect(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "maxDuration"], f).toContain(name);
    }
  });

  it("the seats routes refuse anything but a card's id, an answer and a whole number above 0", async () => {
    for (const stack of ["ai-sdk", "assistant-ui", "copilotkit"]) {
      const { POST } = (await import(`../../examples/${stack}/app/api/seats/route.ts`)) as { POST(req: Request): Promise<Response> };
      const post = (body: unknown) => POST(new Request("http://localhost/api/seats", { method: "POST", body: JSON.stringify(body) }));
      const status = async (body: object) => (await post({ id: "a", add: 5, confirmed: true, ...body })).status;
      expect([await status({}), await status({ add: "5" }), await status({ add: -5 }), await status({ id: undefined }), await status({ confirmed: "yes" })], stack).toEqual([200, 400, 400, 400, 400]);
    }
  });

  it("the seats routes keep the first answer to a card: a second one, also at the same moment, gets the first back", async () => {
    for (const stack of ["ai-sdk", "assistant-ui", "copilotkit"]) {
      const { POST } = (await import(`../../examples/${stack}/app/api/seats/route.ts`)) as { POST(req: Request): Promise<Response> };
      const answer = async (id: string, confirmed: boolean) => (await POST(new Request("http://localhost/api/seats", { method: "POST", body: JSON.stringify({ id, add: 5, confirmed }) }))).json();
      expect(await Promise.all([answer("one", true), answer("one", false), answer("two", false), answer("two", true)]), stack)
        .toEqual([{ confirmed: true }, { confirmed: true }, { confirmed: false }, { confirmed: false }]);
      expect(await answer("one", false), stack).toEqual({ confirmed: true });
    }
  });

  it("make no claim about a server, a framework or a syntax that nothing here runs", () => {
    for (const page of Object.keys(PAGES)) expect(read(`docs/agents/${page}`), page).not.toMatch(/\b(Hono|Workers|Deno|Bun|LangGraph|Mastra)\b|use generative|any AI SDK provider/);
  });

  it("are linked from the README and from the files the package gives agents", () => {
    const url = "https://github.com/foldspace-ai/agentic-ui/tree/main/docs/agents";
    for (const f of ["README.md", "dist/llms-full.txt", "dist/AGENTS.md"]) expect(read(f), f).toContain(url);
  });

  it("never reach the npm package", () => {
    expect(existsSync("dist/examples")).toBe(false);
    expect(JSON.stringify(JSON.parse(read("package.json")).dependencies ?? {})).toBe("{}");
  });
});
