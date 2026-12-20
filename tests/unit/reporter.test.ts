// createReporter({ endpoint, apiKey?, headers? }) (@foldspace_npm/agentic-ui/reporter): the opt-in helper that sends flow
// events (aui-track) to your endpoint, batched, with sendBeacon (fetch keepalive when there is none or it refuses).
// apiKey goes in the body. headers can't go with a beacon (the browser has no way to set them), so with headers every
// batch goes with fetch keepalive.
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createReporter } from "../../src/reporter/index.ts";
import { Confirm, type TrackDetail } from "../../src/index.ts";
import { fixtures } from "../../src/components/confirm/fixtures.ts";
import { click, tick } from "./helpers.ts";

const ENDPOINT = "https://collect.example.test/v1/flow-events";
const KEY = "pk_test_123";
let beacon: ReturnType<typeof vi.fn>;
let fetchSpy: ReturnType<typeof vi.fn>;
let stops: (() => void)[] = [];

beforeEach(() => {
  beacon = vi.fn(() => true);
  fetchSpy = vi.fn(() => Promise.resolve(new Response("")));
  Object.defineProperty(navigator, "sendBeacon", { value: beacon, configurable: true, writable: true });
  vi.stubGlobal("fetch", fetchSpy);
});
afterEach(() => {
  for (const s of stops) s();
  stops = [];
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete (navigator as { sendBeacon?: unknown }).sendBeacon;
});

const start = (o: Partial<Parameters<typeof createReporter>[0]> = {}) => {
  const r = createReporter({ apiKey: KEY, endpoint: ENDPOINT, ...o });
  stops.push(r.stop);
  return r;
};
const ev = (event: string, target: EventTarget = document.body): TrackDetail => {
  const detail: TrackDetail = { component: "Confirm", flowId: "f1", event, at: Date.now(), msSinceShown: 0, surface: "card" };
  target.dispatchEvent(new CustomEvent("aui-track", { detail, bubbles: true, composed: true }));
  return detail;
};
/** The JSON body of a sendBeacon call (a Blob) or a fetch call (a string). */
async function body(v: unknown): Promise<{ apiKey: string; events: TrackDetail[] }> {
  return JSON.parse(typeof v === "string" ? v : await (v as Blob).text());
}

describe("createReporter: options", () => {
  it("endpoint is required, and must be an http(s) URL", () => {
    expect(() => createReporter({ apiKey: KEY } as never)).toThrow(/endpoint/);
    expect(() => createReporter(undefined as never)).toThrow(/endpoint/);
    expect(() => createReporter({ apiKey: KEY, endpoint: "javascript:alert(1)" })).toThrow(/endpoint/);
  });

  it("apiKey is optional; an empty or non-string one throws (an unset variable shouldn't send keyless batches quietly)", () => {
    expect(() => start({ apiKey: undefined })).not.toThrow();
    for (const bad of ["", 42, null]) expect(() => createReporter({ endpoint: ENDPOINT, apiKey: bad as never }), String(bad)).toThrow(/apiKey/);
  });

  it("the endpoint must be https; plain http only for localhost and 127.0.0.1 (local development); it throws on create", () => {
    for (const bad of ["http://collect.example.com/e", "http://192.0.2.5/e", "ftp://collect.example.com/e", "//collect.example.com/e", "/e", "not a url", "http://localhost.example.com/e"]) {
      expect(() => createReporter({ apiKey: KEY, endpoint: bad }), bad).toThrow(/https/);
    }
    for (const ok of [ENDPOINT, "http://localhost:8080/e", "http://127.0.0.1:4511/__collect", "https://localhost/e"]) {
      expect(() => start({ endpoint: ok }), ok).not.toThrow();
    }
  });

  it("sends nothing on its own: no request until an event comes", async () => {
    vi.useFakeTimers();
    start();
    vi.advanceTimersByTime(60_000);
    expect(beacon).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("createReporter: batching and sending", () => {
  it("batches the events of a few seconds into one sendBeacon POST: { apiKey, events } in the body, never in the URL", async () => {
    vi.useFakeTimers();
    start({ flushMs: 2000 });
    const a = ev("shown"), b = ev("confirmed");
    expect(beacon).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2000);
    expect(beacon).toHaveBeenCalledTimes(1);
    const [url, payload] = beacon.mock.calls[0]!;
    expect(url).toBe(ENDPOINT);
    expect(String(url)).not.toContain(KEY);
    expect((payload as Blob).type).toMatch(/^text\/plain/); // a simple request: no CORS preflight, which a beacon can't do
    expect(await body(payload)).toEqual({ apiKey: KEY, events: [a, b] });
    vi.advanceTimersByTime(10_000);
    expect(beacon).toHaveBeenCalledTimes(1); // nothing new, nothing sent
  });

  it("a full batch goes at once", async () => {
    start({ maxBatch: 3 });
    ev("a"); ev("b");
    expect(beacon).not.toHaveBeenCalled();
    ev("c");
    expect(beacon).toHaveBeenCalledTimes(1);
    expect((await body(beacon.mock.calls[0]![1])).events.map((e) => e.event)).toEqual(["a", "b", "c"]);
  });

  it("without sendBeacon, or when it refuses, fetch with keepalive (POST, no credentials)", async () => {
    beacon.mockReturnValue(false);
    const r = start();
    ev("shown");
    r.flush();
    Object.defineProperty(navigator, "sendBeacon", { value: undefined, configurable: true, writable: true }); // a browser without it
    ev("left");
    r.flush();
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    const [url, init] = fetchSpy.mock.calls[0]! as [string, RequestInit];
    expect(url).toBe(ENDPOINT);
    expect(init).toMatchObject({ method: "POST", keepalive: true, credentials: "omit" });
    expect((await body(init.body)).events.map((e) => e.event)).toEqual(["shown"]);
  });

  it("a failing network never throws into the page", async () => {
    beacon.mockImplementation(() => { throw new Error("blocked"); });
    fetchSpy.mockImplementation(() => Promise.reject(new Error("offline")));
    const r = start();
    ev("shown");
    expect(() => r.flush()).not.toThrow();
    await tick();
  });

  it("the page going away sends what is waiting: pagehide, or the tab hidden", () => {
    start();
    ev("a");
    window.dispatchEvent(new Event("pagehide"));
    expect(beacon).toHaveBeenCalledTimes(1);
    ev("b");
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    delete (document as { visibilityState?: unknown }).visibilityState;
    expect(beacon).toHaveBeenCalledTimes(2);
  });

  it("stop() sends what is waiting, then stops listening (no timer left)", () => {
    vi.useFakeTimers();
    const r = start();
    ev("a");
    r.stop();
    expect(beacon).toHaveBeenCalledTimes(1);
    ev("b");
    vi.advanceTimersByTime(60_000);
    window.dispatchEvent(new Event("pagehide"));
    expect(beacon).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("root: only the flow events inside it", async () => {
    const inside = document.body.appendChild(document.createElement("div"));
    const outside = document.body.appendChild(document.createElement("div"));
    const r = start({ root: inside });
    ev("in", inside);
    ev("out", outside);
    r.flush();
    expect((await body(beacon.mock.calls[0]![1])).events.map((e) => e.event)).toEqual(["in"]);
  });
});

describe("createReporter: who is sending", () => {
  it("without apiKey the body is { events } alone", async () => {
    const r = start({ apiKey: undefined });
    const a = ev("shown");
    r.flush();
    expect(await body(beacon.mock.calls[0]![1])).toEqual({ events: [a] });
  });

  it("with headers: fetch keepalive with them, never sendBeacon (a beacon can't carry headers), also when the page goes away", async () => {
    const r = start({ apiKey: undefined, headers: { authorization: "Bearer t0k3n", "x-app": "demo" } });
    const a = ev("shown");
    r.flush();
    ev("left");
    window.dispatchEvent(new Event("pagehide"));
    expect(beacon).not.toHaveBeenCalled();
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    const [url, init] = fetchSpy.mock.calls[0]! as [string, RequestInit];
    expect(url).toBe(ENDPOINT);
    expect(init).toMatchObject({ method: "POST", keepalive: true, credentials: "omit" });
    const sent = new Headers(init.headers);
    expect(sent.get("authorization")).toBe("Bearer t0k3n");
    expect(sent.get("x-app")).toBe("demo");
    expect(sent.get("content-type")).toMatch(/^text\/plain/);
    expect(await body(init.body)).toEqual({ events: [a] });
  });

  it("headers may replace the content type; no headers at all ({}) keeps the beacon", () => {
    const r = start({ headers: { "Content-Type": "application/json" } });
    ev("shown");
    r.flush();
    expect(new Headers((fetchSpy.mock.calls[0]![1] as RequestInit).headers).get("content-type")).toBe("application/json");
    r.stop();
    start({ headers: {} });
    ev("shown");
    window.dispatchEvent(new Event("pagehide"));
    expect(beacon).toHaveBeenCalledTimes(1);
  });

  it("apiKey and headers together: the key in the body, the headers on the request", async () => {
    const r = start({ headers: { "x-app": "demo" } });
    ev("shown");
    r.flush();
    expect((await body((fetchSpy.mock.calls[0]![1] as RequestInit).body)).apiKey).toBe(KEY);
  });
});

describe("createReporter with a component", () => {
  it("a Confirm flow arrives as one batch: shown, confirmed", async () => {
    const r = start();
    const el = document.body.appendChild(document.createElement("div"));
    Confirm.mount(el, { data: structuredClone(fixtures.default), theme: { motion: "none" } });
    await tick();
    click(el.querySelector(".aui-confirm__confirm"));
    r.flush();
    const sent = await body(beacon.mock.calls[0]![1]);
    expect(sent.events.map((e) => e.event)).toEqual(["shown", "confirmed"]);
    expect(sent.events[0]!.component).toBe("Confirm");
  });
});

describe("createReporter with a save that fails", () => {
  it("failed goes out with the others, in order, without the reason", async () => {
    const r = start();
    const el = document.body.appendChild(document.createElement("div"));
    Confirm.mount(el, { data: structuredClone(fixtures.default), theme: { motion: "none" }, onSubmit: () => Promise.reject(new Error("Declined: Dana Example")) });
    await tick();
    for (let i = 0; i < 2; i++) { click(el.querySelector(".aui-confirm__confirm")); await tick(); }
    r.flush();
    const sent = await body(beacon.mock.calls[0]![1]);
    expect(sent.events.map((e) => e.event)).toEqual(["shown", "confirmed", "failed", "confirmed", "failed"]);
    expect(JSON.stringify(sent)).not.toMatch(/Dana|Declined/);
  });
});

describe("packaging", () => {
  it('is its own subpath, "./reporter", side-effect free (not in sideEffects)', () => {
    const pkg = JSON.parse(readFileSync("package.json", "utf8"));
    expect(pkg.exports["./reporter"]).toEqual({ types: "./dist/reporter.d.ts", import: "./dist/reporter.js" });
    expect(pkg.sideEffects).toEqual(["./dist/elements.js", "*.css"]);
  });
});
