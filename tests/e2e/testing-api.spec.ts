// startTesting(): what an AI agent (GPT, Claude, a script) gets to test a page with, instead of selectors. As an agent calls it:
// through window.agenticUiTesting, on a desktop and on a phone. A canvas is for a desktop only.
import { expect, test, type Page } from "@playwright/test";
import { COMPONENTS } from "./components.ts";

type Any = any;
const ALL = COMPONENTS.filter((c) => !c.endsWith(".Card"));
const CANVAS = ALL.filter((c) => c.endsWith("Canvas"));

/** Opens a page with the library on it. start: the options of startTesting(), or null for a page that never calls it. */
async function open(page: Page, start: object | null = {}) {
  await page.goto("/tests/fixtures/agent/");
  await page.evaluate(async (options) => {
    const [js, testing] = await Promise.all([import("/dist/index.js" as string), import("/dist/testing.js" as string)]);
    const w = window as Any;
    w.js = js;
    w.fixtures = testing.fixtures;
    w.sent = [];
    w.add = (name: string, props: object, into = document.getElementById("app")!) => {
      const el = into.appendChild(document.createElement("div"));
      return js[name].mount(el, { onSubmit: (x: unknown) => { w.sent.push(x); }, theme: { motion: "none" }, locale: "en-US", ...props });
    };
    if (options) testing.startTesting(options);
  }, start);
}
const act = (page: Page, ...args: unknown[]): Promise<Any> => page.evaluate((a) => (window as Any).agenticUiTesting.act(...a), args);
const snapshot = (page: Page): Promise<Any> => page.evaluate(() => (window as Any).agenticUiTesting.snapshot());
const add = (page: Page, name: string, props: object) => page.evaluate(([n, p]) => { (window as Any).add(n, p); }, [name, props] as const);
const sent = (page: Page) => page.evaluate(() => (window as Any).sent);

const DEAL = {
  data: {
    title: "New deal",
    fields: [
      { id: "amount", label: "Amount", type: "number", required: true },
      { id: "stage", label: "Stage", type: "select", required: true, options: [{ value: "won", label: "Won" }, { value: "open", label: "Open" }] },
      { id: "note", label: "Note", type: "textarea" },
    ],
  },
};

for (const device of ["desktop", "phone"] as const) {
  test.describe(device, () => {
    test.use(device === "phone" ? { viewport: { width: 390, height: 844 }, hasTouch: true } : { viewport: { width: 1280, height: 900 } });

    test("lists a page with every component: its state and its named controls", async ({ page }) => {
      await open(page);
      await page.evaluate((names) => { const w = window as Any; for (const n of names) w.add(n, w.fixtures[n].default); }, ALL);
      const { cards, text } = await snapshot(page);
      expect(cards.map((c: Any) => c.component)).toEqual(ALL);
      expect(new Set(cards.map((c: Any) => c.ref)).size).toBe(ALL.length);
      const quiet = new Set(["KpiTiles", "Timeline", "Chart", "JobProgress", ...(device === "phone" ? CANVAS : [])]); // may have nothing to press
      for (const c of cards) {
        expect(c.phase, c.component).toBeTruthy();
        expect(c.text, c.component).toBeTruthy();
        if (!quiet.has(c.component)) expect(c.controls.length, c.component).toBeGreaterThan(0);
        for (const x of c.controls) expect(x.kind, `${c.component} ${x.name}`).toMatch(/^(input|commit|leave)$/);
        expect(text).toContain(c.ref);
      }
      expect(JSON.parse(JSON.stringify(cards))).toEqual(cards);
    });

    test("fills and submits a form: the same result as a person who clicks", async ({ page }) => {
      await open(page, { allowSubmit: "always" });
      await add(page, "FormApproval", DEAL);
      expect((await act(page, "new-deal", "field:amount", 5000)).ok).toBe(true);
      const missing = await act(page, "new-deal", "submit");
      expect(missing.ok).toBe(false);
      expect(missing.text).toMatch(/Failed: Stage/);
      expect(await sent(page)).toEqual([]);
      expect(await act(page, "new-deal", "field:stage", "nope")).toMatchObject({ ok: false, text: expect.stringContaining("won, open") });
      expect((await act(page, "new-deal", "field:stage", "won")).ok).toBe(true);
      expect((await act(page, "new-deal", "field:note", "Signed\ntoday")).ok).toBe(true);
      const done = await act(page, "new-deal", "submit");
      expect(done).toMatchObject({ ok: true, card: { phase: "done" } });

      await page.evaluate((deal) => { const w = window as Any; document.getElementById("app")!.replaceChildren(); w.add("FormApproval", { ...deal, size: "full" }); }, DEAL);
      await page.getByLabel("Amount").fill("5000");
      await page.getByLabel("Stage").selectOption("won");
      await page.getByLabel("Note").fill("Signed\ntoday");
      await page.getByRole("button", { name: "Save" }).click();
      const [byAgent, byPerson] = await sent(page);
      expect(byAgent).toEqual(byPerson);
      expect(byAgent.values).toEqual({ amount: 5000, stage: "won", note: "Signed\ntoday" });
    });

    test("waits for an answer that takes a while, and says when it failed", async ({ page }) => {
      await open(page, { allowSubmit: "always" });
      await page.evaluate(() => { (window as Any).add("Confirm", { data: { title: "Add 5 seats", changes: [] }, onSubmit: () => new Promise((_, no) => setTimeout(() => no(new Error("The card was declined")), 400)) }); });
      expect(await act(page, "add-5-seats", "confirm")).toMatchObject({ ok: false, text: expect.stringContaining("The card was declined"), card: { phase: "failed" } });
    });

    test("refuses a disabled, a hidden and a covered button, and says why", async ({ page }) => {
      await open(page, { allowSubmit: "always" });
      await add(page, "Confirm", { data: { title: "Delete it", changes: [], confirmWord: "DELETE", tone: "destructive" } });
      await page.evaluate(() => {
        const w = window as Any;
        w.add("Confirm", { data: { title: "Hidden one", changes: [] } });
        w.add("Confirm", { data: { title: "Covered one", changes: [] } });
        const [, hidden, covered] = document.querySelectorAll<HTMLElement>("#app > div");
        hidden!.style.visibility = "hidden";
        covered!.style.position = "relative";
        const over = covered!.appendChild(document.createElement("div"));
        over.id = "cookie-banner";
        over.style.cssText = "position: absolute; inset: 0; background: white; z-index: 9";
      });
      const first = (await snapshot(page)).cards[0];
      const word = first.controls.find((c: Any) => c.name === "confirm-word");
      expect(word, "the card asks for a word").toBeTruthy();
      expect(await act(page, "delete-it", "confirm")).toMatchObject({ ok: false, text: expect.stringContaining("is disabled") });
      expect(await act(page, "hidden-one", "confirm")).toMatchObject({ ok: false, text: expect.stringContaining("is hidden") });
      expect(await act(page, "covered-one", "confirm")).toMatchObject({ ok: false, text: expect.stringContaining('is covered by <div id="cookie-banner">') });
      expect(await sent(page)).toEqual([]);
      expect((await act(page, "delete-it", "confirm-word", "DELETE")).ok).toBe(true);
      expect((await act(page, "delete-it", "confirm")).ok).toBe(true);
      expect(await sent(page)).toHaveLength(1);
    });

    test("refuses a submit that wasn't allowed: nothing is sent", async ({ page }) => {
      await open(page);
      await add(page, "Confirm", { data: { title: "Add 5 seats", changes: [] } });
      const no = await act(page, "add-5-seats", "confirm");
      expect(no).toMatchObject({ ok: false, text: expect.stringContaining('allowSubmit: "always"'), card: { phase: "ready" } });
      expect(await sent(page)).toEqual([]);
      expect((await act(page, "add-5-seats", "cancel")).card.phase).toBe("cancelled");
    });

    test("never shows a password or a sensitive field", async ({ page }) => {
      await open(page, { allowSubmit: "always" });
      const fields = [{ id: "key", label: "API key", sensitive: true, value: "sk-given-1" }, { id: "name", label: "Name", value: "Acme" }];
      for (const [name, data] of [["FormApproval", { title: "Connect", fields }], ["Wizard", { title: "Set up", steps: [{ id: "a", title: "Keys", fields }] }]] as const) {
        await add(page, name, { data });
        const ref = name === "Wizard" ? "set-up" : "connect";
        const before = await snapshot(page);
        expect(JSON.stringify(before)).toContain("Acme");
        expect(JSON.stringify(before)).not.toContain("sk-given-1");
        const set = await act(page, ref, "field:key", "sk-typed-2");
        expect(set.ok).toBe(true);
        expect(JSON.stringify([set, await snapshot(page)])).not.toMatch(/sk-(given-1|typed-2)/);
        expect(set.card.controls.find((c: Any) => c.name === "field:key").value).toBe("(hidden)");
      }
      if (device === "phone") return;
      await add(page, "TableCanvas", { data: { title: "Keys", columns: [{ id: "k", label: "Key", sensitive: true }], rows: [{ id: "1", cells: { k: "sk-given-3" } }] } });
      expect((await snapshot(page)).cards.at(-1).component).toBe("TableCanvas");
      expect(JSON.stringify(await snapshot(page))).not.toContain("sk-given-3");
    });

    test("two identical cards, and a page in Hebrew: the right card and button", async ({ page }) => {
      await open(page, { allowSubmit: "always" });
      await page.evaluate(() => {
        const w = window as Any;
        for (const n of [1, 2]) w.add("Confirm", { data: { title: "Add a seat", changes: [] }, onSubmit: () => { w.sent.push(n); } });
        for (const n of [3, 4]) w.add("Confirm", { data: { title: "Add a seat", changes: [] }, testId: `seat-${n}`, onSubmit: () => { w.sent.push(n); } });
        document.documentElement.lang = "he";
        document.documentElement.dir = "rtl";
        w.add("Confirm", { locale: "he", labels: { confirm: "אישור", cancel: "ביטול" }, data: { title: "עסקה חדשה", changes: [] }, onSubmit: () => { w.sent.push(5); } });
      });
      expect((await snapshot(page)).cards.map((c: Any) => c.ref)).toEqual(["add-a-seat", "add-a-seat-2", "seat-3", "seat-4", "עסקה-חדשה"]);
      for (const ref of ["add-a-seat-2", "seat-4", "עסקה-חדשה"]) expect((await act(page, ref, "confirm")).ok, ref).toBe(true);
      expect(await sent(page)).toEqual([2, 4, 5]);
      expect((await snapshot(page)).cards.map((c: Any) => c.phase)).toEqual(["ready", "done", "ready", "done", "done"]);
    });

    test("a page that never calls startTesting() has no API", async ({ page }) => {
      await open(page, null);
      await add(page, "Confirm", { data: { title: "Add a seat", changes: [] } });
      expect(await page.evaluate(() => Object.getOwnPropertyNames(window).filter((k) => /agentic/i.test(k)))).toEqual([]);
    });

    test("a list's row, a picker's option, a checkbox, a wizard's steps", async ({ page }) => {
      await open(page, { allowSubmit: "always" });
      await page.evaluate(() => {
        const w = window as Any;
        w.add("RecordsList", { data: { title: "Accounts", records: [{ id: "41", title: "Acme" }, { id: "42", title: "Globex" }] }, onRecordClick: (x: Any) => { w.sent.push(x.record.id); } });
        w.add("Picker", { data: { title: "Pick a plan", options: [{ id: "a", label: "Basic" }, { id: "b", label: "Pro" }] } });
        w.add("Checklist", { data: { title: "Pick rows", items: [{ id: "x", label: "One" }, { id: "y", label: "Two" }] } });
        w.add("Wizard", { data: { title: "Set up", steps: [
          { id: "one", title: "One", fields: [{ id: "how", label: "How", type: "choice", options: [{ value: "fast", label: "Fast" }, { value: "slow", label: "Slow" }] }] },
          { id: "two", title: "Two", fields: [{ id: "on", label: "On", type: "toggle" }] },
        ] } });
      });
      expect((await act(page, "accounts", "row:42:open")).ok).toBe(true);
      expect((await act(page, "pick-a-plan", "option:b")).card.selected).toEqual(["b"]);
      expect((await act(page, "pick-a-plan", "submit")).ok).toBe(true);
      expect((await act(page, "pick-rows", "option:y", true)).ok).toBe(true);
      expect((await act(page, "pick-rows", "option:y", true)).card.controls.find((c: Any) => c.name === "option:y").value).toBe(true);
      expect(await act(page, "set-up", "field:on", true), "a step that isn't open yet").toMatchObject({ ok: false, text: expect.stringContaining("is hidden") });
      for (const step of [["field:how:slow"], ["next"], ["field:on", true], ["next"], ["submit"]]) expect(await act(page, "set-up", ...step), String(step)).toMatchObject({ ok: true });
      const out = await sent(page);
      expect(out[0]).toBe("42");
      expect(out[1].selected).toEqual(["b"]);
      expect(out[2].values).toEqual({ how: "slow", on: true });
    });

    test("names that look alike: a testId wins over a title, and ids in Hebrew stay apart", async ({ page }) => {
      await open(page);
      await add(page, "Confirm", { data: { title: "Seat 3", changes: [] } });
      expect((await snapshot(page)).cards[0].ref).toBe("seat-3");
      await add(page, "Confirm", { data: { title: "Other", changes: [] }, testId: "seat-3" });
      expect((await snapshot(page)).cards.map((c: Any) => [c.ref, c.text.includes("Other")])).toEqual([["seat-3-2", false], ["seat-3", true]]);
      await add(page, "Checklist", { data: { title: "Pick", items: [{ id: "כן", label: "כן" }, { id: "לא", label: "לא" }] } });
      const names = (await snapshot(page)).cards[2].controls.filter((c: Any) => c.name.startsWith("option:")).map((c: Any) => c.name);
      expect(new Set(names).size).toBe(2);
      expect((await act(page, "pick", names[1], true)).card.selected.ids).toEqual(["לא"]);
    });

    test("a card nobody can see is hidden, also with opacity 0", async ({ page }) => {
      await open(page);
      await add(page, "Confirm", { data: { title: "Faded", changes: [] } });
      await page.evaluate(() => { document.querySelector<HTMLElement>("#app > div")!.style.opacity = "0"; });
      expect(await act(page, "faded", "cancel")).toMatchObject({ ok: false, text: expect.stringContaining("is hidden"), card: { phase: "ready" } });
    });

    test("the name of a sensitive file isn't shown, and an upload isn't tried again without permission", async ({ page }) => {
      await open(page);
      await add(page, "FormApproval", { size: "full", data: { title: "Papers", fields: [{ id: "id", label: "ID card", type: "file", sensitive: true }] } });
      await page.locator('[data-fs-control="field:id"]').setInputFiles({ name: "SECRET-name.pdf", mimeType: "application/pdf", buffer: Buffer.from("x") });
      await expect(page.getByText("SECRET-name.pdf").first()).toBeVisible();
      expect(JSON.stringify(await snapshot(page))).not.toContain("SECRET-name");

      await page.evaluate(() => { const w = window as Any; w.add("FileUpload", { data: { title: "Send files" }, onUpload: () => { w.sent.push("upload"); throw new Error("No connection"); } }); });
      await page.locator('[data-fs-control="files"]').setInputFiles({ name: "a.txt", mimeType: "text/plain", buffer: Buffer.from("x") });
      await expect(page.locator('[data-fs-control^="files:"][data-fs-control$=":retry"]')).toBeVisible();
      const retry = (await snapshot(page)).cards[1].controls.find((c: Any) => c.name.endsWith(":retry"));
      expect(retry.kind).toBe("commit");
      expect(await act(page, "send-files", retry.name)).toMatchObject({ ok: false, text: expect.stringContaining('allowSubmit: "always"') });
      expect(await sent(page)).toEqual(["upload"]);
    });

    test("in an open shadow root, and what isn't there is refused with what is", async ({ page }) => {
      await open(page);
      await page.evaluate(async () => {
        const w = window as Any, host = document.getElementById("app")!.appendChild(document.createElement("div"));
        const shadow = host.attachShadow({ mode: "open" });
        shadow.append(document.querySelector("link")!.cloneNode());
        w.add("Confirm", { data: { title: "Inside", changes: [] } }, shadow);
      });
      expect(await act(page, "nope", "confirm")).toMatchObject({ ok: false, text: expect.stringContaining("inside") });
      expect(await act(page, "inside", "nope")).toMatchObject({ ok: false, text: expect.stringContaining("cancel, confirm") });
      expect((await act(page, "inside", "cancel")).card.phase).toBe("cancelled");
    });
  });
}

const FAIL = "No permission";

test("says so when the app or the card refused, whatever was pressed", async ({ page }) => {
  await open(page, { allowSubmit: "always" });
  await page.evaluate((why) => {
    const w = window as Any, no = () => { throw new Error(why); };
    w.add("Wizard", { data: { title: "Set up", steps: [{ id: "a", title: "A", fields: [{ id: "name", label: "Name", required: true }] }, { id: "b", title: "B", fields: [{ id: "x", label: "X" }] }] } });
    w.add("FormApproval", { data: { title: "Deal", fields: [{ id: "n", label: "N", value: "1" }] }, onCancel: no });
    w.add("ArticleCanvas", { data: { title: "Guide", blocks: [{ id: "p1", type: "p", text: "Words" }] }, onPublish: no });
    w.add("Confirm", { data: { title: "Half", changes: [] }, onSubmit: () => ({ status: "partial", done: 1, total: 2, failed: [{ id: "b" }] }) });
    w.add("Confirm", { data: { title: "Late", changes: [] }, onSubmit: () => { throw new DOMException("Too late", "TimeoutError"); } });
    w.add("CodeCanvas", { data: { title: "Query", language: "sql", code: "select 1" }, onSave: no });
    w.add("CustomCanvas", { data: { title: "Plan", blocks: [{ id: "t", type: "text", text: "Words" }], buttons: [{ id: "go", label: "Go" }] }, onAction: no });
    w.add("JobProgress", { data: { title: "Import", status: "running", steps: [{ id: "s", label: "Read", status: "running" }] }, onCancel: no });
    w.add("Confirm", { data: { title: "Broken", changes: [] }, state: { kind: "error", retry: no } });
  }, FAIL);
  for (const time of [1, 2]) expect(await act(page, "set-up", "next"), `next, time ${time}`).toMatchObject({ ok: false, text: expect.stringContaining("Name") });
  expect((await act(page, "set-up", "field:name", "Ann")).ok).toBe(true);
  expect((await act(page, "set-up", "next")).ok).toBe(true);
  expect((await act(page, "set-up", "back")).ok).toBe(true);
  for (const time of [1, 2]) expect(await act(page, "deal", "cancel"), `cancel, time ${time}`).toMatchObject({ ok: false, text: expect.stringContaining(FAIL) });
  expect((await act(page, "deal", "field:n", "2")).ok, "an old failure isn't this press's").toBe(true);
  expect(await act(page, "guide", "publish")).toMatchObject({ ok: false, text: expect.stringContaining(FAIL) });
  expect(await act(page, "query", "save")).toMatchObject({ ok: false, text: expect.stringContaining(FAIL) });
  expect(await act(page, "plan", "button:go")).toMatchObject({ ok: false, text: expect.stringContaining(FAIL) });
  expect(await act(page, "half", "confirm")).toMatchObject({ ok: false, card: { phase: "partial" } });
  expect(await act(page, "late", "confirm")).toMatchObject({ ok: false, card: { phase: "unknown" } });
  expect(await act(page, "broken", "retry")).toMatchObject({ ok: false, text: expect.stringContaining(FAIL) });
  await act(page, "import", "cancel");
  expect(await act(page, "import", "stop")).toMatchObject({ ok: false, text: expect.stringContaining(FAIL) });
});

test("files: says how to set them, never throws, and waits for an upload that is tried again", async ({ page }) => {
  await open(page, { allowSubmit: "always" });
  await page.evaluate(() => {
    const w = window as Any;
    w.add("FileUpload", { data: { title: "Send files" }, onUpload: () => new Promise((_, no) => setTimeout(() => no(new Error("No connection")), 900)) });
    w.add("FormApproval", { size: "compact", data: { title: "Papers", fields: [{ id: "doc", label: "Doc", type: "file", value: [{ id: "f1", name: "a.pdf" }] }, { id: "n", label: "N", value: "1" }] } });
  });
  expect(await act(page, "send-files", "files", "a.txt")).toMatchObject({ ok: false, text: expect.stringContaining("browser driver") });
  expect(await act(page, "papers", "field:doc", "x.pdf")).toMatchObject({ ok: false, text: expect.stringContaining("browser driver") });
  await page.locator('[data-fs-control="files"]').setInputFiles({ name: "a.txt", mimeType: "text/plain", buffer: Buffer.from("x") });
  const retry = page.locator('[data-fs-control^="files:"][data-fs-control$=":retry"]');
  await expect(retry).toBeVisible();
  expect(await act(page, "send-files", (await retry.getAttribute("data-fs-control"))!)).toMatchObject({ ok: false, text: expect.stringContaining("No connection") });
});

test("a receipt's link works right after Check settled the card", async ({ page }) => {
  await open(page, { allowSubmit: "always" });
  await page.evaluate(() => { (window as Any).add("Confirm", { data: { title: "Pay", changes: [] }, onSubmit: () => { throw new DOMException("Too late", "TimeoutError"); }, onCheck: () => ({ url: "#paid" }) }); });
  await act(page, "pay", "confirm");
  expect(await act(page, "pay", "check")).toMatchObject({ ok: true, card: { phase: "done" } });
  const pressed = await page.evaluate(async () => {
    let stopped: boolean | undefined;
    document.addEventListener("click", (e) => { stopped = e.defaultPrevented; e.preventDefault(); }, { once: true });
    await (window as Any).agenticUiTesting.act("pay", "done-link");
    return stopped;
  });
  expect(pressed).toBe(false);
});

test("wide and long tables: a header beside the column that stays, and a cell after the first 200", async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const w = window as Any, cols = Array.from({ length: 6 }, (_, i) => ({ id: `c${i}`, label: `Column number ${i}` }));
    document.getElementById("app")!.style.width = "340px";
    w.add("DataTable", { data: { title: "Wide", columns: cols, rows: [1, 2, 3].map((n) => Object.fromEntries(cols.map((c) => [c.id, `Some words ${n}`]))) } });
    const box = document.body.appendChild(document.createElement("div"));
    w.add("TableCanvas", { data: { title: "Long", columns: Array.from({ length: 7 }, (_, i) => ({ id: `k${i}`, label: `K${i}`, ...(i === 6 && { type: "email" }) })), rows: Array.from({ length: 40 }, (_, r) => ({ id: `r${r}`, cells: { k0: "a" } })) } }, box);
  });
  for (const c of ["c5", "c2", "c1", "c4"]) expect((await act(page, "wide", `sort:${c}`)).text, c).toMatch(/^Pressed/);
  const bad = await act(page, "long", "cell:r35:k6", "nope");
  expect(bad.ok).toBe(false);
  expect(bad.card.controls.find((c: Any) => c.name === "cell:r35:k6")).toMatchObject({ value: "nope" });
});

test("a link or a row without an id never takes the name of one that has it", async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const w = window as Any;
    w.add("EntityCard", { data: { name: "Acme", links: [{ label: "A", href: "/a" }, { label: "B", id: "0", href: "/b" }] } });
    w.add("RecordsList", { data: { title: "Rows", records: [{ title: "A", href: "/a" }, { id: "0", title: "B", href: "/b" }] } });
  });
  for (const c of (await snapshot(page)).cards) {
    const names = c.controls.map((x: Any) => x.name);
    expect(names.length).toBeGreaterThan(1);
    expect(new Set(names).size, names.join()).toBe(names.length);
  }
});

test("canvases: a table's cell, an article's paragraph, a code editor", async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const w = window as Any;
    w.add("TableCanvas", { data: { title: "Contacts", columns: [{ id: "name", label: "Name" }], rows: [{ id: "1", cells: { name: "Ann" } }] } });
    w.add("ArticleCanvas", { data: { title: "Guide", blocks: [{ id: "p1", type: "p", text: "Old words" }] } });
    w.add("CodeCanvas", { data: { title: "Query", language: "sql", code: "select 1" } });
  });
  const value = (r: Any, name: string) => r.card.controls.find((c: Any) => c.name === name)?.value;
  expect(value(await act(page, "contacts", "cell:1:name", "Dana"), "cell:1:name")).toBe("Dana");
  expect(value(await act(page, "guide", "block:p1", "New words"), "block:p1")).toBe("New words");
  expect(value(await act(page, "query", "code", "select 2"), "code")).toBe("select 2");
});

test("the CDN's module has it too: an agent can start it on a page that didn't", async ({ page }) => {
  await open(page, null);
  await add(page, "Confirm", { data: { title: "Add a seat", changes: [] } }); // from the page's own copy of the library
  await page.evaluate(async () => { (await import("/dist/cdn/agentic-ui.mjs" as string)).startTesting(); });
  expect((await act(page, "add-a-seat", "cancel")).card.phase).toBe("cancelled");
});
