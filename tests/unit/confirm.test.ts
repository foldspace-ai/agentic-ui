// Confirm, the input card (classes and labels, RTL, double click, states, bad data, and what it reports: submit / cancel).
import { describe, expect, it, vi } from "vitest";
import { Confirm, validate, type ConfirmData } from "../../src/index.ts";
import { fixtures } from "../../src/components/confirm/fixtures.ts";
import { captureWarnings, click, tick } from "./helpers.ts";

const host = () => { const el = document.createElement("div"); document.body.append(el); return el; };
const data = (): ConfirmData => structuredClone(fixtures.default);
const danger = (): ConfirmData => structuredClone(fixtures.destructive);
const still = { motion: "none" as const };
const q = <T extends Element = HTMLElement>(el: Element, sel: string) => el.querySelector<T>(sel)!;
const type = (input: HTMLInputElement, value: string) => {
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
};
/** A promise the test settles by hand. */
function deferred<T = void>() {
  let resolve!: (v: T) => void, reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
}

describe("Confirm", () => {
  it("renders the title, subtitle, summary, the before/after rows, the impact line and the two buttons", () => {
    const el = host();
    Confirm.mount(el, { data: data(), theme: still, locale: "en-US" });
    expect(q(el, ".aui-confirm__title").textContent).toBe("Add 5 seats");
    expect(q(el, ".aui-confirm__subtitle").textContent).toBe("Team plan · billed monthly");
    expect(q(el, ".aui-confirm__summary").textContent).toContain("from 20 to 25 seats");
    const rows = el.querySelectorAll(".aui-confirm__row");
    expect(rows).toHaveLength(3);
    expect(q(el, ".aui-confirm__changes").getAttribute("aria-label")).toBe("What changes");
    expect(rows[0]!.textContent).toBe("Seatsfrom 20to 25");
    expect(rows[1]!.querySelector("ins")!.textContent).toBe("to $1,975");
    expect(rows[0]!.getAttribute("data-change")).toBe("changed");
    expect(q(el, ".aui-confirm__impact").textContent).toContain("$65.83 today");
    expect(q(el, ".aui-confirm__cancel").textContent).toBe("Cancel");
    expect(q(el, ".aui-confirm__confirm").textContent).toBe("Add 5 seats");
    expect(q(el, "section").getAttribute("aria-describedby")).toBe(q(el, ".aui-confirm__summary").id);
  });

  it("is an input card: its reports say what onSubmit and onCancel mean and what to pass on", () => {
    expect(Confirm.def.kind).toBe("input");
    expect(Confirm.def.reports.map((r) => [r.from, r.means])).toEqual([["onSubmit", "submitted"], ["onCancel", "cancelled"]]);
    expect(Confirm.def.reports[0]!.result).toContain("{ confirmed: true }");
    expect(Confirm.def.events.submit!.detail).toBe("{ confirmed: true }");
  });

  it("confirm: onSubmit gets { confirmed: true }, the aui-submit event the same detail, then the done line with its link", async () => {
    const el = host();
    const onSubmit = vi.fn();
    const events: unknown[] = [];
    el.addEventListener("aui-submit", (e) => events.push((e as CustomEvent).detail));
    Confirm.mount(el, { data: data(), onSubmit });
    click(q(el, ".aui-confirm__confirm"));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({ confirmed: true });
    expect(events).toEqual([{ confirmed: true }]);
    expect(events[0]).toBe(onSubmit.mock.calls[0]![0]); // the same object, not a copy
    await tick();
    expect(q(el, ".aui-confirm__done").getAttribute("role")).toBe("status");
    expect(q(el, ".aui-confirm__doneTitle").textContent).toBe("5 seats added");
    expect(q(el, ".aui-confirm__doneText").textContent).toContain("25 seats");
    expect(q<HTMLAnchorElement>(el, "a.aui-confirm__link").getAttribute("href")).toBe("/settings/billing");
    expect(el.querySelector(".aui-confirm__confirm")).toBeNull();
  });

  it("onSubmit resolving to { url } links the done line there", async () => {
    const el = host();
    Confirm.mount(el, { data: data(), onSubmit: async () => ({ url: "/settings/billing/invoices/42" }) });
    click(q(el, ".aui-confirm__confirm"));
    await tick();
    expect(q(el, "a.aui-confirm__link").getAttribute("href")).toBe("/settings/billing/invoices/42");
  });

  it("cancel: onCancel once, the aui-cancel event, then the cancelled line; nothing fires again", async () => {
    const el = host();
    const onCancel = vi.fn();
    const onSubmit = vi.fn();
    const events: string[] = [];
    el.addEventListener("aui-cancel", (e) => events.push(e.type));
    Confirm.mount(el, { data: data(), onCancel, onSubmit });
    const cancel = q(el, ".aui-confirm__cancel");
    click(cancel);
    click(cancel);
    await tick();
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(events).toEqual(["aui-cancel"]);
    expect(q(el, ".aui-confirm__cancelled").textContent).toBe("Cancelled. Your plan stays at 20 seats.");
    expect(el.querySelector("button")).toBeNull();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("destructive: the alert note, an error-colored confirm button with a trash icon, unlocked by typing the word", () => {
    const el = host();
    const onSubmit = vi.fn();
    Confirm.mount(el, { data: danger(), onSubmit });
    expect(q(el, ".aui-confirm").getAttribute("data-tone")).toBe("destructive");
    expect(q(el, ".aui-confirm__alert").textContent).toBe("This can't be undone. Their run history is deleted too.");
    const go = q<HTMLButtonElement>(el, ".aui-confirm__confirm");
    expect(go.classList.contains("aui-btn--danger")).toBe(true);
    expect(go.textContent).toBe("Delete 3 automations");
    expect(go.querySelector("svg")).not.toBeNull();
    expect(go.disabled).toBe(true);
    expect(q(el, ".aui-confirm__type label").textContent).toBe("Type delete to confirm");
    expect(q(el, ".aui-confirm__type code").textContent).toBe("delete");
    const rows = el.querySelectorAll(".aui-confirm__row");
    expect(rows[0]!.getAttribute("data-change")).toBe("removed");
    expect(rows[0]!.querySelector(".aui-confirm__tag")!.textContent).toBe("Deleted");
    const input = q<HTMLInputElement>(el, ".aui-confirm__input");
    type(input, "delet");
    click(go);
    expect(onSubmit).not.toHaveBeenCalled();
    type(input, " Delete ");
    expect(go.disabled).toBe(false);
    expect(q(el, ".aui-confirm__type").hasAttribute("data-match")).toBe(true);
    click(go);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("size: on the root, and the icon only where there is a page's room", () => {
    const el = host();
    const handle = Confirm.mount(el, { data: data(), size: "compact" });
    expect(q(el, ".aui-confirm").getAttribute("data-size")).toBe("compact");
    expect(el.querySelector(".aui-confirm__icon")).toBeNull();
    handle.update({ size: "full" });
    expect(el.querySelector(".aui-confirm__icon")).not.toBeNull();
  });

  it("a long list of changes turns pages in a chat, with no \"Show all\"; in full they all show; past 100 it says how many more", () => {
    const el = host();
    const many = (n: number) => ({ ...data(), changes: Array.from({ length: n }, (_, i) => ({ field: `Seat ${i + 1}`, to: "Free" })) });
    const rows = () => el.querySelectorAll(".aui-confirm__row").length;
    const handle = Confirm.mount(el, { data: many(12), size: "compact" });
    expect([rows(), q(el, ".aui-pager [role=status]").textContent, el.querySelector(".aui-more__btn"), el.querySelector("[data-open]")]).toEqual([5, "1–5 of 12", null, null]);
    click(q(el, ".aui-pager__next"));
    expect([rows(), q(el, ".aui-pager [role=status]").textContent]).toEqual([5, "6–10 of 12"]);
    // More than 15 changes: 10 on a page, so 100 of them are 10 pages and not 20.
    handle.update({ data: many(130), labels: { notShown: "{count} others" } });
    expect([rows(), q(el, ".aui-pages__rest").textContent]).toEqual([10, "30 others"]);
    handle.update({ data: many(12), size: "full" });
    expect([rows(), el.querySelector(".aui-pager")]).toEqual([12, null]);
  });

  it("nothing is approved unseen: the button waits until every page of changes was on the screen, and says so", () => {
    const el = host(), onSubmit = vi.fn();
    const many = { ...data(), changes: Array.from({ length: 14 }, (_, i) => ({ field: `Price ${i + 1}`, from: "$10", to: "$12" })) };
    Confirm.mount(el, { data: many, size: "compact", onSubmit });
    const confirm = () => q<HTMLButtonElement>(el, ".aui-confirm__confirm"), seen = () => q(el, ".aui-confirm__seen").textContent;
    expect([confirm().disabled, seen()]).toEqual([true, "See every page to confirm"]);
    click(confirm());
    expect(onSubmit).not.toHaveBeenCalled();
    click(q(el, ".aui-pager__next"));
    expect(confirm().disabled).toBe(true);
    click(q(el, ".aui-pager__next"));
    expect([confirm().disabled, seen()]).toEqual([false, "You saw all 14"]);
    // Going back doesn't lock it again.
    click(q(el, ".aui-pager__turn"));
    expect(confirm().disabled).toBe(false);
    click(confirm());
    expect(onSubmit).toHaveBeenCalledWith({ confirmed: true });
    // One page, or a page with room for all: nothing to wait for, and no line.
    const short = host();
    Confirm.mount(short, { data: data(), size: "compact" });
    expect([q<HTMLButtonElement>(short, ".aui-confirm__confirm").disabled, short.querySelector(".aui-confirm__seen")]).toEqual([false, null]);
  });
});

describe("double-click Confirm, a slow or failing onSubmit", () => {
  it("double-click: onSubmit once; while it runs the card is busy and both buttons are disabled", async () => {
    const el = host();
    const d = deferred();
    const onSubmit = vi.fn(() => d.promise);
    Confirm.mount(el, { data: data(), onSubmit });
    const go = q<HTMLButtonElement>(el, ".aui-confirm__confirm");
    click(go);
    click(go);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(go.disabled).toBe(true);
    expect(q<HTMLButtonElement>(el, ".aui-confirm__cancel").disabled).toBe(true);
    expect(q(el, "section").getAttribute("aria-busy")).toBe("true");
    expect(go.textContent).toBe("Updating…");
    click(q(el, ".aui-confirm__cancel"));
    d.resolve();
    await tick();
    expect(q(el, ".aui-confirm__doneTitle").textContent).toBe("5 seats added");
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("the second click of a double-click that lands on the done line's link doesn't follow it (a quick onSubmit)", () => {
    const el = host();
    Confirm.mount(el, { data: data(), onSubmit: () => {} });
    click(q(el, ".aui-confirm__confirm"));
    const second = new MouseEvent("click", { bubbles: true, cancelable: true, detail: 2 });
    q(el, "a.aui-confirm__link").dispatchEvent(second);
    expect(second.defaultPrevented).toBe(true);
  });

  it("an update() while onSubmit runs keeps it busy", async () => {
    const el = host();
    const d = deferred();
    const handle = Confirm.mount(el, { data: data(), onSubmit: () => d.promise });
    click(q(el, ".aui-confirm__confirm"));
    handle.update({ labels: { cancel: "Back" } });
    expect(q<HTMLButtonElement>(el, ".aui-confirm__confirm").disabled).toBe(true);
    expect(q(el, ".aui-confirm__cancel").textContent).toBe("Back");
    d.resolve();
    await tick();
    expect(el.querySelector(".aui-confirm__done")).not.toBeNull();
  });

  it("a rejecting onSubmit keeps the card open with the error; the next press tries again", async () => {
    const el = host();
    const onSubmit = vi.fn()
      .mockRejectedValueOnce(new Error("Your card was declined. Update it in Billing, then try again."))
      .mockResolvedValueOnce(undefined);
    Confirm.mount(el, { data: data(), onSubmit });
    click(q(el, ".aui-confirm__confirm"));
    await tick();
    const error = q(el, ".aui-confirm__error");
    expect(error.getAttribute("role")).toBe("alert");
    expect(error.hidden).toBe(false);
    expect(error.textContent).toBe("Your card was declined. Update it in Billing, then try again.");
    const go = q<HTMLButtonElement>(el, ".aui-confirm__confirm");
    expect(go.disabled).toBe(false);
    expect(q<HTMLButtonElement>(el, ".aui-confirm__cancel").disabled).toBe(false);
    expect(el.querySelector(".aui-confirm__done")).toBeNull();
    click(go);
    expect(q(el, ".aui-confirm__error").hidden).toBe(true);
    await tick();
    expect(onSubmit).toHaveBeenCalledTimes(2);
    expect(el.querySelector(".aui-confirm__done")).not.toBeNull();
  });

  it("a throw (or a rejection without a message) shows the default failure words", async () => {
    const el = host();
    Confirm.mount(el, { data: data(), onSubmit: () => { throw new Error(""); } });
    click(q(el, ".aui-confirm__confirm"));
    await tick();
    expect(q(el, ".aui-confirm__error").textContent).toBe("That didn't go through. Try again.");
  });

  it("a slow onCancel: busy, both disabled, cancelled when it resolves; a rejection keeps it open with the error", async () => {
    const el = host();
    const d = deferred();
    const onCancel = vi.fn().mockReturnValueOnce(Promise.reject(new Error("Couldn't reach the server."))).mockReturnValueOnce(d.promise);
    const onSubmit = vi.fn();
    Confirm.mount(el, { data: data(), onCancel, onSubmit });
    click(q(el, ".aui-confirm__cancel"));
    await tick();
    expect(q(el, ".aui-confirm__error").textContent).toBe("Couldn't reach the server.");
    click(q(el, ".aui-confirm__cancel"));
    expect(q(el, ".aui-confirm__cancel").textContent).toBe("Cancelling…");
    expect(q<HTMLButtonElement>(el, ".aui-confirm__confirm").disabled).toBe(true);
    click(q(el, ".aui-confirm__confirm"));
    expect(onSubmit).not.toHaveBeenCalled();
    d.resolve();
    await tick();
    expect(onCancel).toHaveBeenCalledTimes(2);
    expect(el.querySelector(".aui-confirm__cancelled")).not.toBeNull();
  });
});

describe("classNames, labels (incl. a function), data-* state attributes", () => {
  it("puts the user's classes on named parts and their words on screen and in screen-reader text", () => {
    const el = host();
    Confirm.mount(el, {
      data: { ...danger(), confirmLabel: undefined, warning: undefined, removedLabel: undefined },
      classNames: { root: "my-root", title: "my-title", row: "my-row", confirm: "my-go", cancel: "my-cancel" },
      labels: {
        typeToConfirm: (p: { word: string }) => `Escribe «${p.word}» para confirmar`,
        delete: "Borrar", cancel: "Cancelar", warning: "No se puede deshacer.", removed: "Quitado", was: "era ", changes: "Qué cambia",
      },
    });
    expect(el.querySelector(".aui-confirm.my-root")).not.toBeNull();
    expect(el.querySelector(".aui-confirm__title.my-title")).not.toBeNull();
    expect(el.querySelectorAll(".aui-confirm__row.my-row")).toHaveLength(3);
    expect(q(el, ".aui-confirm__confirm.my-go").textContent).toBe("Borrar");
    expect(q(el, ".aui-confirm__cancel.my-cancel").textContent).toBe("Cancelar");
    expect(q(el, ".aui-confirm__alert").textContent).toBe("No se puede deshacer.");
    expect(q(el, ".aui-confirm__type label").textContent).toBe("Escribe «delete» para confirmar");
    expect(q(el, ".aui-confirm__row .aui-confirm__tag").textContent).toBe("Quitado");
    expect(q(el, ".aui-confirm__row del").textContent).toBe("era Active");
    expect(q(el, ".aui-confirm__changes").getAttribute("aria-label")).toBe("Qué cambia");
  });

  it("state is in attributes a stylesheet can target: data-phase on the card, data-change on rows, data-tone", async () => {
    const el = host();
    const d = deferred();
    Confirm.mount(el, { data: data(), onSubmit: () => d.promise });
    expect(q(el, "section").getAttribute("data-phase")).toBe("idle");
    expect(q(el, ".aui-confirm").getAttribute("data-tone")).toBe("default");
    click(q(el, ".aui-confirm__confirm"));
    expect(q(el, "section").getAttribute("data-phase")).toBe("busy");
    d.resolve();
    await tick();
    expect(q(el, "section").getAttribute("data-phase")).toBe("done");
  });
});

describe("rtl and he-IL", () => {
  it("formats numbers in Israeli format, sets dir on the root, and the arrow between values flips", () => {
    const el = host();
    Confirm.mount(el, { data: data(), locale: "he-IL", dir: "rtl" });
    const root = q(el, ".aui-confirm");
    expect(root.getAttribute("dir")).toBe("rtl");
    expect(root.getAttribute("lang")).toBe("he-IL");
    const price = new Intl.NumberFormat("he-IL", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(1975);
    expect(el.querySelectorAll(".aui-confirm__row ins")[1]!.textContent).toBe(`to ${price}`);
    expect(q(el, ".aui-confirm__values .aui-icon").classList.contains("aui-icon--dir")).toBe(true);
  });
});

describe("each state with its fields", () => {
  it("loading: the summary, the rows (as many as the data has) and the buttons in bones, announced politely", () => {
    const el = host();
    Confirm.mount(el, { state: "loading", data: { title: "Add 5 seats", summary: "", changes: [{ field: "a" }, { field: "b" }] } });
    const card = q(el, '[role="status"]');
    expect(card.getAttribute("aria-busy")).toBe("true");
    expect(card.textContent).toContain("Loading…");
    expect(q(el, ".aui-card__title").textContent).toBe("Add 5 seats");
    expect(el.querySelectorAll(".aui-confirm__sk-row")).toHaveLength(2);
    expect(el.querySelector("button")).toBeNull();
  });

  it("empty: title, text, icon and an action that runs once", () => {
    const el = host();
    const onClick = vi.fn();
    Confirm.mount(el, { state: { kind: "empty", title: "Nothing to change", text: "The plan already has 25 seats.", icon: "check", action: { label: "Open billing", onClick } } });
    expect(q(el, ".aui-empty__title").textContent).toBe("Nothing to change");
    expect(q(el, ".aui-empty__text").textContent).toBe("The plan already has 25 seats.");
    click(q(el, ".aui-empty button"));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("error: title, text, details; retry once and onRetry once; Cancel reports onCancel once (the agent stops waiting)", async () => {
    const el = host();
    const retry = vi.fn(async () => {});
    const onRetry = vi.fn();
    const onCancel = vi.fn();
    Confirm.mount(el, { onRetry, onCancel, data: { title: "Change seats", summary: "" }, state: { kind: "error", title: "Couldn't preview the change", text: "Billing didn't answer.", details: "502 · req 77", retry } });
    expect(q(el, ".aui-error__title").textContent).toBe("Error: Couldn't preview the change");
    expect(q(el, ".aui-error__text").textContent).toBe("Billing didn't answer.");
    expect(q(el, ".aui-error__details pre").textContent).toBe("502 · req 77");
    const btn = q(el, ".aui-error__retry");
    click(btn);
    click(btn);
    await tick();
    expect(retry).toHaveBeenCalledTimes(1);
    expect(onRetry).toHaveBeenCalledTimes(1);
    const cancel = q(el, ".aui-confirm__cancel");
    click(cancel);
    click(cancel);
    await tick();
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(el.querySelector(".aui-confirm__cancelled")).not.toBeNull();
  });

  it("ready after loading: the card replaces the bones", () => {
    const el = host();
    const handle = Confirm.mount(el, { state: "loading" });
    handle.update({ state: "ready", data: data() });
    expect(el.querySelectorAll(".aui-confirm__sk-row")).toHaveLength(0);
    expect(el.querySelectorAll(".aui-confirm__row")).toHaveLength(3);
  });
});

describe("bad data", () => {
  const bad = () => {
    const d = data() as any;
    delete d.summary;
    d.title = "<script>alert('x')</script> Add seats";
    d.changes = [{ from: 1, to: 2 }, ...d.changes, { field: "<img src=x onerror=alert(1)>", from: {}, to: [] }];
    d.done.link.href = "javascript:alert(1)";
    return d;
  };

  it("never throws; warns with the JSON path; validate() returns the same list", async () => {
    const el = host();
    const input = bad();
    const warnings = await captureWarnings(() => expect(() => Confirm.mount(el, { data: input })).not.toThrow());
    expect(warnings).toContain("[agentic-ui] Confirm: data.summary is missing");
    expect(warnings).toContain("[agentic-ui] Confirm: data.changes[0].field is missing");
    expect(warnings).toContain("[agentic-ui] Confirm: data.done.link.href is not a safe URL (http, https, mailto, tel or a path); it is dropped");
    const issues = validate("Confirm", input);
    expect(issues.map((i) => `[agentic-ui] Confirm: ${i.path} ${i.message}`)).toEqual(warnings);
    expect(validate(Confirm, input)).toEqual(issues);
  });

  it("shows text as text, skips the row with no field, drops the bad link on the done line", async () => {
    const el = host();
    await captureWarnings(() => Confirm.mount(el, { data: bad(), onSubmit: () => {} }));
    expect(q(el, ".aui-confirm__title").textContent).toBe("<script>alert('x')</script> Add seats");
    expect(el.querySelector("script, img")).toBeNull();
    const rows = el.querySelectorAll(".aui-confirm__row");
    expect(rows).toHaveLength(4);
    expect(rows[3]!.querySelector(".aui-confirm__field")!.textContent).toBe("<img src=x onerror=alert(1)>");
    expect(rows[3]!.textContent).toContain("Not set");
    click(q(el, ".aui-confirm__confirm"));
    await tick();
    expect(el.querySelector(".aui-confirm__done")).not.toBeNull();
    expect(el.querySelector('[href^="javascript"]')).toBeNull();
    expect(el.querySelector("a.aui-confirm__link")).toBeNull();
  });

  it("an unsafe url from onSubmit is dropped too", async () => {
    const el = host();
    Confirm.mount(el, { data: { ...data(), done: { title: "Done" } }, onSubmit: async () => ({ url: "javascript:alert(1)" }) });
    click(q(el, ".aui-confirm__confirm"));
    await tick();
    expect(el.querySelector("a")).toBeNull();
  });

  it("garbage instead of data: no throw", async () => {
    for (const junk of [null, 42, "x", { title: 5, changes: "no" }, { changes: [null, 3, { field: 1 }], tone: "weird", confirmWord: 7 }]) {
      const el = host();
      await captureWarnings(() => expect(() => Confirm.mount(el, { data: junk as never })).not.toThrow());
      expect(el.querySelector(".aui-confirm")).not.toBeNull();
    }
  });

  it("validate on good data is empty", () => {
    expect(validate("Confirm", data())).toEqual([]);
    expect(validate("Confirm", danger())).toEqual([]);
  });
});
