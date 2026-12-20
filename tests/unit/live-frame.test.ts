// @vitest-environment node
// What the server sends for a component that has no skeleton of its own: the live component's own drawing.
import { createElement as e } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Confirm } from "../../src/components/confirm/index.ts";
import { fixtures as confirm } from "../../src/components/confirm/fixtures.ts";
import { KpiTiles } from "../../src/components/kpi-tiles/index.ts";
import { fixtures as kpi } from "../../src/components/kpi-tiles/fixtures.ts";
import { OnboardingCanvas } from "../../src/components/onboarding-canvas/index.ts";
import { fixtures as guide } from "../../src/components/onboarding-canvas/fixtures.ts";
import { EntityCard } from "../../src/components/entity-card/index.ts";
import { fixtures as entityCard } from "../../src/components/entity-card/fixtures.ts";
import { RecordsList } from "../../src/components/records-list/index.ts";
import { fixtures as recordsList } from "../../src/components/records-list/fixtures.ts";
import { DataTable } from "../../src/components/data-table/index.ts";
import { fixtures as dataTable } from "../../src/components/data-table/fixtures.ts";
import { Timeline } from "../../src/components/timeline/index.ts";
import { fixtures as timeline } from "../../src/components/timeline/fixtures.ts";
import { Comparison } from "../../src/components/comparison/index.ts";
import { fixtures as comparison } from "../../src/components/comparison/fixtures.ts";
import { Picker } from "../../src/components/picker/index.ts";
import { fixtures as picker } from "../../src/components/picker/fixtures.ts";
import { FormApproval } from "../../src/components/form-approval/index.ts";
import { fixtures as form } from "../../src/components/form-approval/fixtures.ts";
import { FormCanvas } from "../../src/components/form-canvas/index.ts";
import { fixtures as formCanvas } from "../../src/components/form-canvas/fixtures.ts";
import { TableCanvas } from "../../src/components/table-canvas/index.ts";
import { fixtures as table } from "../../src/components/table-canvas/fixtures.ts";
import { Wizard } from "../../src/components/wizard/index.ts";
import { fixtures as wizard } from "../../src/components/wizard/fixtures.ts";
import { defineComponent } from "../../src/core/define.ts";
import { h, patch } from "../../src/core/dom.ts";
import type { BaseProps, Component, RenderContext } from "../../src/core/types.ts";
import { createReactComponent } from "../../src/react/frame.ts";

const html = (C: Component<any>, props: object) => renderToString(e(createReactComponent<any>(C), props));
/** A component that draws what the test says. */
const drawing = (render: (ctx: RenderContext<any, never, BaseProps<any>>) => void) => defineComponent<any, never, BaseProps<any>>({
  name: "Sample", tag: "aui-sample", kind: "read-only", meta: { title: "", whenToUse: "", whenNotToUse: "", mobile: "same" },
  parts: ["row"], labels: { go: "Go" }, events: {}, reports: [], render,
} as any);

describe("liveFrame", () => {
  it("has no document", () => expect(typeof document).toBe("undefined"));

  it("draws the live component's text, compact and full; with a size set, only that one", () => {
    for (const [C, data, text] of [[KpiTiles, kpi.default, "Open pipeline"], [Confirm, confirm.default, confirm.default.title], [OnboardingCanvas, guide.default, guide.default.title], [EntityCard, entityCard.default, "Acme Logistics"], [RecordsList, recordsList.default, "Fleet expansion"], [DataTable, dataTable.default, "Acme Logistics"], [Timeline, timeline.default, "left a comment"], [Comparison, comparison.default, "Compare plans"], [Picker, picker.default, "Choose a plan"]] as const) {
      const both = html(C, { data });
      expect(both.split(text).length - 1, C.name).toBeGreaterThanOrEqual(2);
      expect(both).toContain('data-ssr="full"');
      expect(both).toContain('data-ssr="compact"');
      expect(html(C, { data, size: "compact" })).not.toContain('data-ssr="full"');
      expect(both, "no style attribute (a strict CSP)").not.toMatch(/\sstyle=/);
      expect(both, "no id twice on the page").not.toMatch(/\sid=/);
      expect(both, "nothing to press yet").not.toMatch(/<button/);
    }
  });

  it("numbers and dates are bones of their text, in the locale; never in an attribute, an option or an SVG text", () => {
    const C = drawing((ctx) => patch(ctx.root, h("p", { title: ctx.format.number(1234) }, "Total ", ctx.format.number(1234), " due"),
      h("time", {}, ctx.format.date("2026-01-02T23:30:00Z", { dateStyle: "short" })),
      h("svg", {}, h("text", {}, ctx.format.number(5678))), h("select", {}, h("option", { value: "0" }, "None"), h("option", { value: "1", selected: true }, ctx.format.number(9012)))));
    const out = html(C, { locale: "de-DE", size: "full", data: {} });
    expect(out).toContain('title="1.234"');
    expect(out).toMatch(/Total (<!-- -->)?<span class="aui-bone aui-bone--text">1\.234<\/span>(<!-- -->)? due/);
    expect(out, "the day in UTC, wherever the server is").toContain("02.01.26");
    expect(out).toContain('<text class="aui-bone-svg">5.678</text>');
    expect(out).toMatch(/<option value="1" selected="">9\.012<\/option>/);
    expect(out).not.toMatch(/[]/);
  });

  it("fields keep their value and can't be typed in; React has nothing to warn about", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const C = drawing((ctx) => patch(ctx.root, h("label", { for: "x" }, "Name", h("input", { id: "x", value: "Acme", maxlength: "5", autocomplete: "off", oninput() {} })),
      h("input", { type: "checkbox", checked: true }), h("textarea", { rows: 2, tabindex: "0" }, "Hi"), h("button", { type: "button", disabled: true, onclick() {} }, ctx.label("go")), h("a", { href: "javascript:alert(1)" }, "x"),
      h("div", { role: "table", "aria-hidden": true, "data-on": true, style: { color: "red" } })));
    const out = html(C, { size: "full", data: {} });
    expect(out).toMatch(/<input[^>]*readOnly=""[^>]*value="Acme"|<input[^>]*value="Acme"[^>]*readOnly=""/i);
    expect(out).toMatch(/checked=""/);
    expect(out).toContain(">Hi</textarea>");
    expect(out).not.toMatch(/javascript:|style=|for=/);
    expect(error.mock.calls).toEqual([]);
    error.mockRestore();
  });

  it("what the live code does after it drew isn't run; a drawing that throws leaves an empty frame and says so", () => {
    const after = vi.fn();
    expect(html(drawing((ctx) => { patch(ctx.root, "drawn"); after(); }), { data: {} })).toContain("drawn");
    expect(after).not.toHaveBeenCalled();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(html(drawing(() => { throw new Error("no page"); }), { data: {} })).toContain("aui-ssr");
    expect(warn.mock.calls.flat().join(" ")).toContain("no page");
    warn.mockRestore();
  });

  it("a form that is already answered or submitted: the server draws its last screen", () => {
    const at = "2026-01-05T10:00:00Z";
    for (const [C, props, text] of [
      [FormApproval, { data: form.default, answer: { approved: true } }, "Deal created"],
      [Wizard, { data: wizard.default, answer: { approved: true } }, "Webhook created"],
      [FormCanvas, { data: { ...formCanvas.default, submitted: { at } } }, "aui-form-canvas__finished"],
      [TableCanvas, { data: { ...table.default, submitted: { count: 24, at } } }, "aui-table-canvas__finished"],
    ] as const) expect(html(C, props), C.name).toContain(text);
  });

  it("a state is the live one too", () => {
    expect(html(KpiTiles, { data: kpi.default, state: { kind: "error", title: "No answer" } })).toContain("No answer");
  });
});
