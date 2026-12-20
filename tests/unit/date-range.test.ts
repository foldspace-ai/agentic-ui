// DateRange: a first and a last day, as the browser's own date fields.
import { describe, expect, it, vi } from "vitest";
import { patch } from "../../src/core/dom.ts";
import { DateRange, type DateRangeProps } from "../../src/primitives/DateRange.ts";

const show = (props: Partial<DateRangeProps> = {}) => {
  const box = document.body.appendChild(document.createElement("div"));
  const onChange = vi.fn();
  const draw = (more: Partial<DateRangeProps> = {}) => patch(box, DateRange({ id: "when", label: "Period", onChange, ...props, ...more }));
  draw();
  const [from, to] = [...box.querySelectorAll<HTMLInputElement>("input")] as [HTMLInputElement, HTMLInputElement];
  return {
    box, draw, onChange, from, to,
    set: (input: HTMLInputElement, value: string) => { input.value = value; input.dispatchEvent(new Event("change", { bubbles: true })); },
    note: () => box.querySelector(".aui-field__error, .aui-field__hint")?.textContent,
    bad: () => [from, to].map((i) => i.getAttribute("aria-invalid")),
  };
};

describe("DateRange", () => {
  it("is a named group of two named date fields with their days", () => {
    const { box, from, to } = show({ from: "2026-12-01", to: "2026-12-17", hint: "Up to a year", name: "period" });
    const group = box.querySelector("[role=group]")!;
    expect(box.querySelector(`#${group.getAttribute("aria-labelledby")}`)!.textContent).toBe("Period");
    expect(box.querySelector(`#${group.getAttribute("aria-describedby")}`)!.textContent).toBe("Up to a year");
    expect([from, to].map((i) => [i.type, i.value, i.name, i.labels![0]!.textContent])).toEqual([["date", "2026-12-01", "period-from", "From"], ["date", "2026-12-17", "period-to", "To"]]);
  });

  it("each change gives both days; an empty one is null", () => {
    const { from, to, set, onChange } = show();
    set(from, "2026-12-01");
    set(to, "2026-12-17");
    set(from, "");
    expect(onChange.mock.calls).toEqual([
      [{ from: "2026-12-01", to: null }, { ok: true }], [{ from: "2026-12-01", to: "2026-12-17" }, { ok: true }], [{ from: null, to: "2026-12-17" }, { ok: true }],
    ]);
  });

  it("an end before the start is said at once, at the end's field, and isn't ok", () => {
    const { from, to, set, onChange, note, bad } = show({ from: "2026-12-10", to: "2026-12-17" });
    set(to, "2026-12-02");
    expect([note(), bad()]).toEqual(["The end is before the start.", [null, "true"]]);
    expect(onChange).toHaveBeenLastCalledWith({ from: "2026-12-10", to: "2026-12-02" }, { ok: false });
    set(from, "2026-12-01");
    expect([note(), bad()]).toEqual([undefined, [null, null]]);
    expect(onChange).toHaveBeenLastCalledWith({ from: "2026-12-01", to: "2026-12-02" }, { ok: true });
  });

  it("a day outside min and max is said with the limit, in the locale", () => {
    const { from, to, set, note, bad, onChange } = show({ min: "2026-01-01", max: "2026-12-31", locale: "en-GB" });
    expect([from.min, from.max, to.min, to.max]).toEqual(["2026-01-01", "2026-12-31", "2026-01-01", "2026-12-31"]);
    set(from, "2025-12-31");
    expect([note(), bad()]).toEqual(["Choose 1 Jan 2026 or later.", ["true", null]]);
    set(from, "");
    set(to, "2027-02-01");
    expect([note(), bad()]).toEqual(["Choose 31 Dec 2026 or earlier.", [null, "true"]]);
    expect(onChange.mock.lastCall![1]).toEqual({ ok: false });
  });

  it("the app's error marks both and wins over the hint; the part's own is more exact", () => {
    const { draw, note, bad } = show({ hint: "Up to a year", error: "Choose a period.", required: true });
    expect([note(), bad()]).toEqual(["Choose a period.", ["true", "true"]]);
    draw({ from: "2026-12-10", to: "2026-12-01" });
    expect(note()).toBe("The end is before the start.");
  });

  it("a redraw keeps what the user is typing, and shows the app's new days", () => {
    const { draw, from, to } = show({ from: "2026-12-01", to: "2026-12-17" });
    from.focus();
    draw({ from: "2026-12-03" });
    expect([from.value, to.value, document.activeElement === from]).toEqual(["2026-12-03", "2026-12-17", true]);
    draw({ from: null });
    expect(from.value).toBe("");
  });

  it("off, both are; days that aren't days are empty", () => {
    const { from, to } = show({ disabled: true, from: "yesterday", to: 5 as never, min: "soon" });
    expect([from.disabled, to.disabled, from.value, to.value, from.min]).toEqual([true, true, "", "", ""]);
    expect(show({ from: "2026-02-31" }).from.value).toBe("");
  });

  it("takes its words from labels", () => {
    const { box, set, to, note } = show({ from: "2026-12-10", labels: { from: "Von", to: "Bis", order: "Das Ende liegt vor dem Anfang." } });
    set(to, "2026-12-01");
    expect([[...box.querySelectorAll("label")].map((l) => l.textContent), note()]).toEqual([["Von", "Bis"], "Das Ende liegt vor dem Anfang."]);
  });
});
