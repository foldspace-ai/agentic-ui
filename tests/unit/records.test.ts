// src/core/records.ts: how the cards that show records read their data. Anything wrong is dropped, never thrown on.
import { describe, expect, it } from "vitest";
import { createFormat } from "../../src/core/format.ts";
import { hrefOf, isExternal, linkTarget, list, num, numbered, obj, picture, shown, str, toneOf } from "../../src/core/records.ts";
import { initials } from "../../src/primitives/Avatar.ts";

const hostile = { toString: "not text" };

describe("reading data", () => {
  it("str, num, obj and list take what they are for and nothing else", () => {
    expect(["a", "", 1, null, hostile].map(str)).toEqual(["a", undefined, undefined, undefined, undefined]);
    expect([0, 1.5, Number.NaN, Infinity, "1", null].map(num)).toEqual([0, 1.5, undefined, undefined, undefined, undefined]);
    expect([obj(null), obj("text"), obj({ a: 1 })]).toEqual([{}, {}, { a: 1 }]);
    expect(list([{ id: 1 }, null, "x", { id: 2 }, { id: 3 }], 4)).toEqual([{ id: 1 }, { id: 2 }]);
    expect([list("text"), list(undefined)]).toEqual([[], []]);
  });

  it("toneOf falls back on an unknown tone", () => {
    expect([toneOf("success"), toneOf("loud"), toneOf(hostile, "primary")]).toEqual(["success", "neutral", "primary"]);
  });

  it("shown formats a number, keeps a text, and has nothing for the rest", () => {
    const format = createFormat("en-US", "UTC");
    expect([shown(format, 1200, { style: "currency" }), shown(format, "Custom"), shown(format, true), shown(format, "")]).toEqual(["$1,200", "Custom", undefined, undefined]);
  });
});

describe("links and pictures", () => {
  it("drops an unsafe URL", () => {
    expect([hrefOf("/a"), hrefOf("https://example.com/a"), hrefOf("javascript:alert(1)"), hrefOf(" JavaScript:alert(1)"), hrefOf(5)])
      .toEqual(["/a", "https://example.com/a", undefined, undefined, undefined]);
  });

  it("another site opens in a new tab, the app's own page takes the page's place, mail and phone open their app", () => {
    expect([isExternal("https://example.com"), isExternal("//example.com"), isExternal("/a"), isExternal("mailto:a@example.com")]).toEqual([true, true, false, false]);
    expect(linkTarget("https://example.com")).toEqual({ target: "_blank", rel: "noopener noreferrer" });
    expect(linkTarget("/a")).toEqual({ target: "_top" });
    expect(linkTarget("tel:+15550100")).toEqual({});
  });

  it("the initials stay under the photo, and alone when it doesn't load or isn't a URL", () => {
    const el = picture("Dana Ortiz", "/dana.png", "circle", "x");
    expect([el.textContent, el.getAttribute("aria-hidden"), el.className]).toEqual(["DO", "true", "aui-avatar aui-avatar--circle x"]);
    el.querySelector("img")!.dispatchEvent(new Event("error"));
    expect(el.querySelector("img")).toBeNull();
    for (const url of ["javascript:alert(1)", "two words", "<b>", undefined, hostile]) expect(picture("Dana", url, "square", "x").querySelector("img")).toBeNull();
    expect(picture("", undefined, "circle", "x").textContent).toBe("?");
  });
});

describe("a name with a digit", () => {
  it.each([["3M", "3M"], ["7-Eleven", "7E"], ["1Password", "1P"], ["23andMe", "23"], ["O2 Telefonica", "OT"]])("%s is a company: %s", (name, letters) => {
    expect([numbered(name), initials(name)]).toEqual([undefined, letters]);
  });
  it.each(["Order 5531", "INV-2041", "#5531", "Invoice 7", "Ticket #7", "2026 report"])("%s is a number: the icon", (name) => expect(numbered(name)).toBeTruthy());
});
