// A callback whose answer matters (a Promise to wait for, a result to show): ctx.emit only says whether it was prevented.
import { kebab, pascal } from "./define.ts";
import type { RenderContext } from "./types.ts";

/** Fires the DOM event aui-<name> and on<Name>(detail) with the same detail, and returns what the callback returned. */
export function fire(ctx: RenderContext<any, any, any>, name: string, detail?: unknown): unknown {
  ctx.root.dispatchEvent(new CustomEvent(`aui-${kebab(name)}`, { detail, bubbles: true, composed: true }));
  const cb = (ctx.props as Record<string, unknown>)[`on${pascal(name)}`];
  return typeof cb === "function" ? cb(detail) : undefined;
}

/** What a failed callback says to the user: its message, else `fallback`. */
export const reasonOf = (err: unknown, fallback: string): string => (err instanceof Error && err.message) || (typeof err === "string" && err) || fallback;
