// Runs the code of examples/<stack>/ as it stands in the docs (docs/agents/): its client bundled with esbuild, its server
// handler behind a local HTTP server, and a model that follows a script. No network, no API key: the page may only talk
// to its own origin.
import { expect, type FrameLocator, type Locator, type Page } from "@playwright/test";
import { build } from "esbuild";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { resolve } from "node:path";
import { Readable } from "node:stream";

export type Handler = (req: Request) => Response | Promise<Response>;

/** One answer of the scripted model: it calls a tool (or several at once), or it writes text. */
export type Call = { tool: string; input: unknown };
export type Turn = Call | Call[] | { text: string };
const callsOf = (turn: Call | Call[]) => [turn].flat();

/** What the model reads back: every tool result in the prompt of each call, as the framework worded it. */
export interface ToolResult { tool: string; output: unknown }

/** The scripted model's memory. Every call takes the next turn; hold() stops a tool call in the middle of its input. */
export class Script {
  readonly calls: ToolResult[][] = [];
  /** Per call: the last user message, and the whole prompt as text (what the app told the model besides). */
  readonly asked: string[] = [];
  readonly prompts: string[] = [];
  private gate: Promise<void> = Promise.resolve();
  release: () => void = () => {};
  constructor(private turns: Turn[]) {}
  next(results: ToolResult[], messages: { role: string; content: unknown }[]): Turn {
    this.calls.push(results);
    const last = messages.findLast((m) => m.role === "user")?.content;
    this.asked.push(typeof last === "string" ? last : (last as { text?: string }[] | undefined)?.map((p) => p.text ?? "").join("") ?? "");
    this.prompts.push(JSON.stringify(messages));
    const turn = this.turns[this.calls.length - 1];
    if (!turn) throw new Error(`the model was called ${this.calls.length} times, the script has ${this.turns.length} turns`);
    return turn;
  }
  hold() { this.gate = new Promise((done) => { this.release = done; }); }
  opened() { return this.gate; }
}

const toStream = <T,>(parts: AsyncIterable<T>) => Readable.toWeb(Readable.from(parts)) as ReadableStream<T>;

/** An AI SDK language model (specification v4) that follows the script. */
export function aiSdkModel(script: Script) {
  const usage = { inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 1, text: 1, reasoning: 0 } };
  return {
    specificationVersion: "v4" as const, provider: "script", modelId: "script", supportedUrls: {},
    async doGenerate(): Promise<never> { throw new Error("the examples stream"); },
    async doStream({ prompt }: { prompt: { role: string; content: any }[] }) {
      const results = prompt.filter((m) => m.role === "tool").flatMap((m) => m.content).map((p: any) => ({ tool: p.toolName, output: p.output }));
      const turn = script.next(results, prompt);
      async function* parts() {
        yield { type: "stream-start", warnings: [] };
        if ("text" in turn) {
          yield { type: "text-start", id: "t" };
          yield { type: "text-delta", id: "t", delta: turn.text };
          yield { type: "text-end", id: "t" };
        } else {
          for (const [i, call] of callsOf(turn).entries()) {
            const id = `call-${script.calls.length}-${i}`, input = JSON.stringify(call.input);
            yield { type: "tool-input-start", id, toolName: call.tool };
            yield { type: "tool-input-delta", id, delta: input.slice(0, 5) };
            await script.opened();
            yield { type: "tool-input-delta", id, delta: input.slice(5) };
            yield { type: "tool-input-end", id };
            yield { type: "tool-call", toolCallId: id, toolName: call.tool, input };
          }
        }
        yield { type: "finish", usage, finishReason: { unified: "text" in turn ? "stop" : "tool-calls", raw: undefined } };
      }
      return { stream: toStream(parts()) };
    },
  };
}

/** The script as an OpenAI-compatible server (POST /v1/chat/completions, streamed): for a framework that builds its own client. */
export function openAiServer(script: Script): Handler {
  return async (req) => {
    const { messages } = (await req.json()) as { messages: any[] };
    const names = new Map(messages.flatMap((m) => m.tool_calls ?? []).map((c: any) => [c.id, c.function.name]));
    const turn = script.next(messages.filter((m) => m.role === "tool").map((m) => ({ tool: names.get(m.tool_call_id) ?? "?", output: m.content })), messages);
    const chunk = (delta: unknown, finish_reason: string | null = null) =>
      `data: ${JSON.stringify({ id: "c", object: "chat.completion.chunk", created: 0, model: "script", choices: [{ index: 0, delta, finish_reason }] })}\n\n`;
    async function* body() {
      if ("text" in turn) {
        yield chunk({ role: "assistant", content: turn.text });
        yield chunk({}, "stop");
      } else {
        for (const [index, call] of callsOf(turn).entries()) {
          const input = JSON.stringify(call.input);
          yield chunk({ role: "assistant", tool_calls: [{ index, id: `call-${script.calls.length}-${index}`, type: "function", function: { name: call.tool, arguments: "" } }] });
          yield chunk({ tool_calls: [{ index, function: { arguments: input.slice(0, 5) } }] });
          await script.opened();
          yield chunk({ tool_calls: [{ index, function: { arguments: input.slice(5) } }] });
        }
        yield chunk({}, "tool_calls");
      }
      yield "data: [DONE]\n\n";
    }
    return new Response(toStream(body()).pipeThrough(new TextEncoderStream()), { headers: { "content-type": "text/event-stream" } });
  };
}

/** A local server: the first route whose prefix matches the path answers. Listens on a free port. */
export async function listen(routes: Record<string, Handler>): Promise<{ origin: string; close(): void }> {
  const server: Server = createServer(async (req, res) => {
    const url = `http://${req.headers.host}${req.url}`;
    const path = new URL(url).pathname;
    const handler = Object.entries(routes).find(([prefix]) => (prefix === "/" ? path === "/" : path.startsWith(prefix)))?.[1];
    if (!handler) return void res.writeHead(404).end();
    const abort = new AbortController();
    res.on("close", () => abort.abort());
    const body = req.method === "GET" || req.method === "HEAD" ? undefined : (Readable.toWeb(req) as ReadableStream);
    try {
      const out = await handler(new Request(url, { method: req.method, headers: req.headers as Record<string, string>, body, signal: abort.signal, duplex: "half" } as RequestInit));
      res.writeHead(out.status, Object.fromEntries(out.headers));
      if (out.body) for await (const part of out.body as unknown as AsyncIterable<Uint8Array>) res.write(part);
      res.end();
    } catch (err) {
      if (!res.headersSent) res.writeHead(500);
      res.end(String(err));
    }
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return { origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, close: () => { server.closeAllConnections(); server.close(); } };
}

/** Bundles an example's client with a one-line entry (what an app's bundler does). */
export async function bundle(stack: string, entry: string): Promise<{ js: string; css: string }> {
  const out = await build({
    stdin: { contents: entry, resolveDir: resolve("examples", stack), loader: "tsx" },
    bundle: true, format: "esm", splitting: false, write: false, outdir: "out", jsx: "automatic", logLevel: "error",
    // The library's development checks run: data that breaks a schema is a warning (problems() has it).
    define: { "process.env.NODE_ENV": '"development"' }, loader: { ".woff": "dataurl", ".woff2": "dataurl", ".ttf": "dataurl" },
  });
  const file = (ext: string) => out.outputFiles.find((f) => f.path.endsWith(ext))?.text ?? "";
  return { js: file(".js"), css: file(".css") };
}

const asset = (body: string, type: string): Handler => () => new Response(body, { headers: { "content-type": type } });
export const page = ({ js, css }: { js: string; css: string }): Record<string, Handler> => ({
  "/": asset('<!doctype html><html lang="en"><meta charset="utf-8"><title>example</title><link rel="stylesheet" href="/app.css"><body><div id="app"></div><script type="module" src="/app.js"></script></body></html>', "text/html; charset=utf-8"),
  "/app.js": asset(js, "text/javascript"),
  "/app.css": asset(css, "text/css"),
});

/** The app's own API behind the examples' "make the change" step. fail: the change doesn't go through. */
export class SeatsApi {
  added: number[] = [];
  /** Every request as it came. */
  posts: { id?: string; add: number; confirmed?: boolean }[] = [];
  fail = false;
  /** A cancel can't be saved either. */
  failCancel = false;
  private answers = new Map<unknown, Promise<{ confirmed: boolean }>>();
  private gates = new Map<number, { open: Promise<void>; release(): void }>();
  /** Adding this many seats takes until release(), with the same number. */
  hold(add = 5) {
    let release = () => {};
    this.gates.set(add, { open: new Promise((done) => { release = done; }), release });
  }
  release(add = 5) { this.gates.get(add)!.release(); }
  /** Like the examples' routes: the first answer under an id is the answer, unless saving it failed. */
  handler: Handler = async (req) => {
    const post = (await req.json()) as { id?: string; add: number; confirmed?: boolean };
    this.posts.push(post);
    const id = post.id ?? Symbol("no id");
    if (!this.answers.has(id)) this.answers.set(id, this.save(post.add, post.confirmed ?? true));
    try { return Response.json(await this.answers.get(id)); } catch { this.answers.delete(id); return new Response("no", { status: 500 }); }
  };
  private async save(add: number, confirmed: boolean) {
    if (!confirmed && this.failCancel) throw new Error("no");
    if (confirmed) {
      await this.gates.get(add)?.open;
      if (this.fail) throw new Error("no");
      this.added.push(add);
    }
    return { confirmed };
  }
}

/** The page may only reach its own origin: anything else is refused and listed. */
export async function offline(page: Page, origin: string): Promise<string[]> {
  const outside: string[] = [];
  await page.route((url) => /^https?:$/.test(url.protocol) && url.origin !== origin, (route) => {
    outside.push(route.request().url());
    return route.abort();
  });
  return outside;
}

/** Page errors, React warnings and the library's own warnings (data that breaks a schema), so a broken example can't pass quietly. */
export function problems(page: Page): string[] {
  const out: string[] = [];
  page.on("pageerror", (e) => out.push(`pageerror: ${e.message}`));
  page.on("console", (m) => { if ((m.type() === "error" || m.text().startsWith("[agentic-ui]")) && !/Failed to load resource/.test(m.text())) out.push(m.text()); });
  return out;
}

export const kpi = (page: Page) => page.locator(".aui-kpi");
export const confirm = (page: Page) => page.locator(".aui-confirm");
export const expectLoading = (card: ReturnType<typeof kpi>) => expect(card.locator(".aui-state--loading")).toBeVisible();

/** A Confirm answered before (a saved chat): the line it showed then, and nothing to press. */
export async function expectAnswered(card: Locator, confirmed: boolean) {
  if (confirmed) await expect(card.locator(".aui-confirm__doneTitle")).toHaveText("5 seats added");
  else await expect(card.locator(".aui-confirm__cancelled")).toHaveText("Cancelled. Nothing changed.");
  await expect(card.locator(".aui-confirm__card")).toHaveAttribute("data-phase", confirmed ? "done" : "cancelled");
  await expect(card.locator("button, input")).toHaveCount(0);
}

/** A call that ended in an error: one plain line in place of the card, with nothing to press and no word on whether the change was made. */
export async function expectOver(view: Page | FrameLocator, line: string) {
  await expect(view.getByText(line, { exact: true })).toBeVisible();
  await expect(view.locator(".aui-confirm")).toHaveCount(0);
  await expect(view.getByRole("button", { name: /^(cancel|add -?\d+ seats|try again)$/i })).toHaveCount(0);
  expect(line).not.toMatch(/nothing|added|cancel|didn't go through/i);
}

/** An AI SDK chat, saved while its first card waited and opened again (the example's saved prop, from window.saved). */
export async function reloadSaved(page: Page) {
  await page.addInitScript(() => {
    (window as any).saved = [{ id: "u1", role: "user", parts: [{ type: "text", text: "go" }] },
      { id: "m1", role: "assistant", parts: [{ type: "tool-add_seats", toolCallId: "call-1-0", state: "input-available", input: { current: 20, add: 5 } }] }];
  });
  await page.reload();
}
