// JobProgress in a chat (compact), the items that failed, and what the agent is told. The rest: job-progress.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JobProgress, type JobProgressData } from "../../src/index.ts";
import { fixtures } from "../../src/components/job-progress/fixtures.ts";
import { click } from "./helpers.ts";

const NOW = Date.parse("2026-12-17T10:00:00Z");
const still = { theme: { motion: "none" as const }, locale: "en-US" };
const mount = (data: JobProgressData, more: object = {}) => {
  const el = document.body.appendChild(document.createElement("div"));
  return { el, handle: JobProgress.mount(el, { data, ...still, ...more }) };
};
const data = (name: keyof typeof fixtures = "default", more: Partial<JobProgressData> = {}): JobProgressData => ({ ...structuredClone(fixtures[name]), ...more });
const all = (el: Element, sel: string) => [...el.querySelectorAll<HTMLElement>(sel)];
const text = (el: Element, sel: string) => el.querySelector(sel)?.textContent ?? null;
const $ = (el: Element, part: string) => el.querySelector<HTMLElement>(`.aui-job__${part}`);
const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => { vi.useFakeTimers({ now: NOW }); });
afterEach(() => {
  document.body.innerHTML = "";
  vi.useRealTimers();
});

describe("JobProgress: what failed", () => {
  const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `r${i}`, label: `Row ${i + 1}`, reason: "No email address" }));

  it("each failed item with its reason; in a chat five on a page with arrows, and the page stays through an update", () => {
    const { el, handle } = mount(data("partial", { failures: rows(12) }), { size: "compact" });
    const shown = () => all(el, ".aui-job__failure").map((r) => r.textContent);
    expect(shown()).toEqual([1, 2, 3, 4, 5].map((i) => `Row ${i}No email address`));
    expect([text(el, ".aui-job__failures .aui-pager [role=status]"), el.querySelector(".aui-more__btn"), el.querySelector(".aui-job__failures ul")!.getAttribute("aria-label")]).toEqual(["1–5 of 12", null, "What failed"]);
    click(all(el, ".aui-job__failures .aui-pager__turn")[1]!);
    expect(shown()[0]).toBe("Row 6No email address");
    handle.update({ data: data("partial", { failures: rows(11), summary: "One was fixed." }) });
    expect([shown()[0], text(el, ".aui-job__failures .aui-pager [role=status]")]).toEqual(["Row 6No email address", "6–10 of 11"]);
  });

  it("with room they all show; past 200 it says how many more", () => {
    const { el } = mount(data("partial", { failures: rows(260) }));
    expect([all(el, ".aui-job__failure").length, text(el, ".aui-pages__rest"), el.querySelector(".aui-pager")]).toEqual([200, "and 60 more", null]);
  });

  it("a failed job has them too; a job that runs or went well has none; wrong ones are skipped", () => {
    const n = (d: JobProgressData) => all(mount(d).el, ".aui-job__failure").length;
    expect([n(data("failed", { failures: rows(2) })), n(data("default", { failures: rows(2) })), n(data("done", { failures: rows(2) }))]).toEqual([2, 0, 0]);
    const odd = mount(data("partial", { failures: [null, { id: "a" }, { id: "a", label: "again" }, { label: "no id" }, 5] as never })).el;
    expect(all(odd, ".aui-job__failure").map((r) => r.textContent)).toEqual(["a"]);
    expect(n(data("partial", { failures: "x" as never }))).toBe(0);
  });
});

describe("JobProgress in a chat", () => {
  const chat = (d: JobProgressData, more: object = {}) => mount(d, { size: "compact", ...more });

  it("running: the count, what is left, the bar and the step it is at; the rest opens under it", () => {
    const { el, handle } = chat(data("default", { startedAt: NOW - 70_000 }), { onCancel() {} });
    expect([text(el, ".aui-job__title"), text(el, ".aui-job__count"), text(el, ".aui-job__time")]).toEqual(["Importing contacts", "1,240 of 3,000 rows", "About 2 min left"]);
    expect(el.querySelector(".aui-job__percent, .aui-job__badge, .aui-card__chip")).toBeNull();
    const fold = el.querySelector("details")!;
    expect([fold.open, text(el, ".aui-job__now"), text(el, ".aui-job__show")]).toEqual([false, "Step 4 of 6: Import contacts", "Show steps"]);
    fold.open = true;
    fold.dispatchEvent(new Event("toggle"));
    expect(text(el, ".aui-job__show")).toBe("Hide steps");
    handle.update({ data: data("default", { done: 1300 }) });
    expect([el.querySelector("details")!.open, all(el, ".aui-job__step").length]).toEqual([true, 6]);
    handle.update({ size: "full" });
    expect(all(el, ".aui-job__step")).toHaveLength(6);
    handle.update({ size: "compact" });
    expect(el.querySelector("details")!.open).toBe(true);
  });

  it("before the time left is known it says the time so far", () => {
    const { el } = chat(data());
    expect(text(el, ".aui-job__time")).toBe("0 s elapsed");
    vi.advanceTimersByTime(5000);
    expect(text(el, ".aui-job__time")).toBe("Under a minute left");
  });

  it("each way to end is one result under the title, with what it took", () => {
    const at = (d: JobProgressData) => {
      const { el } = chat({ ...d, startedAt: NOW - 108_000, finishedAt: NOW });
      return ["title", "resultTitle", "time", "resultText"].map((p) => text(el, `.aui-job__${p}`));
    };
    expect(at(data("done"))).toEqual(["Contacts imported", "3,000 rows done", "Took 1 min 48 s", fixtures.done.summary]);
    expect(at(data("partial"))).toEqual(["Contacts imported", "2,988 of 3,000 rows done, 12 failed", "Took 1 min 48 s", fixtures.partial.summary]);
    expect(at(data("failed"))).toEqual(["Import stopped", "The import failed", "Took 1 min 48 s", fixtures.failed.error]);
    expect(at(data("default", { status: "cancelled" }))[1]).toBe("Stopped at 1,240 of 3,000 rows");
  });

  it("done is a receipt with the link; a failed one still says how far it got, and at which step", () => {
    const { el } = chat(data("done"));
    expect([text(el, ".aui-job__link"), el.querySelector(".aui-job__actions, [role=progressbar]")]).toEqual(["Open contacts", null]);
    // A job that finished shows what came of it. Its steps were for the wait: in a chat they are gone.
    expect([el.querySelector(".aui-job__toggle"), chat(data("partial")).el.querySelector(".aui-job__toggle")]).toEqual([null, null]);
    const failed = chat(data("failed")).el;
    expect([text(failed, ".aui-job__count"), text(failed, ".aui-job__now")]).toEqual(["1,240 of 3,000 rows", "Step 4 of 6: Import contacts"]);
  });

  it("a job that ended went past the step with failures: its line names that step, not a step it is at", () => {
    const line = (d: JobProgressData) => [...chat(d).el.querySelector(".aui-job__toggle")!.children].filter((c) => !c.hasAttribute("aria-hidden")).map((c) => c.textContent);
    expect(line(data("partial", { status: "cancelled" }))).toEqual(["Import contacts", "12 failed", "Show steps"]);
    expect(chat(data("default", { status: "cancelled" })).el.querySelector(".aui-job__toggle")!.textContent).toBe("Show the 6 steps");
  });

  it("stopping it, retrying it and their errors work the same", async () => {
    const { el } = chat(data(), { onCancel: () => Promise.reject(new Error("The last batch is being written")) });
    click($(el, "cancel"));
    expect(text(el, ".aui-job__question")).toContain("Stop the import?");
    click($(el, "stop"));
    await settle();
    expect(text(el, ".aui-job__error")).toBe("The last batch is being written");
    const again = chat(data("partial"), { onRetryJob: () => Promise.reject("No connection.") }).el;
    click($(again, "retry"));
    await settle();
    expect(text(again, ".aui-job__result .aui-job__error")).toBe("No connection.");
  });
});

describe("JobProgress: what the agent is told", () => {
  const say = (d: JobProgressData, more: object = {}) => mount(d, more).handle.screen();

  it("running: how far and at which step; not the clock", () => {
    const one = mount(data("default", { startedAt: NOW - 70_000, notice: "Retrying…" }), { onCancel() {} });
    const s = one.handle.screen();
    expect(s).toEqual({
      component: "JobProgress", phase: "ready", text: "\"Importing contacts\" is running: 1,240 of 3,000 rows, at step 4 of 6 (Import contacts). It says: Retrying…",
      shown: { status: "running", done: 1240, total: 3000, step: "import" },
    });
    vi.advanceTimersByTime(2000);
    expect(one.handle.screen()).toEqual(s);
    click($(one.el, "cancel"));
    expect(one.handle.screen().text).toMatch(/The user is asked whether to stop it\.$/);
  });

  it("each way to end, with what failed", () => {
    const failures = [{ id: "r118", label: "Row 118", reason: "No email address" }];
    expect(say(data("partial", { failures }))).toEqual({
      component: "JobProgress", phase: "partial", text: "\"Contacts imported\" ended partly: 2,988 of 3,000 rows done, 12 failed.",
      shown: { status: "partial", done: 2988, total: 3000, failed: 12, failures },
    });
    const at = (d: JobProgressData) => { const s = say(d); return [s.phase, s.text]; };
    expect(at(data("done"))).toEqual(["done", "\"Contacts imported\" is done: 3,000 of 3,000 rows."]);
    expect(at(data("failed"))).toEqual(["failed", `"Import stopped" failed at 1,240 of 3,000 rows: ${fixtures.failed.error}`]);
    expect(at(data("default", { status: "cancelled" }))).toEqual(["cancelled", "\"Importing contacts\" was stopped at 1,240 of 3,000 rows."]);
    expect(say(data(), { state: "loading" }).phase).toBe("loading");
  });
});

describe("JobProgress in a chat: many steps", () => {
  const steps = (at: number) => Array.from({ length: 40 }, (_, i) => ({ id: `s${i}`, label: `Step number ${i + 1}`, status: (i < at ? "done" : i === at ? "running" : "pending") as "done" | "running" | "pending" }));
  const names = (el: Element) => all(el, ".aui-job__stepLabel").map((s) => s.lastChild!.textContent);

  it("open on the page of the step the job is at, five on a page with arrows; it follows the job until the user turns a page", () => {
    const { el, handle } = mount(data("default", { steps: steps(29) }), { size: "compact" });
    expect(names(el)).toEqual([26, 27, 28, 29, 30].map((n) => `Step number ${n}`));
    expect([text(el, ".aui-job__fold .aui-pager [role=status]"), el.querySelector(".aui-job__steps")!.hasAttribute("tabindex")]).toEqual(["26–30 of 40", false]);
    handle.update({ data: data("default", { steps: steps(30) }) });
    expect(names(el)[0]).toBe("Step number 31");
    click(all(el, ".aui-job__fold .aui-pager__turn")[0]!);
    expect(names(el)[0]).toBe("Step number 26");
    handle.update({ data: data("default", { steps: steps(36) }) });
    expect(names(el)[0], "the user's page stays").toBe("Step number 26");
  });
});
