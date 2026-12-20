// What Confirm says when the change isn't simply done: not confirmed, partly done, or failed. It claims nothing it wasn't told.
// The rules themselves are tested in settle.test.ts; here it is that Confirm follows them, with its own answer.
import { afterEach, describe, expect, it, vi } from "vitest";
import { Confirm, type ConfirmData, type ConfirmProps, type Outcome, type TrackDetail } from "../../src/index.ts";
import { fixtures } from "../../src/components/confirm/fixtures.ts";
import { click, tick } from "./helpers.ts";

afterEach(() => { document.body.innerHTML = ""; });
const plain = (): ConfirmData => ({ title: "Add 5 seats", summary: "From 20 to 25.", confirmLabel: "Add 5 seats" });
const timeout = () => Promise.reject(Object.assign(new Error("timeout of 10000ms exceeded"), { name: "TimeoutError" }));
function mount(props: Partial<ConfirmProps> = {}) {
  const el = document.body.appendChild(document.createElement("div"));
  const tracks: string[] = [];
  const handle = Confirm.mount(el, { data: plain(), theme: { motion: "none" }, onTrack: (t: TrackDetail) => { tracks.push(t.event); }, ...props });
  return {
    el, handle, tracks,
    said: () => el.textContent!.replace(/\s+/g, " "),
    button: (text: string) => [...el.querySelectorAll("button")].find((b) => b.textContent!.trim().startsWith(text)),
    go: async () => { click(el.querySelector(".aui-confirm__confirm")); await tick(); },
    cancel: async () => { click(el.querySelector(".aui-confirm__cancel")); await tick(); },
  };
}

describe("no word claims that nothing was changed, once something was sent", () => {
  it("a failure without a reason", async () => {
    const c = mount({ onSubmit: () => Promise.reject(new Error("")) });
    await c.go();
    expect(c.el.querySelector("[role=alert]")!.textContent).toBe("That didn't go through. Try again.");
  });

  it("Cancel before anything was sent says nothing changed; after a failed try it only says cancelled", async () => {
    const first = mount();
    await first.cancel();
    expect(first.said()).toBe("Cancelled. Nothing changed.");
    const second = mount({ onSubmit: () => Promise.reject(new Error("Offline")) });
    await second.go();
    await second.cancel();
    expect(second.said()).toBe("Cancelled.");
    const own = mount({ data: { ...plain(), cancelledText: "Your plan stays." }, onSubmit: () => Promise.reject(new Error("Offline")) });
    await own.go();
    await own.cancel();
    expect(own.said(), "the app's own words win").toBe("Your plan stays.");
  });
});

describe("not confirmed", () => {
  it("a server that never answers: we don't know, and no second try; Check for me settles it with what was sent", async () => {
    const onCheck = vi.fn(async (): Promise<Outcome> => ({ status: "done", message: "Found on your invoice." }));
    const c = mount({ onSubmit: timeout, onCheck });
    await c.go();
    expect(c.said()).toContain("We don't know if it went through");
    expect(c.said()).not.toMatch(/nothing (was )?changed|timeout of/i);
    expect(c.el.querySelector(".aui-confirm__confirm")).toBeNull();
    expect(c.handle.screen().phase).toBe("unknown");
    click(c.button("Check for me")!);
    await tick();
    expect(onCheck).toHaveBeenCalledWith({ confirmed: true });
    expect(c.said()).toContain("Found on your invoice.");
    expect(c.el.querySelector(".aui-confirm__done")).not.toBeNull();
    expect(c.tracks).toEqual(["shown", "confirmed", "unconfirmed"]);
  });

  it("the check finds it didn't happen: the question is open again, with why", async () => {
    const c = mount({ onSubmit: timeout, onCheck: async () => ({ status: "failed", message: "It wasn't added." }) });
    await c.go();
    click(c.button("Check for me")!);
    await tick();
    expect(c.said()).toContain("It wasn't added.");
    expect(c.el.querySelector<HTMLButtonElement>(".aui-confirm__confirm")!.disabled).toBe(false);
  });

  it("without onCheck there is no button, and the words are the app's when it gives them", async () => {
    const c = mount({ onSubmit: async () => ({ status: "unknown", message: "Look at your invoice." }), labels: { unknownTitle: "Not sure yet" } });
    await c.go();
    expect(c.said()).toBe("Not sure yetLook at your invoice.");
    expect(c.el.querySelectorAll("button")).toHaveLength(0);
  });
});

describe("partly done", () => {
  const some: Outcome = { status: "partial", done: 2, total: 3, failed: [{ id: "a3", label: "Weekly pipeline digest", reason: "Someone else is editing it" }] };

  it("says how many and which, and Try it again sends only that one", async () => {
    const onSubmit = vi.fn<NonNullable<ConfirmProps["onSubmit"]>>().mockResolvedValueOnce(some).mockResolvedValueOnce(undefined);
    const c = mount({ onSubmit });
    await c.go();
    expect(c.said()).toContain("2 of 3 done");
    expect(c.said()).toContain("Weekly pipeline digest");
    expect(c.said()).toContain("Someone else is editing it");
    expect(c.handle.screen().text).toContain("Not these: Weekly pipeline digest");
    click(c.button("Try it again")!);
    await tick();
    expect(onSubmit).toHaveBeenLastCalledWith({ confirmed: true, retry: true, only: ["a3"] });
    expect(c.el.querySelector(".aui-confirm__done")).not.toBeNull();
    expect(c.tracks).toEqual(["shown", "confirmed", "partial"]);
  });
});

describe("the saved answer", () => {
  it("carries a message: on the line of either answer", () => {
    expect(mount({ answer: { confirmed: true, message: "25 seats since Monday." } }).said()).toContain("25 seats since Monday.");
    expect(mount({ answer: { confirmed: false, message: "You kept 20 seats." } }).said()).toBe("You kept 20 seats.");
  });

  it("status unknown: the card goes on from there, and can check", async () => {
    const onCheck = vi.fn(async (): Promise<Outcome> => ({ status: "done" }));
    const c = mount({ answer: { confirmed: true, status: "unknown" }, onCheck });
    expect(c.said()).toContain("We don't know if it went through");
    click(c.button("Check for me")!);
    await tick();
    expect(onCheck).toHaveBeenCalledWith({ confirmed: true });
    expect(c.el.querySelector(".aui-confirm__done")).not.toBeNull();
  });
});

describe("what the agent is told", () => {
  it("the question, with what the user would change; the typed word never", async () => {
    const c = mount({ data: structuredClone(fixtures.destructive) });
    const input = c.el.querySelector("input")!;
    input.value = "dele";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    const now = c.handle.screen();
    expect(now).toMatchObject({ component: "Confirm", phase: "ready" });
    expect(now.text).toBe('The user is asked to confirm "Delete 3 automations". They have to type a word first.');
    expect(JSON.stringify(now)).not.toContain("dele\"");
  });

  it.each([[true, "done", 'The user confirmed "Add 5 seats".'], [false, "cancelled", 'The user cancelled "Add 5 seats".']] as const)("answer %s", (confirmed, phase, text) => {
    expect(mount({ answer: { confirmed } }).handle.screen()).toEqual({ component: "Confirm", phase, text });
  });
});
