// Numbers and dates in the resolved locale.
import { describe, expect, it, vi } from "vitest";
import { createFormat } from "../../src/core/format.ts";

describe("format", () => {
  const he = createFormat("he-IL");
  const en = createFormat("en-US");

  it("numbers use the locale (he-IL vs en-US)", () => {
    expect(he.number(1284000, { style: "currency" })).toBe(new Intl.NumberFormat("he-IL", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(1284000));
    expect(he.number(1284000, { style: "currency", currency: "ILS" })).toContain("₪");
    expect(en.number(1284000, { style: "currency" })).toBe("$1,284,000");
    expect(en.number(31.5, { style: "percent" })).toBe("31.5%");
    expect(en.number(1234567, { style: "compact" })).toBe("1.2M");
    expect(en.number(38)).toBe("38");
  });

  it("makes one formatter per format, not one per number: they are slow to make", () => {
    const made = vi.spyOn(Intl, "NumberFormat");
    try {
      const f = createFormat("en-US");
      for (let i = 0; i < 20; i++) f.number(i, { style: "currency" });
      for (let i = 0; i < 20; i++) f.number(i, { style: "percent", digits: 1 });
      for (let i = 0; i < 20; i++) f.short(i * 1000);
      expect([f.number(5, { style: "currency" }), f.number(5, { style: "currency", currency: "EUR" }), f.number(5, { style: "percent" }), f.number(5.25, { digits: 2 }), f.short(5000)])
        .toEqual(["$5", "€5", "5%", "5.25", "5K"]);
      expect(made.mock.calls.length).toBe(5);
    } finally {
      made.mockRestore();
    }
  });

  it("a bad format from data is dropped, never thrown", () => {
    const bad = [null, "currency", { digits: "yes" }, { digits: 99 }, { digits: -1 }, { digits: 1.5 }, { currency: "an object" }, { currency: 7 }, { style: "loud" }, { style: "currency", currency: {} }];
    for (const f of bad) expect(() => en.number(1234.5, f as never), JSON.stringify(f)).not.toThrow();
    expect(en.number(1234.5, null as never)).toBe("1,235");
    expect(en.number(1234.5, { digits: "yes" } as never)).toBe("1,235");
    expect(en.number(1234, { style: "currency", currency: "nope" })).toBe("$1,234");
  });

  it("dates use the locale, with the year only outside this year", () => {
    const d = new Date(2024, 10, 14, 9, 5);
    expect(he.date(d)).toBe(new Intl.DateTimeFormat("he-IL", { month: "short", day: "numeric", year: "numeric" }).format(d));
    expect(en.date(d)).toBe("Nov 14, 2024");
    const thisYear = new Date(new Date().getFullYear(), 0, 2);
    expect(en.date(thisYear)).toBe("Jan 2");
    expect(en.date("not a date")).toBe("not a date");
  });

  it("relative times use the locale", () => {
    const now = Date.now();
    expect(en.relative(now - 3 * 60_000)).toBe("3 minutes ago");
    expect(he.relative(now - 3 * 60_000)).toBe(new Intl.RelativeTimeFormat("he-IL", { numeric: "auto" }).format(-3, "minute"));
  });
});

describe("money without digits", () => {
  const f = createFormat("en-US"), usd = (v: number, more: object = {}) => f.number(v, { style: "currency", ...more });
  it("shows the cents when there are some, and none when there aren't", () => {
    expect([4.25, 4.4, 52000, 52340.55, 0, -4.5, 3.999, 0.004].map((v) => usd(v))).toEqual(["$4.25", "$4.40", "$52,000", "$52,340.55", "$0", "-$4.50", "$4", "$0"]);
  });
  it("digits decides when it is given", () => {
    expect([usd(52340.55, { digits: 0 }), usd(4, { digits: 2 })]).toEqual(["$52,341", "$4.00"]);
  });
  it("each currency has its own cents", () => {
    expect([usd(1500.5, { currency: "JPY" }), usd(1.5, { currency: "KWD" })].map((t) => t.replace(/\s/g, " "))).toEqual(["\u00a51,501", "KWD 1.500"]);
  });
  it("other numbers stay as they were", () => {
    expect([f.number(4.4, undefined), f.number(4.46, { style: "percent" })]).toEqual(["4", "4.5%"]);
  });
});
