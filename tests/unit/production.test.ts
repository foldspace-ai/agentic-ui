// Production mode (NODE_ENV=production, no AUI_DEV): bad data still renders safely, and nothing is printed.
// Safety (cutting, safe links, text as text) must never depend on the schema or the development checks.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { KpiTiles } from "../../src/index.ts";
import { captureWarnings } from "./helpers.ts";

describe("production mode", () => {
  let previous: string | undefined;
  beforeEach(() => { previous = process.env.NODE_ENV; process.env.NODE_ENV = "production"; });
  afterEach(() => { process.env.NODE_ENV = previous; });

  it("bad data renders safely with no warning", async () => {
    const warnings = await captureWarnings(async () => {
    const el = document.body.appendChild(document.createElement("div"));
    const bad = {
      title: '<img src=x onerror="window.pwned=1">',
      metrics: [
        ...Array.from({ length: 9 }, (_, i) => ({ label: `M${i}`, value: i })),
        { label: "", value: 1 }, { value: 3 }, null, "nope", { label: "Obj", value: { evil: true } },
      ],
      link: { label: "Go", href: "javascript:alert(1)" },
    };
    const handle = KpiTiles.mount(el, { data: bad as any, defaultData: bad as any, labels: { nope: "x" } as any, classNames: { nope: "x" } as any });
    expect(el.querySelectorAll(".aui-kpi__tile").length).toBe(6);
    expect(el.querySelector("img")).toBeNull();
    expect(el.querySelector(".aui-kpi__title")!.textContent).toBe(bad.title);
    expect(el.querySelector("a[href^='javascript']")).toBeNull();
    expect((window as any).pwned).toBeUndefined();
    handle.update({ data: { title: 1, metrics: "no" } as any });
    expect(el.querySelector(".aui-kpi")!.getAttribute("data-state")).not.toBeNull();
    handle.destroy();
    await new Promise((r) => setTimeout(r, 0));
    });
    expect(warnings).toEqual([]);
  });
});
