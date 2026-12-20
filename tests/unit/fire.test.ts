// A callback whose answer matters: the event and the callback get the same detail, and the caller gets the answer.
import { afterEach, describe, expect, it, vi } from "vitest";
import { fire, reasonOf } from "../../src/core/fire.ts";
import type { RenderContext } from "../../src/core/types.ts";

const ctx = (props: object) => ({ root: document.body.appendChild(document.createElement("div")), props }) as unknown as RenderContext<any, any, any>;
afterEach(() => { document.body.replaceChildren(); });

describe("fire", () => {
  it("fires aui-<name> and on<Name> once, with the same detail, and returns what the callback returned", () => {
    const answer = Promise.resolve({ rows: 1 });
    const onRunQuery = vi.fn(() => answer);
    const c = ctx({ onRunQuery });
    const heard: unknown[] = [];
    document.body.addEventListener("aui-run-query", (e) => heard.push((e as CustomEvent).detail), { once: true });
    const detail = { code: "select 1" };
    expect(fire(c, "runQuery", detail)).toBe(answer);
    expect(onRunQuery.mock.calls).toEqual([[detail]]);
    expect(heard).toHaveLength(1);
    expect(heard[0]).toBe(detail);
  });

  it("without a callback the event still goes out, and there is no answer", () => {
    const c = ctx({ onAction: "not a function" });
    const heard = vi.fn();
    c.root.addEventListener("aui-action", heard);
    expect(fire(c, "action", { id: "a" })).toBeUndefined();
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it("what the callback throws reaches the caller", () => {
    expect(() => fire(ctx({ onAction: () => { throw new Error("Down"); } }), "action")).toThrow("Down");
  });
});

describe("reasonOf", () => {
  it("is the error's message or the text thrown, else the fallback", () => {
    expect(reasonOf(new Error("Down"), "F")).toBe("Down");
    expect(reasonOf("Down", "F")).toBe("Down");
    for (const bad of [new Error(""), "", undefined, null, 5, { message: "x" }]) expect(reasonOf(bad, "F")).toBe("F");
  });
});
