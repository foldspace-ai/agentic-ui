// EntityCard, a read-only card with one record: what it draws, its links, its words, its states and bad data.
import { describe, expect, it, vi } from "vitest";
import { EntityCard, validate, type EntityCardData } from "../../src/index.ts";
import { fixtures } from "../../src/components/entity-card/fixtures.ts";
import { captureWarnings, click, tick } from "./helpers.ts";

const host = () => { const el = document.createElement("div"); document.body.append(el); return el; };
const data = (): EntityCardData => structuredClone(fixtures.default);
const still = { motion: "none" as const };
const text = (el: Element, sel: string) => [...el.querySelectorAll(sel)].map((x) => x.textContent);
const mount = (props: Parameters<typeof EntityCard.mount>[1]) => {
  const el = host();
  const handle = EntityCard.mount(el, { theme: still, locale: "en-US", ...props });
  return { el, handle };
};

describe("EntityCard", () => {
  it("renders the kind, name, subtitle, status, fields, tags, owner and link", () => {
    const { el } = mount({ data: data() });
    expect(el.querySelector("section")!.getAttribute("aria-label")).toBe("Account: Acme Logistics");
    expect(el.querySelector(".aui-entity__kind")!.textContent).toBe("Account");
    expect(el.querySelector("h3.aui-entity__name")!.textContent).toBe("Acme Logistics");
    expect(el.querySelector(".aui-entity__subtitle")!.textContent).toBe("Freight and logistics · Chicago, IL");
    expect(el.querySelector(".aui-entity__status")!.textContent).toBe("Active customer");
    expect(el.querySelector(".aui-entity__status")!.classList.contains("aui-badge--success")).toBe(true);
    expect(text(el, "dt")).toEqual(["ARR", "Plan", "Seats", "Renews", "Health score", "Website"]);
    expect(text(el, "dd .aui-num")[0]).toBe("$184,000");
    expect(text(el, ".aui-entity__hint")[0]).toBe("+18% this year");
    expect(el.querySelector(".aui-entity__tags")!.getAttribute("aria-label")).toBe("Tags");
    expect(text(el, ".aui-entity__tag")).toEqual(["Logistics", "Multi-region", "Priority support"]);
    expect(el.querySelector(".aui-entity__ownerName")!.textContent).toBe("Dana Ortiz");
    expect(el.querySelector(".aui-entity__ownerRole")!.textContent).toBe("Account owner");
    expect(el.querySelector("a.aui-entity__link")!.getAttribute("href")).toBe("/accounts/acc_10482");
  });

  it("the avatar is the initials, or the photo over them; a photo that fails leaves the initials", () => {
    const { el, handle } = mount({ data: data() });
    const avatar = el.querySelector(".aui-entity__avatar")!;
    expect(avatar.textContent).toBe("AL");
    expect(avatar.getAttribute("aria-hidden")).toBe("true");
    handle.update({ data: { ...data(), avatarUrl: "https://acme.example/logo.png", avatarShape: "circle" } });
    const img = el.querySelector(".aui-entity__avatar img")!;
    expect([img.getAttribute("src"), img.getAttribute("alt")]).toEqual(["https://acme.example/logo.png", ""]);
    expect(el.querySelector(".aui-entity__avatar")!.classList.contains("aui-avatar--circle")).toBe(true);
    img.dispatchEvent(new Event("error"));
    expect(el.querySelector(".aui-entity__avatar img")).toBeNull();
    expect(el.querySelector(".aui-entity__avatar")!.textContent).toBe("AL");
  });

  it("a name with a number in it has an icon, not initials; a photo still covers it, and the owner keeps the initials", () => {
    const { el, handle } = mount({ data: data() });
    const avatar = () => el.querySelector(".aui-entity__avatar")!;
    expect(avatar().querySelector("svg")).toBeNull();
    for (const name of ["Order 5531", "INV-2041", "2026 renewal", "طلب ٥٥٣١"]) {
      handle.update({ data: { ...data(), name } });
      expect([avatar().textContent, avatar().querySelectorAll("svg").length, avatar().getAttribute("aria-hidden")], name).toEqual(["", 1, "true"]);
      expect(el.querySelector(".aui-entity__ownerAvatar")!.textContent).toBe("DO");
    }
    handle.update({ data: { ...data(), name: "Order 5531", avatarUrl: "/box.png" } });
    avatar().querySelector("img")!.dispatchEvent(new Event("error"));
    expect([avatar().querySelectorAll("img").length, avatar().querySelectorAll("svg").length]).toEqual([0, 1]);
    handle.update({ data: data() });
    expect([avatar().textContent, avatar().querySelector("svg")]).toEqual(["AL", null]);
  });

  it("a meter has its label and value, and is kept between 0 and 100", () => {
    const fields = [{ label: "Seats", value: "240 of 250", meter: 96, tone: "warning" as const }, { label: "Over", value: 1, meter: 140 }, { label: "Under", value: 1, meter: -4 }];
    const { el } = mount({ data: { name: "Acme", fields } });
    const meters = [...el.querySelectorAll('[role="meter"]')];
    expect(meters.map((m) => [m.getAttribute("aria-label"), m.getAttribute("aria-valuenow"), m.getAttribute("data-tone")])).toEqual([["Seats", "96", "warning"], ["Over", "100", "primary"], ["Under", "0", "primary"]]);
    expect(meters.map((m) => m.querySelector<HTMLElement>("span")!.style.width)).toEqual(["96%", "100%", "0%"]);
  });

  it("12 fields: a chat shows all of them, with no button and nothing cut; past 12, it says how many more", async () => {
    const fields = (n: number) => Array.from({ length: n }, (_, i) => ({ label: `F${i}`, value: i }));
    const { el, handle } = mount({ data: { name: "Acme", fields: fields(12) }, size: "compact" });
    expect([text(el, "dt").length, el.querySelector(".aui-more__btn"), el.querySelector(".aui-pager"), el.querySelector("[data-open]")]).toEqual([12, null, null, null]);
    expect(handle.screen()).toMatchObject({ text: "The user sees \"Acme\" with 12 of 12 fields." });
    await captureWarnings(() => {
      const past = mount({ data: { name: "Acme", fields: fields(15) }, size: "compact" }).el;
      expect([text(past, "dt").length, text(past, ".aui-pages__rest")]).toEqual([12, ["and 3 more"]]);
    });
  });

  it("tells the agent what the card says about the record", () => {
    expect(mount({ data: data() }).handle.screen()).toMatchObject({
      text: "The user sees Account \"Acme Logistics\", Active customer, with 6 of 6 fields.", shown: { fields: ["ARR", "Plan", "Seats", "Renews", "Health score", "Website"] },
    });
  });

  it("a field left alone on its row takes the whole row", () => {
    const f = (label: string, wide?: boolean) => ({ label, value: label, ...(wide && { wide }) });
    const wide = (el: Element) => [...el.querySelectorAll(".aui-entity__field")].map((x) => x.hasAttribute("data-wide"));
    expect(wide(mount({ data: { name: "A", fields: [f("1"), f("2"), f("3")] } }).el)).toEqual([false, false, true]);
    expect(wide(mount({ data: { name: "A", fields: [f("1"), f("2", true), f("3"), f("4")] } }).el)).toEqual([true, true, false, false]);
    const chat = mount({ data: { name: "A", fields: [f("1", true), ..."2345678".split("").map((l) => f(l))] }, size: "compact" }).el;
    expect(wide(chat)).toEqual([true, false, false, false, false, false, false, true]);
  });

  it("links: one can be primary; another site opens in a new tab, your app's page in place of this one, mail in neither", () => {
    const { el } = mount({ data: structuredClone(fixtures.contact) });
    const links = [...el.querySelectorAll("a.aui-entity__link")];
    expect(links.map((l) => [l.textContent, l.classList.contains("aui-btn--primary"), l.getAttribute("target")])).toEqual([["Email", false, null], ["Open contact", true, "_top"]]);
    expect(links[0]!.classList.contains("aui-btn--ghost")).toBe(true);
    const site = mount({ data: data() }).el.querySelector("dd a")!;
    expect([site.getAttribute("target"), site.getAttribute("rel")]).toEqual(["_blank", "noopener noreferrer"]);
  });

  it("at most two links; one with no href shows only when the app handles clicks, as a button", async () => {
    const links = [{ label: "Assign", id: "assign" }, { label: "Open", href: "/a/1" }];
    expect(text(mount({ data: { ...data(), links } }).el, ".aui-entity__link")).toEqual(["Open"]);
    const onLinkClick = vi.fn();
    const { el } = mount({ data: { ...data(), links }, onLinkClick });
    const button = el.querySelector("button.aui-entity__link")!;
    expect([button.textContent, button.getAttribute("type")]).toEqual(["Assign", "button"]);
    click(button);
    expect(onLinkClick.mock.calls).toEqual([[{ label: "Assign", id: "assign" }]]);
    await captureWarnings(() => {
      const three = mount({ data: { ...data(), links: [1, 2, 3].map((n) => ({ label: `L${n}`, href: `/${n}` })) } }).el;
      expect(text(three, ".aui-entity__link")).toEqual(["L1", "L2"]);
    });
  });

  it("a click on a footer link or a field's link is cancelable and named; onLinkClick gets the event's detail", () => {
    const onLinkClick = vi.fn((_d: object) => false as const);
    const { el } = mount({ data: data(), onLinkClick });
    const events: unknown[] = [];
    el.addEventListener("aui-link-click", (e) => events.push((e as CustomEvent).detail));
    for (const a of el.querySelectorAll("a")) {
      const ev = new MouseEvent("click", { bubbles: true, cancelable: true });
      a.dispatchEvent(ev);
      expect(ev.defaultPrevented).toBe(true);
    }
    expect(onLinkClick.mock.calls.map((c) => c[0])).toEqual([
      { label: "Website", href: "https://acme.example" },
      { label: "Open account", id: "open", href: "/accounts/acc_10482" },
    ]);
    expect(events).toEqual(onLinkClick.mock.calls.map((c) => c[0]));
  });

  it("is read-only: onReady fires once and means displayed; shown and link_clicked are its flow events", async () => {
    expect([EntityCard.def.kind, EntityCard.def.reports.map((r) => [r.from, r.means])]).toEqual(["read-only", [["onReady", "displayed"]]]);
    const onReady = vi.fn(), onTrack = vi.fn();
    const { el, handle } = mount({ data: data(), onReady, onTrack, onLinkClick: () => false });
    handle.update({ data: data() });
    await tick();
    click(el.querySelector("a.aui-entity__link"));
    click(el.querySelector("a.aui-entity__link"));
    expect(onReady).toHaveBeenCalledTimes(1);
    expect(onTrack.mock.calls.map((c) => c[0].event)).toEqual(["shown", "link_clicked"]);
    expect(JSON.stringify(onTrack.mock.calls)).not.toContain("Acme");
  });

  it("update() draws the new record in place", () => {
    const { el, handle } = mount({ data: data() });
    const card = el.querySelector("section");
    handle.update({ data: { name: "Globex", fields: [] } });
    expect(el.querySelector("section")).toBe(card);
    expect(card!.getAttribute("aria-label")).toBe("Globex");
    expect(el.querySelectorAll("dl, .aui-entity__tags, footer, .aui-badge, .aui-entity__kind")).toHaveLength(0);
  });
});

describe("EntityCard: classNames, labels, locale", () => {
  it("puts the app's classes on named parts and its words in place of the defaults", () => {
    const { el } = mount({
      data: data(),
      classNames: { root: "my-root", name: "my-name", field: "my-field", status: "my-status" },
      labels: { card: (p: { kind: string; name: string }) => `${p.name} (${p.kind})`, tags: "Labels" },
    });
    expect(el.querySelector(".aui-entity.my-root")).not.toBeNull();
    expect(el.querySelectorAll("h3.my-name, .aui-badge.my-status")).toHaveLength(2);
    expect(el.querySelectorAll(".aui-entity__field.my-field")).toHaveLength(6);
    expect(el.querySelector("section")!.getAttribute("aria-label")).toBe("Acme Logistics (Account)");
    expect(el.querySelector("ul")!.getAttribute("aria-label")).toBe("Labels");
  });

  it("formats numbers in the reader's locale and mirrors the link's arrow", () => {
    const { el } = mount({ data: data(), locale: "he-IL", dir: "rtl" });
    expect(text(el, "dd .aui-num")[0]).toBe(new Intl.NumberFormat("he-IL", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(184000));
    expect(el.querySelector(".aui-entity__link .aui-icon--dir")).not.toBeNull();
  });
});

describe("EntityCard: states", () => {
  it("loading: the record's shape in bones, with the name when it is known", () => {
    const { el, handle } = mount({ state: "loading", data: { kind: "Account", name: "Acme Logistics", fields: [] } });
    const card = el.querySelector('[role="status"]')!;
    expect([card.getAttribute("aria-busy"), card.textContent!.includes("Loading…")]).toEqual(["true", true]);
    expect(el.querySelector(".aui-entity__name")!.textContent).toBe("Acme Logistics");
    expect(el.querySelectorAll(".aui-entity__field .aui-bone")).toHaveLength(12);
    handle.update({ state: "ready", data: data() });
    expect(el.querySelectorAll(".aui-bone")).toHaveLength(0);
  });

  it("empty and error: the record's name over the message; retry runs once", async () => {
    const onRetry = vi.fn();
    const { el, handle } = mount({ state: { kind: "empty", title: "No account named Acme Freight" }, data: { name: "Account search", kind: "Acme Freight", fields: [] }, onRetry });
    expect(el.querySelector(".aui-card__title")!.textContent).toBe("Account search");
    expect(el.querySelector(".aui-empty__title")!.textContent).toBe("No account named Acme Freight");
    handle.update({ state: { kind: "error", title: "Couldn't load this account" } });
    click(el.querySelector(".aui-error__retry"));
    await tick();
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

describe("EntityCard: bad data", () => {
  it("never throws, says the JSON path, shows text as text and drops what can't be drawn", async () => {
    const bad = {
      name: "<b>Acme</b>", avatarUrl: "javascript:alert(1)", status: { label: 7 }, owner: { role: "x" }, tags: ["ok", 4, null],
      fields: [{ value: 1 }, { label: "Site", value: "x", href: "javascript:alert(1)" }, { label: "Odd", value: {} }, null, { label: "Tone", value: 2, meter: "9", tone: "loud" }],
      links: [{ label: "Open", href: "javascript:alert(1)" }, 4],
    };
    let el!: HTMLElement;
    const warnings = await captureWarnings(() => { el = mount({ data: bad as never }).el; });
    expect(warnings).toEqual(validate("EntityCard", bad).map((i) => `[agentic-ui] EntityCard: ${i.path} ${i.message}`));
    expect(warnings).toContain("[agentic-ui] EntityCard: data.fields[0].label is missing");
    expect(warnings).toContain("[agentic-ui] EntityCard: data.links[0].href is not a safe URL (http, https, mailto, tel or a path); it is dropped");
    expect(el.querySelector("h3")!.textContent).toBe("<b>Acme</b>");
    expect(text(el, "dt")).toEqual(["Site", "Tone"]);
    expect(text(el, ".aui-entity__tag")).toEqual(["ok"]);
    expect(el.querySelectorAll("a, b, img, footer, .aui-badge, [role=meter]")).toHaveLength(0);
  });

  it("garbage instead of data draws an empty card, no throw", async () => {
    for (const junk of [undefined, null, 42, "x", [], { name: 5, fields: "no", tags: {}, links: 1, owner: 2 }]) {
      const el = host();
      await captureWarnings(() => expect(() => EntityCard.mount(el, { data: junk as never })).not.toThrow());
      expect(el.querySelector("section.aui-entity__card"), String(junk)).not.toBeNull();
    }
    expect(validate("EntityCard", data())).toEqual([]);
  });
});

describe("EntityCard: a value to copy", () => {
  const d = (): EntityCardData => ({ name: "Acme", fields: [{ label: "Account ID", value: "acc_10482", copyable: true }, { label: "ARR", value: 184000, format: { style: "currency", currency: "USD" }, copyable: true }, { label: "Plan", value: "Scale" }] });
  const copies = (el: Element) => [...el.querySelectorAll<HTMLButtonElement>(".aui-entity__copy button")];

  it("only the fields that say so have the button, named by the field; it copies the value as the data has it, not as it shows", async () => {
    const written: string[] = [];
    const kept = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (t: string) => { written.push(t); } } });
    const { el } = mount({ data: d() });
    expect(copies(el).map((b) => b.getAttribute("aria-label"))).toEqual(["Copy Account ID", "Copy ARR"]);
    for (const b of copies(el)) click(b);
    await tick();
    expect(written).toEqual(["acc_10482", "184000"]);
    expect(text(el, ".aui-entity__copy [role=status]")).toEqual(["Copied", "Copied"]);
    if (kept) Object.defineProperty(navigator, "clipboard", kept); else delete (navigator as { clipboard?: unknown }).clipboard;
  });

  it("says so when the browser refuses", async () => {
    const kept = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async () => { throw new Error("no"); } } });
    const { el } = mount({ data: d() });
    click(copies(el)[0]!);
    await tick();
    expect(text(el, ".aui-entity__copy [role=status]")[0]).toBe("Couldn't copy");
    if (kept) Object.defineProperty(navigator, "clipboard", kept); else delete (navigator as { clipboard?: unknown }).clipboard;
  });
});
