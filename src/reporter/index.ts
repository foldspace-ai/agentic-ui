// @foldspace_npm/agentic-ui/reporter: an opt-in helper that sends the components' flow events (aui-track) to your endpoint.
// Nothing else in the library sends anything. One line in the app:
//
//   import { createReporter } from "@foldspace_npm/agentic-ui/reporter";
//   createReporter({ endpoint: "https://…", apiKey: "…" });
//
// It listens on a root (default: the document), batches the events and sends each batch as one POST with a JSON body,
// { apiKey, events }. What is waiting goes when the page is hidden or left. How a batch goes:
//   without headers  navigator.sendBeacon (fetch with keepalive when there is none, or it refuses), as text/plain: the
//                    request needs no CORS preflight, and the browser finishes it after the page is gone.
//   with headers     always fetch with keepalive: a beacon can't carry headers. On another origin the browser asks the
//                    endpoint first (a CORS preflight), and a batch sent while the page closes can be lost.
import type { TrackDetail } from "../core/types.ts";

export type { TrackDetail } from "../core/types.ts";

export interface ReporterOptions {
  /** Where the events go: an https URL (plain http only for localhost and 127.0.0.1). Throws on create otherwise. */
  endpoint: string;
  /** Sent in the request body as `apiKey`, never in the URL. Anyone can read it in the page: use a public key. */
  apiKey?: string;
  /**
   * Request headers, e.g. for a gateway that wants `authorization`. With any, batches go with fetch instead of
   * sendBeacon: the endpoint must answer a CORS preflight, and the last batch of a closing page can be lost. Prefer
   * apiKey when you can.
   */
  headers?: Record<string, string>;
  /** Where to listen for aui-track. Default: the document. */
  root?: EventTarget;
  /** Send at once when this many events are waiting. Default 20. */
  maxBatch?: number;
  /** Send what is waiting after this many milliseconds. Default 5000. */
  flushMs?: number;
}

export interface Reporter {
  /** Sends what is waiting now. */
  flush(): void;
  /** Sends what is waiting and stops listening. */
  stop(): void;
}

/** A "simple" content type: no CORS preflight, which a beacon can't do. */
const TEXT = "text/plain;charset=UTF-8";

/** https, or plain http on this machine (localhost, 127.0.0.1) for local development. */
function secureEndpoint(endpoint: unknown): boolean {
  if (typeof endpoint !== "string" || !/^https?:\/\//i.test(endpoint)) return false;
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" || (u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1"));
  } catch {
    return false;
  }
}

/** Starts sending flow events. Returns flush() and stop(). */
export function createReporter(options: ReporterOptions): Reporter {
  const { apiKey, endpoint, headers, maxBatch = 20, flushMs = 5000 } = options ?? ({} as ReporterOptions);
  if (!secureEndpoint(endpoint)) {
    throw new TypeError("createReporter: endpoint is required, an https URL (plain http only for localhost and 127.0.0.1).");
  }
  if (apiKey !== undefined && (typeof apiKey !== "string" || !apiKey)) throw new TypeError("createReporter: apiKey must be a non-empty string (leave it out to send none).");
  const requestHeaders: Record<string, string> = { "content-type": TEXT };
  try {
    new Headers(headers).forEach((value, name) => { requestHeaders[name] = value; });
  } catch (err) {
    throw new TypeError(`createReporter: headers can't be sent: ${(err as Error)?.message ?? err}`, { cause: err });
  }
  const canBeacon = !headers || !Object.keys(headers).length;
  const root: EventTarget = options.root ?? document;
  const win = typeof window !== "undefined" ? window : undefined;
  let queue: TrackDetail[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;

  const send = (events: TrackDetail[]) => {
    const body = JSON.stringify({ apiKey, events }); // no apiKey: the key is left out
    try {
      const nav = typeof navigator !== "undefined" ? navigator : undefined;
      if (canBeacon && typeof nav?.sendBeacon === "function" && nav.sendBeacon(endpoint, new Blob([body], { type: TEXT }))) return;
    } catch { /* blocked: try fetch */ }
    try {
      if (typeof fetch === "function") {
        fetch(endpoint, { method: "POST", body, keepalive: true, credentials: "omit", headers: requestHeaders }).then(undefined, () => {});
      }
    } catch { /* the network's problem never reaches the page */ }
  };

  const flush = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    if (!queue.length) return;
    const events = queue;
    queue = [];
    send(events);
  };

  const onTrack = (e: Event) => {
    const detail = (e as CustomEvent<TrackDetail>).detail;
    if (stopped || !detail || typeof detail !== "object") return;
    queue.push(detail);
    if (queue.length >= maxBatch) flush();
    else if (timer === undefined) timer = setTimeout(flush, flushMs);
  };
  const onHide = () => { if (typeof document === "undefined" || document.visibilityState === "hidden") flush(); };

  root.addEventListener("aui-track", onTrack);
  win?.addEventListener("pagehide", flush);
  if (typeof document !== "undefined") document.addEventListener("visibilitychange", onHide);

  return {
    flush,
    stop() {
      if (stopped) return;
      flush();
      stopped = true;
      root.removeEventListener("aui-track", onTrack);
      win?.removeEventListener("pagehide", flush);
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onHide);
    },
  };
}
