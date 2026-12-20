// JobProgress, a read-only card that follows a job through update(): the meter, the steps, stopping and retrying, the
// outcome, what is announced, the clock and bad data. (Layout, real focus and the pointer: tests/e2e/job-progress.spec.ts.)
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JobProgress, type JobProgressData, type TrackDetail } from "../../src/index.ts";
import { fixtures } from "../../src/components/job-progress/fixtures.ts";
import { captureWarnings, click } from "./helpers.ts";

const NOW = Date.parse("2026-12-17T10:00:00Z");
const still = { theme: { motion: "none" as const }, locale: "en-US" };
const mount = (data: unknown, more: object = {}) => {
  const el = document.body.appendChild(document.createElement("div"));
  return { el, handle: JobProgress.mount(el, { data: data as JobProgressData, ...still, ...more }) };
};
const data = (name: keyof typeof fixtures = "default", more: Partial<JobProgressData> = {}): JobProgressData => ({ ...structuredClone(fixtures[name]), ...more });
const all = (el: Element, sel: string) => [...el.querySelectorAll<HTMLElement>(sel)];
const text = (el: Element, sel: string) => el.querySelector(sel)?.textContent ?? null;
const $ = (el: Element, part: string) => el.querySelector<HTMLElement>(`.aui-job__${part}`);
/** Lets promises settle (the timers are fake). */
const settle = () => vi.advanceTimersByTimeAsync(0);
const said = (el: Element) => text(el, "[aria-live=polite]");
/** A promise and its two ends. */
const later = () => {
  let resolve!: () => void, reject!: (e: unknown) => void;
  const promise = new Promise<void>((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
};

beforeEach(() => { vi.useFakeTimers({ now: NOW }); });
afterEach(() => {
  document.body.innerHTML = "";
  vi.useRealTimers();
});

describe("JobProgress: the meter", () => {
  it("has the title, the badge, the percent, the count and a bar that says where it is", () => {
    const { el } = mount(data());
    expect(text(el, ".aui-job__title")).toBe("Importing contacts");
    expect(text(el, ".aui-job__subtitle")).toBe("contacts-november.csv · to the Q4 webinar list");
    expect(text(el, ".aui-job__badge")).toBe("Running");
    expect(text(el, ".aui-job__percent")).toBe("41%");
    expect(text(el, ".aui-job__count")).toBe("1,240 of 3,000 rows");
    const bar = el.querySelector("[role=progressbar]")!;
    expect(["aria-valuemin", "aria-valuemax", "aria-valuenow", "aria-valuetext"].map((a) => bar.getAttribute(a))).toEqual(["0", "3000", "1240", "1,240 of 3,000 rows"]);
    expect(document.getElementById(bar.getAttribute("aria-labelledby")!)!.textContent).toBe("Importing contacts");
  });

  it("moves with update(), on the same elements", () => {
    const { el, handle } = mount(data());
    const bar = el.querySelector("[role=progressbar]"), steps = all(el, ".aui-job__step");
    handle.update({ data: data("default", { done: 2999 }) });
    expect(text(el, ".aui-job__percent")).toBe("99%"); // never 100 before the end
    expect(el.querySelector("[role=progressbar]")).toBe(bar);
    expect(all(el, ".aui-job__step")).toEqual(steps);
  });

  it("the percent is in the locale", () => {
    expect(text(mount(data(), { locale: "de-DE" }).el, ".aui-job__percent")).toBe("41 %");
    expect(text(mount(data(), { locale: "tr-TR" }).el, ".aui-job__percent")).toBe("%41");
    expect(text(mount(data(), { locale: "de-DE" }).el, ".aui-job__count")).toBe("1.240 of 3.000 rows");
  });

  it("partly done: the bar has a done and a failed part, and a key says which is which", () => {
    const { el } = mount(data("partial"));
    const width = (cls: string) => el.querySelector<HTMLElement>(cls)!.style.getPropertyValue("inline-size");
    expect([width(".aui-job__fill"), width(".aui-job__fail")]).toEqual(["99.6%", "0.4%"]);
    expect(all(el, ".aui-job__key > span").map((s) => s.textContent)).toEqual(["2,988 done", "12 failed"]);
    expect(el.querySelector("[role=progressbar]")!.getAttribute("aria-valuetext")).toBe("3,000 of 3,000 rows, 12 failed");
    expect(mount(data()).el.querySelector(".aui-job__key")).toBeNull();
  });

  it("a notice shows while the job runs, and goes with it", () => {
    const { el, handle } = mount(data("default", { notice: "Can't reach the import service. Retrying…" }));
    expect(text(el, ".aui-job__notice")).toBe("Can't reach the import service. Retrying…");
    handle.update({ data: data("done", { notice: "Can't reach the import service. Retrying…" }) });
    expect($(el, "notice")).toBeNull();
  });
});

describe("JobProgress: the clock", () => {
  it("counts from startedAt, every second, and estimates what is left from the pace", () => {
    const { el } = mount(data("default", { startedAt: NOW - 70_000 }));
    expect(all(el, ".aui-job__time > span").map((s) => s.textContent)).toEqual(["1 min 10 s elapsed", "About 2 min left"]);
    vi.advanceTimersByTime(2000);
    expect(all(el, ".aui-job__time > span")[0]!.textContent).toBe("1 min 12 s elapsed");
  });

  it("without startedAt it counts from when the card showed it; the estimate waits 3 seconds", () => {
    const { el } = mount(data());
    expect(all(el, ".aui-job__time > span").map((s) => s.textContent)).toEqual(["0 s elapsed"]);
    vi.advanceTimersByTime(5000);
    expect(all(el, ".aui-job__time > span").map((s) => s.textContent)).toEqual(["5 s elapsed", "Under a minute left"]);
  });

  it("etaSeconds wins; times read in minutes and hours", () => {
    const left = (etaSeconds: number) => all(mount(data("default", { etaSeconds })).el, ".aui-job__time > span")[1]!.textContent;
    expect([left(30), left(600), left(9000)]).toEqual(["Under a minute left", "About 10 min left", "About 2.5 h left"]);
    const took = (s: number) => text(mount(data("done", { startedAt: NOW - s * 1000, finishedAt: NOW })).el, ".aui-job__time");
    expect([took(42), took(60), took(72), took(3600), took(3840)]).toEqual(["Took 42 s", "Took 1 min", "Took 1 min 12 s", "Took 1 h", "Took 1 h 4 min"]);
  });

  it("stops when the job ends, and the time it took stays", () => {
    const { el, handle } = mount(data("default", { startedAt: "2026-12-17T09:59:00Z" }));
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(3000);
    handle.update({ data: data("done", { startedAt: "2026-12-17T09:59:00Z" }) });
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(9000);
    handle.update({ data: data("done", { startedAt: "2026-12-17T09:59:00Z" }) });
    expect(text(el, ".aui-job__time")).toBe("Took 1 min 3 s");
  });

  it("a tick starts no timer of its own and is no news for the agent; a step that moves is", async () => {
    for (const size of ["compact", "full"] as const) {
      const onScreenChange = vi.fn();
      const { el, handle } = mount(data(), { size, onScreenChange });
      await vi.advanceTimersByTimeAsync(900);
      onScreenChange.mockClear();
      const before = text(el, ".aui-job__time");
      await vi.advanceTimersByTimeAsync(60_100);
      expect(text(el, ".aui-job__time"), size).not.toBe(before);
      expect(vi.getTimerCount(), `${size}: only the clock's`).toBe(1);
      expect(onScreenChange).not.toHaveBeenCalled();
      handle.update({ data: data("default", { done: 70 }) });
      await vi.advanceTimersByTimeAsync(300);
      expect(onScreenChange, size).toHaveBeenCalledTimes(1);
      handle.destroy();
    }
  });

  it("a finished job whose times nobody knows says none", () => {
    expect($(mount(data("done")).el, "time")).toBeNull();
    expect($(mount(data("done", { startedAt: NOW - 5000 })).el, "time")).toBeNull();
  });

  it("no timer is left after destroy(), in a state, or when the card was taken off the page", () => {
    const one = mount(data());
    one.handle.destroy();
    expect(vi.getTimerCount()).toBe(0);
    const two = mount(data());
    two.handle.update({ state: "loading" });
    expect(vi.getTimerCount()).toBe(0);
    const three = mount(data());
    three.el.remove();
    vi.advanceTimersByTime(1000);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("JobProgress: the steps", () => {
  it("each has a mark, a word and its detail; the running one is the current step", () => {
    const { el } = mount(data("partial"));
    expect(all(el, ".aui-job__step").map((s) => s.getAttribute("data-status"))).toEqual(["done", "done", "done", "warn", "done", "skipped"]);
    expect(all(el, ".aui-job__stepTag").map((t) => t.textContent)).toEqual(["12 failed", "Skipped"]);
    expect(all(el, ".aui-job__stepLabel").slice(3).map((l) => l.textContent)).toEqual(["Step 4, Done, 12 failed: Import contacts", "Step 5, Done: Add to the Q4 webinar list", "Step 6, Skipped: Notify contact owners"]);
    expect(all(el, ".aui-job__stepDetail")[3]!.textContent).toBe("2,988 imported");
    expect(all(mount(data()).el, "[aria-current=step]").map((s) => s.querySelector(".aui-job__stepLabel")!.textContent)).toEqual(["Step 4, Running: Import contacts"]);
    expect(all(mount(data("failed")).el, ".aui-job__stepTag").map((t) => t.textContent)).toEqual(["Failed"]);
  });

  it("a clean finish folds them away; what the user opened stays open", () => {
    const { el, handle } = mount(data("done"));
    const fold = el.querySelector("details")!;
    expect(fold.open).toBe(false);
    expect(text(el, "summary")).toBe("Show the 6 steps");
    fold.open = true;
    fold.dispatchEvent(new Event("toggle"));
    handle.update({ data: data("done", { summary: "All in." }) });
    expect(el.querySelector("details")!.open).toBe(true);
    expect(mount(data("partial")).el.querySelector("details")).toBeNull();
  });
});

describe("JobProgress: the outcome", () => {
  it("says what happened, for each way to end", () => {
    const result = (d: JobProgressData) => [text(mount(d).el, ".aui-job__badge"), text(mount(d).el, ".aui-job__resultTitle"), text(mount(d).el, ".aui-job__resultText")];
    expect(result(data("done"))).toEqual(["Done", "3,000 rows done", fixtures.done.summary]);
    expect(result(data("partial"))).toEqual(["Done with errors", "2,988 of 3,000 rows done, 12 failed", fixtures.partial.summary]);
    expect(result(data("failed"))).toEqual(["Failed", "The import failed", fixtures.failed.error]);
    expect(result(data("default", { status: "cancelled" }))).toEqual(["Stopped", "Stopped at 1,240 of 3,000 rows", null]);
    expect($(mount(data()).el, "result")).toBeNull();
  });

  it("done: the link is the main button. Partly done: it is in the result. Failed or stopped: there is none", () => {
    const { el } = mount(data("done"));
    expect(el.querySelector(".aui-job__actions .aui-btn--primary")!.getAttribute("href")).toBe(fixtures.done.link!.href);
    const partial = mount(data("partial")).el;
    expect(partial.querySelector(".aui-job__result a")!.textContent).toBe("Open contacts");
    expect(partial.querySelector(".aui-job__actions .aui-job__link")).toBeNull();
    expect($(mount(data("failed", { link: fixtures.done.link })).el, "link")).toBeNull();
  });

  it("the link and the error report are cancelable, the callback and the event with the same detail", () => {
    const onLinkClick = vi.fn((_: { href: string }) => false as const), onDownload = vi.fn((_: { href: string }) => false as const), heard: unknown[] = [];
    const { el } = mount(data("partial"), { onLinkClick, onDownload });
    for (const type of ["aui-link-click", "aui-download"]) el.addEventListener(type, (e) => heard.push((e as CustomEvent).detail));
    for (const part of ["link", "download"]) {
      const e = new MouseEvent("click", { bubbles: true, cancelable: true });
      $(el, part)!.dispatchEvent(e);
      expect(e.defaultPrevented).toBe(true);
    }
    const details = [{ href: fixtures.partial.link!.href }, { href: fixtures.partial.reportHref }];
    expect([...onLinkClick.mock.calls, ...onDownload.mock.calls].flat()).toEqual(details);
    expect(heard).toEqual(details);
    expect($(el, "download")!.hasAttribute("download")).toBe(true);
    expect($(el, "download")!.getAttribute("href")).toBe(fixtures.partial.reportHref);
  });
});

describe("JobProgress: stopping it", () => {
  it("Cancel is there with onCancel, or when the data says so", () => {
    expect($(mount(data()).el, "cancel")).toBeNull();
    expect(text(mount(data(), { onCancel() {} }).el, ".aui-job__cancel")).toBe("Cancel import");
    expect($(mount(data("default", { cancelable: true })).el, "cancel")).not.toBeNull();
    expect($(mount(data("default", { cancelable: false }), { onCancel() {} }).el, "cancel")).toBeNull();
    expect($(mount(data("done"), { onCancel() {} }).el, "cancel")).toBeNull();
  });

  it("asks in place first; Keep going and Escape go back, with the focus", () => {
    const onCancel = vi.fn();
    const { el } = mount(data(), { onCancel });
    $(el, "cancel")!.focus();
    click($(el, "cancel"));
    expect(text(el, ".aui-job__question")).toBe("Stop the import?Rows already done stay. The rest won't run.");
    expect(document.activeElement).toBe($(el, "keepGoing"));
    click($(el, "keepGoing"));
    expect(document.activeElement).toBe($(el, "cancel"));
    click($(el, "cancel"));
    const escape = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    const outside = vi.fn();
    document.body.addEventListener("keydown", outside, { once: true });
    $(el, "keepGoing")!.dispatchEvent(escape);
    expect($(el, "question")).toBeNull();
    expect(outside).not.toHaveBeenCalled(); // a panel around it stays open
    document.body.dispatchEvent(new KeyboardEvent("keydown")); // spends the listener
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("a Promise keeps it busy; then the job is stopped, until the data says more", async () => {
    const end = later(), onCancel = vi.fn(() => end.promise), heard = vi.fn();
    const { el, handle } = mount(data(), { onCancel });
    el.addEventListener("aui-cancel", heard);
    click($(el, "cancel"));
    click($(el, "stop"));
    click($(el, "stop"));
    expect(onCancel.mock.calls).toEqual([[undefined]]);
    expect(heard).toHaveBeenCalledTimes(1);
    expect(text(el, ".aui-job__stop")).toBe("Stopping…");
    expect([$(el, "stop"), $(el, "keepGoing")].map((b) => (b as HTMLButtonElement).disabled)).toEqual([true, true]);
    handle.update({ data: data("default", { done: 1300 }) }); // still moving meanwhile
    expect(text(el, ".aui-job__stop")).toBe("Stopping…");
    end.resolve();
    await settle();
    expect(text(el, ".aui-job__resultTitle")).toBe("Stopped at 1,300 of 3,000 rows");
    handle.update({ data: data("default", { done: 1310 }) }); // a late update of the stopped job
    expect(text(el, ".aui-job__badge")).toBe("Stopped");
    vi.advanceTimersByTime(250); // onScreenChange has had its turn
    expect(vi.getTimerCount()).toBe(0);
    handle.update({ data: data("done") });
    expect(text(el, ".aui-job__badge")).toBe("Done");
    handle.update({ data: data() });
    expect(text(el, ".aui-job__badge")).toBe("Running");
  });

  it("a rejection, or a throw, keeps it running and says why", async () => {
    for (const [onCancel, message] of [
      [() => Promise.reject(new Error("The import can't stop now.")), "The import can't stop now."],
      [() => { throw new Error(""); }, "The import didn't stop. It's still running."],
    ] as const) {
      const { el } = mount(data(), { onCancel });
      expect($(el, "error")!.hidden).toBe(true);
      click($(el, "cancel"));
      click($(el, "stop"));
      await settle();
      expect(text(el, ".aui-job__error")).toBe(message);
      expect([$(el, "error")!.hidden, $(el, "error")!.getAttribute("role")]).toEqual([false, "alert"]);
      expect(text(el, ".aui-job__badge")).toBe("Running");
      expect($(el, "cancel")).not.toBeNull();
    }
  });

  it("the job ended while it was asked to stop: the end counts, not what the Promise does later", async () => {
    const end = later();
    const { el, handle } = mount(data(), { onCancel: () => end.promise });
    click($(el, "cancel"));
    click($(el, "stop"));
    handle.update({ data: data("done") });
    end.reject(new Error("too late"));
    await settle();
    expect(text(el, ".aui-job__badge")).toBe("Done");
    expect(el.textContent).not.toContain("too late");
  });

  it("removed while it waits: nothing is drawn and no timer starts", async () => {
    const end = later();
    const { el, handle } = mount(data("failed"), { onRetryJob: () => end.promise });
    click($(el, "retry"));
    handle.destroy();
    end.resolve();
    await settle();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("JobProgress: retrying", () => {
  it("the failed items, or the job; only with onRetryJob", () => {
    expect($(mount(data("partial")).el, "retry")).toBeNull();
    const retry = (d: JobProgressData) => text(mount(d, { onRetryJob() {} }).el, ".aui-job__retry");
    expect([retry(data("partial")), retry(data("failed")), retry(data("partial", { failed: 0 })), retry(data("done")), retry(data())]).toEqual(["Retry 12 failed rows", "Try again", null, null, null]);
  });

  it("busy while the Promise runs; then it runs again, until the data says more", async () => {
    const start = later(), onRetryJob = vi.fn(() => start.promise), onRetry = vi.fn();
    const { el, handle } = mount(data("partial"), { onRetryJob, onRetry });
    click($(el, "retry"));
    click($(el, "retry"));
    expect(text(el, ".aui-job__retry")).toBe("Retrying…");
    expect(onRetryJob).toHaveBeenCalledTimes(1);
    start.resolve();
    await settle();
    expect(text(el, ".aui-job__badge")).toBe("Running");
    handle.update({ data: data("done") });
    expect(text(el, ".aui-job__badge")).toBe("Done");
    expect(onRetry).not.toHaveBeenCalled(); // that one is the error state's
  });

  it("a rejection says why, in the result", async () => {
    const { el } = mount(data("failed"), { onRetryJob: () => Promise.reject("No connection.") });
    click($(el, "retry"));
    await settle();
    expect(text(el, ".aui-job__result .aui-job__error")).toBe("No connection.");
    expect(text(el, ".aui-job__retry")).toBe("Try again");
  });
});

describe("JobProgress: what is announced", () => {
  it("step changes and the outcome, once, in one polite region; never the count or the clock", () => {
    const { el, handle } = mount(data("default", { startedAt: NOW - 60_000 }));
    expect(all(el, "[aria-live]")).toHaveLength(1);
    expect(said(el)).toBe("");
    handle.update({ data: data("default", { startedAt: NOW - 60_000, done: 2000 }) });
    vi.advanceTimersByTime(3000);
    expect(said(el)).toBe("");
    const steps = data("partial").steps;
    steps[4]!.status = "running";
    steps[5]!.status = "pending";
    handle.update({ data: data("default", { steps }) });
    expect(said(el)).toBe("Import contacts done, 12 failed. Step 5 of 6: Add to the Q4 webinar list.");
    handle.update({ data: data("partial") });
    expect(said(el)).toBe(`Notify contact owners skipped. Contacts imported. 2,988 of 3,000 rows done, 12 failed. ${fixtures.partial.summary}`);
    expect(all(el, "[role=alert]").every((a) => a.hidden)).toBe(true);
  });

  it("a failed step with its detail, the reason the job failed, and a notice when it is new", () => {
    const { el, handle } = mount(data());
    handle.update({ data: data("default", { notice: "Retrying…" }) });
    expect(said(el)).toBe("Retrying…");
    handle.update({ data: data("failed") });
    expect(said(el)).toBe(`Import contacts failed. CRM timed out at row 1,241. Import stopped. The import failed. ${fixtures.failed.error}`);
  });
});

describe("JobProgress: the contract", () => {
  it("is read-only and its report is displayed: the agent doesn't wait for the job", () => {
    expect(JobProgress.def.kind).toBe("read-only");
    expect(JobProgress.def.reports).toEqual([{ from: "onReady", means: "displayed", result: expect.any(String) }]);
  });

  it("flow events: shown, then what the user did; never why something failed", async () => {
    const log: string[] = [];
    const onTrack = (t: TrackDetail) => { log.push(t.event); };
    const { el, handle } = mount(data(), { onTrack, onCancel: () => Promise.reject(new Error("x")), onRetryJob() {}, onDownload: () => false, onLinkClick: () => false });
    await settle();
    click($(el, "cancel"));
    click($(el, "stop"));
    await settle();
    handle.update({ data: data("partial") });
    click($(el, "link"));
    click($(el, "download"));
    click($(el, "retry"));
    expect(log).toEqual(["shown", "stopped", "link_clicked", "report_downloaded", "retried"]);
  });

  it("every word is a label, and a class lands on its part", () => {
    const { el } = mount(data(), {
      labels: { running: "En curso", count: "{unit}: {done}/{total}", elapsed: (p: { time: string }) => `desde hace ${p.time}`, seconds: "{s} seg" },
      classNames: { title: "my-title", bar: "my-bar", step: "my-step" },
    });
    expect([text(el, ".aui-job__badge"), text(el, ".aui-job__count"), text(el, ".aui-job__time")]).toEqual(["En curso", "rows: 1,240/3,000", "desde hace 0 seg"]);
    expect(el.querySelector(".aui-job__title.my-title")).not.toBeNull();
    expect(el.querySelector("[role=progressbar].my-bar")).not.toBeNull();
    expect(all(el, ".my-step")).toHaveLength(6);
  });

  it("without a unit or a noun it counts items of a job", () => {
    const d = data("default", { cancelable: true });
    delete d.unit;
    delete d.jobNoun;
    const { el } = mount(d);
    expect([text(el, ".aui-job__count"), text(el, ".aui-job__cancel")]).toEqual(["1,240 of 3,000 items", "Cancel job"]);
  });

  it("loading, empty and error are the card's own", () => {
    const at = (state: object | string) => mount(data(), { state }).el;
    expect(at("loading").querySelector(".aui-job__sk-steps")).not.toBeNull();
    expect(text(at({ kind: "empty", title: "No job" }), ".aui-empty__title")).toBe("No job");
    expect(text(at({ kind: "error", text: "No answer" }), ".aui-error__text")).toBe("No answer");
  });
});

describe("JobProgress: bad data", () => {
  it("never throws, never shows NaN, drops unsafe links and steps without an id", async () => {
    await captureWarnings(() => {
      for (const d of [null, 5, "x", [], {}, { steps: "no" }, { title: 5, done: "a", total: NaN, steps: [null, 7, { label: "no id" }] }]) {
        expect(mount(d).el.innerHTML).not.toMatch(/NaN|undefined|Infinity/);
      }
      const { el } = mount({ ...data("partial"), done: -5, total: -1, failed: 99, startedAt: "soon", link: { label: "x", href: "javascript:alert(1)" }, reportHref: "javascript:alert(1)" });
      expect(el.innerHTML).not.toMatch(/javascript:|NaN/);
      expect(text(el, ".aui-job__count")).toBe("0 of 0 rows");
      const odd = mount({ ...data(), status: "paused", steps: [{ id: "a", status: "what" }, { id: "a", label: "again" }, { id: "b", label: "B", status: "done" }] }).el;
      expect(text(odd, ".aui-job__badge")).toBe("Running");
      expect(all(odd, ".aui-job__stepLabel").map((l) => l.lastChild!.textContent)).toEqual(["a", "B"]);
    });
  });

  it("more done than there is stays at the end; more than 50 steps are cut", () => {
    const steps = Array.from({ length: 60 }, (_, i) => ({ id: `s${i}`, label: `Step ${i}`, status: "pending" as const }));
    const { el } = mount(data("default", { done: 5000, steps }));
    expect(text(el, ".aui-job__percent")).toBe("100%");
    expect(el.querySelector("[role=progressbar]")!.getAttribute("aria-valuenow")).toBe("3000");
    expect(all(el, ".aui-job__step")).toHaveLength(50);
    expect(text(el, ".aui-more__rest")).toBe("and 10 more");
  });
});
