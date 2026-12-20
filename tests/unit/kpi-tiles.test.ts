// KpiTiles, a read-only card (classes and labels, RTL, states, bad data, and what it reports).
import { describe, expect, it, vi } from "vitest";
import { KpiTiles, validate, type KpiTilesData } from "../../src/index.ts";
import { fixtures } from "../../src/components/kpi-tiles/fixtures.ts";
import { isText, room, wraps } from "../../src/components/kpi-tiles/room.ts";
import { captureWarnings, click, tick } from "./helpers.ts";

const host = () => { const el = document.createElement("div"); document.body.append(el); return el; };
const data = (): KpiTilesData => structuredClone(fixtures.default);
const still = { motion: "none" as const }; // no count-up: the final value at once

describe("KpiTiles", () => {
  it("renders the title, subtitle, one tile per metric with label, value, delta, vs and a sparkline", () => {
    const el = host();
    KpiTiles.mount(el, { data: data(), theme: still, locale: "en-US" });
    expect(el.querySelector(".aui-kpi__title")!.textContent).toBe("Pipeline this quarter");
    expect(el.querySelector(".aui-kpi__subtitle")!.textContent).toBe("Q4 · updated 2 min ago");
    const tiles = el.querySelectorAll(".aui-kpi__tile");
    expect(tiles).toHaveLength(4);
    expect(tiles[0]!.getAttribute("role")).toBe("group");
    expect(tiles[0]!.getAttribute("aria-label")).toBe("Open pipeline: $1,284,000");
    expect(tiles[0]!.querySelector(".aui-kpi__value")!.textContent).toBe("$1,284,000");
    expect(tiles[1]!.querySelector(".aui-kpi__value")!.textContent).toBe("31.5%");
    expect(tiles[0]!.querySelector(".aui-kpi__delta")!.textContent).toContain("12.4%");
    expect(tiles[0]!.querySelector(".aui-kpi__vs")!.textContent).toBe("vs Q3");
    expect(tiles[0]!.querySelector("svg.aui-kpi__sparkline")!.getAttribute("aria-label")).toBe("Open pipeline trend");
    expect(el.querySelector(".aui-kpi__footnote")!.textContent).toBe("Owner: you · 4 teams");
    expect(el.querySelector<HTMLAnchorElement>("a.aui-kpi__link")!.getAttribute("href")).toBe("/reports/pipeline");
  });

  it("each tile says its tone in data-tone (good, bad, flat); up-is-bad metrics flip", () => {
    const el = host();
    KpiTiles.mount(el, { data: data(), theme: still });
    const tones = [...el.querySelectorAll(".aui-kpi__tile")].map((t) => t.getAttribute("data-tone"));
    expect(tones).toEqual(["good", "bad", "flat", "good"]);
  });

  it("the delta is read with its direction (screen-reader words come from labels)", () => {
    const el = host();
    KpiTiles.mount(el, { data: data(), theme: still, locale: "en-US" });
    const deltas = [...el.querySelectorAll(".aui-kpi__delta")].map((d) => d.textContent);
    expect(deltas[0]).toBe("Up 12.4%");
    expect(deltas[1]).toBe("Down 2.1%");
    expect(deltas[2]).toBe("No change 0%");
  });

  it("is read-only: onReady fires once, and its report means displayed", async () => {
    expect(KpiTiles.def.kind).toBe("read-only");
    expect(KpiTiles.def.reports).toEqual([{ from: "onReady", means: "displayed", result: expect.any(String) }]);
    const onReady = vi.fn();
    const handle = KpiTiles.mount(host(), { data: data(), onReady });
    handle.update({ data: data() });
    await tick();
    expect(onReady).toHaveBeenCalledTimes(1);
  });

  it("the link click is cancelable: returning false keeps the page where it is", () => {
    const el = host();
    const onLinkClick = vi.fn((_detail: { href: string }) => false as const);
    const events: unknown[] = [];
    el.addEventListener("aui-link-click", (e) => events.push((e as CustomEvent).detail));
    KpiTiles.mount(el, { data: data(), onLinkClick });
    const a = el.querySelector("a.aui-kpi__link")!;
    const ev = new MouseEvent("click", { bubbles: true, cancelable: true });
    a.dispatchEvent(ev);
    expect(onLinkClick).toHaveBeenCalledWith({ href: "/reports/pipeline" });
    expect(events).toHaveLength(1);
    expect(events[0]).toBe(onLinkClick.mock.calls[0]![0]); // the callback gets the event's detail itself
    expect(ev.defaultPrevented).toBe(true);
  });

  it("update() replaces data and keeps the tiles with the same label in place", () => {
    const el = host();
    const handle = KpiTiles.mount(el, { data: data(), theme: still, locale: "en-US" });
    const first = el.querySelector(".aui-kpi__tile");
    const next = data();
    next.metrics[0]!.value = 2000000;
    handle.update({ data: next });
    expect(el.querySelector(".aui-kpi__tile")).toBe(first);
    expect(first!.querySelector(".aui-kpi__value")!.textContent).toBe("$2,000,000");
  });
});

describe("classNames, labels (incl. a function), data-* state attributes", () => {
  it("puts the user's classes on named parts and their words on screen and in screen-reader text", () => {
    const el = host();
    KpiTiles.mount(el, {
      data: data(), theme: still, locale: "en-US",
      classNames: { root: "my-root", title: "my-title", tile: "my-tile", value: "my-value" },
      labels: { trend: (p: { label: string }) => `${p.label} — Verlauf`, tile: "{label} = {value}", deltaUp: "Hoch" },
    });
    expect(el.querySelector(".aui-kpi.my-root")).not.toBeNull();
    expect(el.querySelector(".aui-kpi__title.my-title")).not.toBeNull();
    expect(el.querySelectorAll(".aui-kpi__tile.my-tile")).toHaveLength(4);
    expect(el.querySelectorAll(".aui-kpi__value.my-value")).toHaveLength(4);
    expect(el.querySelector(".aui-kpi__sparkline")!.getAttribute("aria-label")).toBe("Open pipeline — Verlauf");
    expect(el.querySelector(".aui-kpi__tile")!.getAttribute("aria-label")).toBe("Open pipeline = $1,284,000");
    expect(el.querySelector(".aui-kpi__delta")!.textContent).toBe("Hoch 12.4%");
  });

  it("state is in attributes a stylesheet can target: data-state on the root, data-tone on tiles, data-size", () => {
    const el = host();
    KpiTiles.mount(el, { data: data(), size: "compact" });
    const root = el.querySelector(".aui-kpi")!;
    expect(root.getAttribute("data-state")).toBe("ready");
    expect(root.getAttribute("data-size")).toBe("compact");
    expect(el.querySelector('.aui-kpi__tile[data-tone="bad"]')).not.toBeNull();
  });
});

describe("rtl and he-IL", () => {
  it("formats numbers in Israeli format, sets dir on the root and marks direction icons to mirror", () => {
    const el = host();
    KpiTiles.mount(el, { data: data(), theme: still, locale: "he-IL", dir: "rtl" });
    const root = el.querySelector(".aui-kpi")!;
    expect(root.getAttribute("dir")).toBe("rtl");
    expect(root.getAttribute("lang")).toBe("he-IL");
    const value = new Intl.NumberFormat("he-IL", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(1284000);
    expect(el.querySelector(".aui-kpi__value")!.textContent).toBe(value);
    expect(el.querySelector(".aui-kpi__link .aui-icon")!.classList.contains("aui-icon--dir")).toBe(true);
  });

  it("inherits lang and dir from the page when not given", () => {
    document.documentElement.setAttribute("lang", "he-IL");
    document.documentElement.setAttribute("dir", "rtl");
    const el = host();
    KpiTiles.mount(el, { data: data(), theme: still });
    const pct = new Intl.NumberFormat("he-IL", { style: "percent", maximumFractionDigits: 1 }).format(0.315);
    expect(el.querySelectorAll(".aui-kpi__value")[1]!.textContent).toBe(pct);
  });
});

describe("each state with its fields", () => {
  it("loading: four skeleton tiles under the title, announced politely", () => {
    const el = host();
    KpiTiles.mount(el, { state: "loading", data: { title: "Pipeline", metrics: [] } });
    const card = el.querySelector('[role="status"]')!;
    expect(card.getAttribute("aria-busy")).toBe("true");
    expect(card.textContent).toContain("Loading…");
    expect(el.querySelectorAll(".aui-sk-tile")).toHaveLength(4);
    expect(el.querySelector(".aui-card__title")!.textContent).toBe("Pipeline");
  });

  it("empty: title, text, icon and an action that runs once", () => {
    const el = host();
    const onClick = vi.fn();
    KpiTiles.mount(el, { state: { kind: "empty", title: "No deals yet", text: "Add a deal to see numbers.", icon: "briefcase", action: { label: "Add deal", onClick } } });
    expect(el.querySelector(".aui-empty__title")!.textContent).toBe("No deals yet");
    expect(el.querySelector(".aui-empty__text")!.textContent).toBe("Add a deal to see numbers.");
    click(el.querySelector(".aui-empty button"));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("error: title, text, folded details; retry calls retry once and onRetry once", async () => {
    const el = host();
    const retry = vi.fn(async () => {});
    const onRetry = vi.fn();
    KpiTiles.mount(el, { onRetry, state: { kind: "error", title: "Couldn't load the pipeline", text: "The CRM didn't answer.", details: "503 · req 8f2", retry } });
    expect(el.querySelector('[role="alert"]')).not.toBeNull();
    expect(el.querySelector(".aui-error__title")!.textContent).toBe("Error: Couldn't load the pipeline");
    expect(el.querySelector(".aui-error__details pre")!.textContent).toBe("503 · req 8f2");
    const btn = el.querySelector<HTMLButtonElement>(".aui-error__retry")!;
    click(btn);
    click(btn);
    await tick();
    expect(retry).toHaveBeenCalledTimes(1);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("ready after loading: the tiles replace the skeleton", () => {
    const el = host();
    const handle = KpiTiles.mount(el, { state: "loading" });
    handle.update({ state: "ready", data: data() });
    expect(el.querySelectorAll(".aui-sk-tile")).toHaveLength(0);
    expect(el.querySelectorAll(".aui-kpi__tile")).toHaveLength(4);
  });
});

describe("bad data", () => {
  const bad = () => {
    const d = data() as any;
    delete d.metrics[1].label;
    d.title = "<script>alert('x')</script> Pipeline";
    d.link = { label: "Open", href: "javascript:alert(1)" };
    d.metrics = [...d.metrics, ...Array.from({ length: 46 }, (_, i) => ({ label: `M${i}`, value: i }))];
    return d;
  };

  it("never throws; warns with the JSON path; validate() returns the same list", async () => {
    const el = host();
    const input = bad();
    const warnings = await captureWarnings(() => expect(() => KpiTiles.mount(el, { data: input, theme: still })).not.toThrow());
    expect(warnings).toContain("[agentic-ui] KpiTiles: data.metrics has 50 items; at most 6 are shown, the rest are cut");
    expect(warnings).toContain("[agentic-ui] KpiTiles: data.metrics[1].label is missing");
    expect(warnings).toContain("[agentic-ui] KpiTiles: data.link.href is not a safe URL (http, https, mailto, tel or a path); it is dropped");
    const issues = validate("KpiTiles", input);
    expect(issues.map((i) => `[agentic-ui] KpiTiles: ${i.path} ${i.message}`)).toEqual(warnings);
    expect(validate(KpiTiles, input)).toEqual(issues);
  });

  it("shows text as text, has 6 tiles at most and says how many more there are, drops the bad link, skips the tile with no label", async () => {
    const el = host();
    await captureWarnings(() => KpiTiles.mount(el, { data: bad(), theme: still }));
    expect(el.querySelector(".aui-kpi__more")!.textContent).toBe(`and ${bad().metrics.filter((m: Partial<KpiTilesData["metrics"][number]>) => typeof m.label === "string" && m.label && m.value !== undefined).length - 6} more`);
    expect(el.querySelector(".aui-kpi__title")!.textContent).toBe("<script>alert('x')</script> Pipeline");
    expect(el.querySelector("script")).toBeNull();
    expect(el.querySelectorAll(".aui-kpi__tile")).toHaveLength(6); // the one without a label doesn't take a tile's place
    const link = el.querySelector("a.aui-kpi__link");
    expect(link === null || !link.hasAttribute("href")).toBe(true);
    expect(el.querySelector('[href^="javascript"]')).toBeNull();
  });

  it("garbage instead of data renders the error-free empty shell, no throw", async () => {
    for (const junk of [null, 42, "x", { title: 5, metrics: "no" }, { metrics: [null, 3, { label: 1, value: {} }] }]) {
      const el = host();
      await captureWarnings(() => expect(() => KpiTiles.mount(el, { data: junk as never })).not.toThrow());
    }
  });

  it("validate on good data is empty", () => {
    expect(validate("KpiTiles", data())).toEqual([]);
  });
});

describe("KpiTiles: in a chat, and what the agent is told", () => {
  const show = (more: Partial<KpiTilesData> = {}, props: object = {}) => {
    const el = host();
    return { el, handle: KpiTiles.mount(el, { data: { ...data(), ...more }, theme: still, locale: "en-US", ...props }) };
  };

  it("has no icon of its own; the data's icon shows where there is room", () => {
    expect(show().el.querySelector(".aui-card__chip")).toBeNull();
    expect(show({ icon: "users" }).el.querySelector(".aui-kpi__icon")).not.toBeNull();
    expect(show({ icon: "users" }, { size: "compact" }).el.querySelector(".aui-kpi__icon")).toBeNull();
    expect(show({}, { state: "loading" }).el.querySelector(".aui-card__chip")).toBeNull();
  });

  it("loading has the tiles' own cells", () => {
    expect(show({}, { state: "loading" }).el.querySelectorAll(".aui-kpi__tile .aui-bone").length).toBeGreaterThanOrEqual(8);
  });

  it("tells the agent the numbers as the user reads them", () => {
    expect(show().handle.screen()).toEqual({
      component: "KpiTiles", phase: "ready",
      text: "\"Pipeline this quarter\" shows Open pipeline $1,284,000 (up 12.4% vs Q3), Win rate 31.5% (down 2.1% vs Q3), Deals closing 23 (no change, same as Q3), Avg. cycle (days) 38 (down 8.2% faster).",
      shown: { metrics: ["Open pipeline", "Win rate", "Deals closing", "Avg. cycle (days)"] },
    });
    expect(show({ title: "", metrics: [] }).handle.screen().text).toBe("The numbers have nothing to show.");
    expect(show({}, { state: "loading" }).handle.screen().phase).toBe("loading");
  });
});

// What CSS can't know: how long the numbers are. The layout itself is tested in a browser (tests/e2e/kpi-numbers.spec.ts).
describe("KpiTiles: room for the whole number", () => {
  it("is the widest number's, for every tile, and words don't count", () => {
    expect(room(["$1,284,000", "31.5%", "23"])).toBe(room(["$1,284,000"]));
    expect(room(["Not available this quarter", "23"])).toBe(room(["23"]));
    expect(room([])).toBe(1);
    // Chinese, Japanese and Korean characters are about two "0"s wide: four of them don't fit where four digits do.
    expect(room(["1234"])).toBeCloseTo(3.88, 2);
    expect(room(["1234\u4ebf\u5143"])).toBeCloseTo(3.88 + 2 * 1.77, 2); // 1234 yi yuan
    expect(room(["\uff11\uff12\uff13\uff14"])).toBeCloseTo(4 * 1.77, 2); // full-width 1234
    expect(room(["-$12,840,000.50"])).toBeGreaterThan(room(["$1,284,000"]));
    expect(room(["\u200f-12,840,000.50\u00a0\u200f\u20aa"])).toBe(room(["-12,840,000.50\u00a0\u20aa"])); // direction marks take no room
  });

  it("is whole from 10 on, and an endless number gets a row of its own", () => {
    expect(room(["CHF 12,840,000.50"]) % 1).toBe(0);
    const endless = "$1,284,000.00 to $12,840,000.50 USD";
    expect([wraps(endless), room([endless, "23"])]).toEqual([true, 99]);
    expect([wraps("-$12,840,000.50"), wraps("Not available this quarter, or the next"), isText("Enterprise"), isText("12.8M")]).toEqual([false, false, true, false]);
  });

  it("is on the grid from the first frame of the count-up: the final value's, not the counting one's", () => {
    const el = host();
    KpiTiles.mount(el, { data: { title: "T", metrics: [{ label: "A", value: -12840000.5, format: { style: "currency", currency: "USD", digits: 2 } }] }, locale: "en-US" });
    expect(el.querySelector<HTMLElement>(".aui-kpi__grid")!.style.getPropertyValue("--n")).toBe(String(room(["-$12,840,000.50"])));
  });

  it("a long value that is only words has itself as its title", () => {
    const el = host();
    KpiTiles.mount(el, { data: { title: "T", metrics: [{ label: "A", value: "Not available" }, { label: "B", value: 23 }] }, theme: still });
    expect([...el.querySelectorAll(".aui-kpi__value")].map((v) => v.getAttribute("title"))).toEqual(["Not available", null]);
  });
});
