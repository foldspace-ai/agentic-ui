// BeforeAfter: what changes, each row with its old and its new value.
import { describe, expect, it } from "vitest";
import { patch } from "../../src/core/dom.ts";
import { BeforeAfter, type BeforeAfterProps } from "../../src/primitives/BeforeAfter.ts";

const show = (props: Partial<BeforeAfterProps> = {}) => {
  const box = document.body.appendChild(document.createElement("div"));
  patch(box, BeforeAfter({ changes: [{ label: "Plan", from: "Starter", to: "Pro" }], ...props }));
  return { box, rows: () => [...box.querySelectorAll("li")].map((li) => [li.dataset.change, li.textContent]) };
};

describe("BeforeAfter", () => {
  it("is a named list; a screen reader hears from and to", () => {
    const { box, rows } = show();
    expect(box.querySelector("ul")!.getAttribute("aria-label")).toBe("What changes");
    expect(rows()).toEqual([["changed", "Planfrom Starterto Pro"]]);
    expect([box.querySelector("del")!.textContent, box.querySelector("ins")!.textContent]).toEqual(["from Starter", "to Pro"]);
  });

  it("a value that comes or goes is said in words, not only struck through", () => {
    const { rows } = show({ changes: [{ label: "Add-on", from: "Backups" }, { label: "Coupon", to: "SPRING" }, { label: "Notes", from: "", to: "Call first" }, { label: "Owner", from: "Dana", to: null }] });
    expect(rows()).toEqual([
      ["removed", "Add-onwas BackupsRemoved"], ["added", "CouponNewSPRING"], ["added", "NotesNewCall first"], ["removed", "Ownerwas DanaRemoved"],
    ]);
  });

  it("numbers are in the locale, with the row's format; zero and false are values", () => {
    const { rows } = show({ locale: "de-DE", changes: [
      { label: "Price", from: 0, to: 1234.5, format: { style: "currency", currency: "EUR", digits: 2 } }, { label: "Seats", from: 1200, to: 900 }, { label: "Public", from: false, to: true },
    ], labels: { yes: "Ja", no: "Nein" } });
    expect(rows().map(([, text]) => text!.replace(/\u00a0/g, " "))).toEqual(["Pricefrom 0,00 €to 1.234,50 €", "Seatsfrom 1.200to 900", "Publicfrom Neinto Ja"]);
  });

  it("a row where nothing changed isn't a change", () => {
    expect(show({ changes: [{ label: "Plan", from: "Pro", to: "Pro" }, { label: "Seats", from: 5, to: 6 }, { label: "Empty" }] }).rows()).toHaveLength(1);
  });

  it("nothing to show isn't there; bad rows never throw", () => {
    expect(show({ changes: [] }).box.querySelector("ul")!.hasAttribute("hidden")).toBe(true);
    expect(show({ changes: "none" as never }).rows()).toEqual([]);
    expect(show({ changes: [null, { from: 1, to: 2 }, { label: "Tags", from: ["a"], to: { b: 1 } }, { label: "Plan", from: "A", to: "B" }] as never }).rows()).toHaveLength(1);
  });

  it("takes its words from labels, and text stays text", () => {
    const { box, rows } = show({ label: "Neu", changes: [{ label: "<b>x</b>", from: "a" }], labels: { removed: "Entfernt", was: "war " } });
    expect([box.querySelector("ul")!.getAttribute("aria-label"), rows(), box.querySelector("b")]).toEqual(["Neu", [["removed", "<b>x</b>war aEntfernt"]], null]);
  });
});
