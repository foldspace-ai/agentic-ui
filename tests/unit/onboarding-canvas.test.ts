// OnboardingCanvas and OnboardingCanvas.Card, the canvas (new progress while the user works, classes and labels, RTL, states, bad data, the owner rule, and what it reports).
import { afterEach, describe, expect, it, vi } from "vitest";
import { OnboardingCanvas, validate, type OnboardingCanvasData } from "../../src/index.ts";
import { fixtures } from "../../src/components/onboarding-canvas/fixtures.ts";
import { captureWarnings, click, tick } from "./helpers.ts";

const host = () => { const el = document.createElement("div"); document.body.append(el); return el; };
const data = (): OnboardingCanvasData => structuredClone(fixtures.default);
/** The fixture with "project" (a step the user can tick) as the current one. */
const atProject = (): OnboardingCanvasData => ({ ...data(), current: "project" });
const q = <T extends Element = HTMLElement>(el: Element, sel: string) => el.querySelector<T>(sel)!;
const step = (el: Element, id: string) => q(el, `.aui-onboarding__step[data-step="${id}"]`);
const states = (el: Element) => [...el.querySelectorAll(".aui-onboarding__step")].map((s) => s.getAttribute("data-state"));

const open = vi.spyOn(window, "open").mockImplementation(() => null);
afterEach(() => { open.mockClear(); });

describe("OnboardingCanvas", () => {
  it("renders the eyebrow, title, intro, progress, and one step per item with the current one open", () => {
    const el = host();
    OnboardingCanvas.mount(el, { data: data(), size: "full" });
    expect(q(el, ".aui-onboarding__eyebrow").textContent).toBe("Setup guide");
    expect(q(el, ".aui-onboarding__title").textContent).toBe("Set up your workspace");
    expect(q(el, ".aui-onboarding__intro").textContent).toContain("Five short steps");
    const bar = q(el, '[role="progressbar"]');
    expect(bar.getAttribute("aria-valuenow")).toBe("2");
    expect(bar.getAttribute("aria-valuemax")).toBe("5");
    expect(bar.getAttribute("aria-label")).toBe("Setup progress");
    expect(q(el, ".aui-onboarding__count").textContent).toBe("2 of 5 done");
    expect(q(el, ".aui-onboarding__left").textContent).toBe("About 6 min left");
    expect(states(el)).toEqual(["done", "done", "todo", "todo", "todo"]);
    const cur = step(el, "calendar");
    expect(cur.hasAttribute("data-current")).toBe(true);
    expect(cur.hasAttribute("data-open")).toBe(true);
    expect(q(cur, ".aui-onboarding__toggle").getAttribute("aria-expanded")).toBe("true");
    expect(q(cur, ".aui-onboarding__meta").textContent).toBe("Up next");
    expect(q(cur, ".aui-onboarding__detail").textContent).toContain("Sync Google or Outlook");
    expect(q(cur, ".aui-onboarding__cta").textContent).toBe("Open integrations");
    expect(cur.querySelector(".aui-onboarding__markDone")).toBeNull(); // auto: the app checks it off
    expect(q(cur, ".aui-onboarding__auto").textContent).toBe("Checks off by itself when you finish it");
    expect(q(step(el, "profile"), ".aui-onboarding__meta").textContent).toBe("Done");
    expect(q(step(el, "project"), ".aui-onboarding__meta").textContent).toBe("3 min");
    expect(step(el, "project").querySelector(".aui-onboarding__body")).toBeNull();
  });

  it("is a canvas (role onboarding, the agent may edit it): reports its data as changed, done belongs to the user; its Card is read-only", () => {
    expect(OnboardingCanvas.def.kind).toBe("canvas");
    expect(OnboardingCanvas.def.reports).toEqual([{ from: "onDataChange", means: "changed", result: expect.any(String) }]);
    expect(OnboardingCanvas.def.owners).toEqual({ "steps[].done": "user" });
    expect(OnboardingCanvas.def.canvas).toEqual({ role: "onboarding", editable: true });
    expect(OnboardingCanvas.def.events.stepClick).toMatchObject({ cancelable: true });
    expect(OnboardingCanvas.Card).toBeDefined();
    expect(OnboardingCanvas.Card!.def.kind).toBe("read-only");
    expect(OnboardingCanvas.Card!.def.reports).toEqual([{ from: "onReady", means: "displayed", result: expect.any(String) }]);
  });

  it("clicking another step opens it (and closes the current one); clicking it again goes back to the current", () => {
    const el = host();
    OnboardingCanvas.mount(el, { data: data(), size: "full" });
    const toggle = q(step(el, "invite"), ".aui-onboarding__toggle");
    click(toggle);
    expect(step(el, "invite").hasAttribute("data-open")).toBe(true);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(step(el, "calendar").hasAttribute("data-open")).toBe(false);
    expect(q(step(el, "invite"), ".aui-onboarding__detail").textContent).toContain("invite link");
    click(toggle);
    expect(step(el, "invite").hasAttribute("data-open")).toBe(false);
    expect(step(el, "calendar").hasAttribute("data-open")).toBe(true);
  });

  it("step click: onStepClick once with { step }, aui-step-click with the same detail, then the cta href opens", () => {
    const el = host();
    const onStepClick = vi.fn();
    const events: unknown[] = [];
    el.addEventListener("aui-step-click", (e) => events.push((e as CustomEvent).detail));
    OnboardingCanvas.mount(el, { data: data(), onStepClick, size: "full" });
    click(q(el, ".aui-onboarding__cta"));
    expect(onStepClick).toHaveBeenCalledTimes(1);
    expect(onStepClick.mock.calls[0]![0]).toEqual({ step: data().steps[2] });
    expect(events).toHaveLength(1);
    expect(events[0]).toBe(onStepClick.mock.calls[0]![0]); // the same object, not a copy
    expect(open).toHaveBeenCalledWith("#integrations", "_top");
  });

  it("step click is cancelable: return false (or preventDefault) and nothing opens", () => {
    const el = host();
    OnboardingCanvas.mount(el, { data: data(), onStepClick: () => false, size: "full" });
    click(q(el, ".aui-onboarding__cta"));
    const other = host();
    other.addEventListener("aui-step-click", (e) => e.preventDefault());
    OnboardingCanvas.mount(other, { data: data(), size: "full" });
    click(q(other, ".aui-onboarding__cta"));
    expect(open).not.toHaveBeenCalled();
  });

  it("a step without a cta shows \"Show me where\" only when there is an onStepClick", () => {
    const d = atProject();
    delete d.steps[3]!.cta;
    const a = host();
    OnboardingCanvas.mount(a, { data: d, size: "full" });
    expect(a.querySelector(".aui-onboarding__cta")).toBeNull();
    const b = host();
    OnboardingCanvas.mount(b, { data: d, onStepClick: () => false, size: "full" });
    expect(q(b, ".aui-onboarding__cta").textContent).toBe("Show me where");
  });

  it("\"I've done this\" (uncontrolled): the step is done, the next one is current, onDataChange says step-done, focus moves on", () => {
    const el = host();
    const onDataChange = vi.fn();
    OnboardingCanvas.mount(el, { defaultData: atProject(), onDataChange, size: "full" });
    const mark = q<HTMLButtonElement>(step(el, "project"), ".aui-onboarding__markDone");
    expect(mark.textContent).toBe("I've done this");
    mark.focus();
    click(mark);
    expect(states(el)).toEqual(["done", "done", "todo", "done", "todo"]);
    expect(step(el, "notify").hasAttribute("data-current")).toBe(true);
    expect(onDataChange).toHaveBeenCalledTimes(1);
    const { data: next, reason } = onDataChange.mock.calls[0]![0];
    expect(reason).toBe("step-done");
    expect(next.current).toBe("notify");
    expect(next.steps.map((s: { done: boolean }) => s.done)).toEqual([true, true, false, true, false]);
    expect(document.activeElement).toBe(q(step(el, "notify"), ".aui-onboarding__cta"));
  });

  it("the last step done shows the finish screen; its button fires onFinish once and focus lands on it", () => {
    const el = host();
    const onFinish = vi.fn();
    const d = data();
    d.steps = d.steps.map((s) => ({ ...s, done: s.id !== "notify" }));
    d.current = "notify";
    OnboardingCanvas.mount(el, { defaultData: d, onFinish, size: "full" });
    click(q(step(el, "notify"), ".aui-onboarding__markDone"));
    expect(q(el, ".aui-onboarding__finishedTitle").textContent).toBe("You're all set");
    expect(q(el, ".aui-onboarding__finishedText").textContent).toBe("Every step is done. Ask me anything about what to do next.");
    const finish = q(el, ".aui-onboarding__finish");
    expect(document.activeElement).toBe(finish);
    click(finish);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it("the open step stays open when new data comes in (matched by id)", () => {
    const el = host();
    const handle = OnboardingCanvas.mount(el, { data: data(), size: "full" });
    click(q(step(el, "notify"), ".aui-onboarding__toggle"));
    const node = step(el, "notify");
    const next = data();
    next.steps[2]!.done = true;
    next.current = "project";
    handle.update({ data: next });
    expect(step(el, "notify")).toBe(node);
    expect(node.hasAttribute("data-open")).toBe(true);
    expect(step(el, "calendar").getAttribute("data-state")).toBe("done");
  });

  it("with no room for it: no guide, no steps (canvas-narrow.test.ts has the rest)", () => {
    const el = host();
    OnboardingCanvas.mount(el, { data: data(), size: "compact" });
    expect(el.querySelector(".aui-onboarding__page, [data-step]")).toBeNull();
  });
});

describe("OnboardingCanvas.Card", () => {
  const card = (props: object = {}, d: OnboardingCanvasData = data()) => {
    const el = host();
    return { el, handle: OnboardingCanvas.Card.mount(el, { data: d, ...props }), small: () => el.querySelector(".aui-canvas-card") };
  };

  it("with onOpen it is one small card: the title, how far it is, and Open; pressing it asks the app", () => {
    const onOpen = vi.fn(), heard = vi.fn();
    const { el, handle, small } = card({ onOpen });
    el.addEventListener("aui-open", heard);
    expect(q(el, ".aui-canvas-card__title").textContent).toBe("Set up your workspace");
    expect(q(el, ".aui-canvas-card__line").textContent).toBe("2 of 5 done");
    const button = q<HTMLButtonElement>(el, "button");
    expect([button.textContent, button.getAttribute("aria-label")]).toEqual(["Open", "Open Set up your workspace"]);
    button.focus();
    click(button);
    expect([onOpen.mock.calls.length, heard.mock.calls.length]).toEqual([1, 1]);
    handle.update({ open: true });
    expect(q(el, "button")).toBe(button);
    expect(document.activeElement).toBe(button);
    expect([button.textContent, q(el, ".aui-canvas-card__line").textContent]).toEqual(["Opened", "Open beside the chat"]);
    click(button);
    expect(onOpen).toHaveBeenCalledTimes(1);
    handle.update({ state: { kind: "error" } });
    expect(small()).toBeNull();
    expect(el.querySelector(".aui-error")).not.toBeNull();
  });

  it("has no icon before its title, in any state", () => {
    for (const props of [{}, { state: "loading" }, { state: { kind: "empty" } }, { state: { kind: "error" } }]) expect(card(props).el.querySelector(".aui-card__chip")).toBeNull();
  });

  it("the count is of all the steps, also the ones past the maximum; no steps says so", () => {
    const steps = Array.from({ length: 25 }, (_, i) => ({ id: `s${i + 1}`, title: `Step ${i + 1}`, detail: "", done: i < 8 }));
    expect(q(card({}, { title: "Set up", steps, current: "s9" }).el, ".aui-canvas-card__line").textContent).toBe("8 of 25 done");
    expect(q(card({}, { title: "Set up", steps: [], current: null }).el, ".aui-canvas-card__line").textContent).toBe("Nothing to set up");
  });
});

describe("what the agent is told", () => {
  const title = "\"Set up your workspace\"";
  const say = (C: typeof OnboardingCanvas | typeof OnboardingCanvas.Card, props: object = {}) => {
    const el = host();
    return { el, handle: C.mount(el, { data: data(), ...props }) };
  };

  it("the guide: how far it is, the step it is at, and the one the user opened", () => {
    const { el, handle } = say(OnboardingCanvas, { size: "full" });
    const steps = data().steps.map((s) => s.id);
    expect(handle.screen()).toEqual({
      component: "OnboardingCanvas", phase: "ready",
      text: `The setup guide ${title} is on the screen: 2 of 5 steps done, now at "Connect your calendar".`,
      shown: { steps, done: steps.slice(0, 2), current: "calendar" },
    });
    click(q(step(el, "notify"), ".aui-onboarding__toggle"));
    expect(handle.screen().selected).toBe("notify");
    handle.update({ data: { ...data(), steps: data().steps.map((s) => ({ ...s, done: true })), current: null } });
    expect(handle.screen().text).toBe(`The setup guide ${title} is on the screen: every step is done.`);
  });

  it("the card: how far the guide is, or whether it is open", () => {
    expect(say(OnboardingCanvas.Card).handle.screen().text).toBe(`The card of ${title} is in the chat: 2 of 5 steps done.`);
    expect(say(OnboardingCanvas.Card, { onOpen() {} }).handle.screen()).toMatchObject({ shown: { open: false }, text: `The card of ${title} is in the chat; the user hasn't opened the guide.` });
    expect(say(OnboardingCanvas.Card, { open: true }).handle.screen()).toMatchObject({ shown: { open: true }, text: `The setup guide ${title} is open beside the chat.` });
    expect(say(OnboardingCanvas, { data: { title: "", steps: [], current: null } }).handle.screen().text).toBe("The setup guide has no steps to show.");
  });
});

describe("the user ticks a step while the app sends new progress", () => {
  it("controlled (data + onDataChange): onDataChange fires with the tick, the app's next data wins", () => {
    const el = host();
    const onDataChange = vi.fn();
    const handle = OnboardingCanvas.mount(el, { data: atProject(), onDataChange, size: "full" });
    click(q(step(el, "project"), ".aui-onboarding__markDone"));
    // The tick is not lost: the app got it.
    expect(onDataChange).toHaveBeenCalledTimes(1);
    expect(onDataChange.mock.calls[0]![0].data.steps[3].done).toBe(true);
    // Controlled: nothing changes until the app passes data back.
    expect(step(el, "project").getAttribute("data-state")).toBe("todo");
    // The app's progress (it saw the calendar connected, not the tick yet) arrives: the app wins.
    const fromApp = atProject();
    fromApp.steps[2]!.done = true;
    handle.update({ data: fromApp });
    expect(states(el)).toEqual(["done", "done", "done", "todo", "todo"]);
    // The app merges the tick it got and passes it back: it shows.
    handle.update({ data: { ...fromApp, steps: fromApp.steps.map((s) => (s.id === "project" ? { ...s, done: true } : s)), current: "notify" } });
    expect(states(el)).toEqual(["done", "done", "done", "done", "todo"]);
  });

  it("uncontrolled (defaultData): the tick stays when new props arrive", () => {
    const el = host();
    const onDataChange = vi.fn();
    const handle = OnboardingCanvas.mount(el, { defaultData: atProject(), onDataChange, size: "full" });
    click(q(step(el, "project"), ".aui-onboarding__markDone"));
    expect(step(el, "project").getAttribute("data-state")).toBe("done");
    const fromApp = atProject();
    fromApp.steps[2]!.done = true;
    handle.update({ defaultData: fromApp, labels: { upNext: "Next" } });
    expect(step(el, "project").getAttribute("data-state")).toBe("done");
    expect(onDataChange).toHaveBeenCalledTimes(1);
  });
});

describe("classNames, labels (incl. a function), [data-state=\"done\"] styling", () => {
  it("puts the user's classes on named parts and their words on screen and in screen-reader text", () => {
    const el = host();
    OnboardingCanvas.mount(el, {
      data: atProject(), size: "full", onStepClick: () => false,
      classNames: { root: "my-root", title: "my-title", step: "my-step", cta: "my-cta", markDone: "my-done" },
      labels: {
        progress: (d: number, t: number) => `${d}/${t} erledigt`, progressBar: "Fortschritt", upNext: "Als Nächstes",
        markDone: "Erledigt", minutesLeft: "Noch {0} Min.", eyebrow: "Einrichtung",
      },
    });
    expect(el.querySelector(".aui-onboarding.my-root")).not.toBeNull();
    expect(el.querySelector(".aui-onboarding__title.my-title")).not.toBeNull();
    expect(el.querySelectorAll(".aui-onboarding__step.my-step")).toHaveLength(5);
    expect(el.querySelector(".aui-onboarding__cta.my-cta")).not.toBeNull();
    expect(q(el, ".aui-onboarding__markDone.my-done").textContent).toBe("Erledigt");
    expect(q(el, ".aui-onboarding__count").textContent).toBe("2/5 erledigt");
    expect(q(el, '[role="progressbar"]').getAttribute("aria-label")).toBe("Fortschritt");
    expect(q(el, '[role="progressbar"]').getAttribute("aria-valuetext")).toBe("2/5 erledigt");
    expect(q(el, ".aui-onboarding__left").textContent).toBe("Noch 6 Min.");
    expect(q(el, ".aui-onboarding__eyebrow").textContent).toBe("Einrichtung");
    expect(q(step(el, "project"), ".aui-onboarding__meta").textContent).toBe("Als Nächstes");
  });

  it("the card takes the same labels and classNames", () => {
    const el = host();
    OnboardingCanvas.Card.mount(el, { data: data(), classNames: { card: "my-card" }, labels: { progress: (d: number, t: number) => `${d}/${t}` } });
    expect(q(el, ".aui-onboarding__card.my-card .aui-canvas-card__line").textContent).toBe("2/5");
  });

  it("[data-state=\"done\"] on steps and items is a stable hook: the user's style lands on done steps only", () => {
    const style = document.createElement("style");
    style.textContent = '.aui-onboarding__step[data-state="done"] { color: rgb(1, 2, 3); }';
    document.head.append(style);
    try {
      const el = host();
      OnboardingCanvas.mount(el, { data: data(), size: "full" });
      const colors = [...el.querySelectorAll(".aui-onboarding__step")].map((s) => getComputedStyle(s).color);
      expect(colors.map((c) => c === "rgb(1, 2, 3)")).toEqual([true, true, false, false, false]);
    } finally { style.remove(); }
  });
});

describe("rtl and he-IL", () => {
  it("sets dir and lang on the root, formats numbers in the locale, direction icons mirror", () => {
    const el = host();
    const d = atProject();
    d.steps[3]!.minutes = 1200;
    OnboardingCanvas.mount(el, { data: d, locale: "he-IL", dir: "rtl", size: "full" });
    const root = q(el, ".aui-onboarding");
    expect(root.getAttribute("dir")).toBe("rtl");
    expect(root.getAttribute("lang")).toBe("he-IL");
    const n = new Intl.NumberFormat("he-IL").format(1203);
    expect(q(el, ".aui-onboarding__left").textContent).toBe(`About ${n} min left`);
    expect(q(el, ".aui-onboarding__cta .aui-icon").classList.contains("aui-icon--dir")).toBe(true);
  });
});

describe("each state with its fields", () => {
  it("loading: the guide's header above the steps in bones, announced politely", () => {
    const el = host();
    OnboardingCanvas.mount(el, { state: "loading", data: { title: "Set up your workspace" } as never, size: "full" });
    const page = q(el, '[role="status"]');
    expect(page.getAttribute("aria-busy")).toBe("true");
    expect(page.textContent).toContain("Loading your setup steps…");
    expect(q(el, ".aui-onboarding__title").textContent).toBe("Set up your workspace");
    expect(el.querySelectorAll(".aui-onboarding__sk-step")).toHaveLength(5);
  });

  it("empty: title, text, icon and an action that runs once", () => {
    const el = host();
    const onClick = vi.fn();
    OnboardingCanvas.mount(el, { size: "full", state: { kind: "empty", icon: "check", title: "Nothing to set up", text: "Your admin already set up this workspace.", action: { label: "Close guide", onClick } } });
    expect(q(el, ".aui-empty__title").textContent).toBe("Nothing to set up");
    expect(q(el, ".aui-empty__text").textContent).toBe("Your admin already set up this workspace.");
    click(q(el, ".aui-empty button"));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("error: title, text, details; retry calls retry once and onRetry once", async () => {
    const el = host();
    const retry = vi.fn(async () => {});
    const onRetry = vi.fn();
    OnboardingCanvas.mount(el, { size: "full", onRetry, state: { kind: "error", title: "Couldn't load your setup steps", text: "Nothing changed.", details: "500 · req 9", retry } });
    expect(q(el, '[role="alert"]')).not.toBeNull();
    expect(q(el, ".aui-error__title").textContent).toBe("Error: Couldn't load your setup steps");
    expect(q(el, ".aui-error__details pre").textContent).toBe("500 · req 9");
    const btn = q(el, ".aui-error__retry");
    click(btn);
    click(btn);
    await tick();
    expect(retry).toHaveBeenCalledTimes(1);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("the Card draws the same states as a card", async () => {
    const el = host();
    const retry = vi.fn();
    OnboardingCanvas.Card!.mount(el, { state: { kind: "error", text: "No steps", retry } });
    click(q(el, ".aui-error__retry"));
    await tick();
    expect(retry).toHaveBeenCalledTimes(1);
    const l = host();
    OnboardingCanvas.Card!.mount(l, { state: "loading" });
    expect(q(l, '[role="status"]').textContent).toContain("Loading your setup steps…");
  });

  it("ready after loading: the steps replace the bones", () => {
    const el = host();
    const handle = OnboardingCanvas.mount(el, { state: "loading", size: "full" });
    handle.update({ state: "ready", data: data() });
    expect(el.querySelectorAll(".aui-onboarding__sk-step")).toHaveLength(0);
    expect(el.querySelectorAll(".aui-onboarding__step")).toHaveLength(5);
  });
});

describe("bad data", () => {
  const bad = () => {
    const d = data() as any;
    delete d.steps[1].title;
    d.steps[0].title = "<script>alert('x')</script> Profile";
    d.steps[2].cta.href = "javascript:alert(1)";
    d.steps = [...d.steps, ...Array.from({ length: 20 }, (_, i) => ({ id: `extra${i}`, title: `Extra ${i}`, detail: "", done: false }))];
    return d;
  };

  it("never throws; warns with the JSON path; validate() returns the same list", async () => {
    const el = host();
    const input = bad();
    const warnings = await captureWarnings(() => expect(() => OnboardingCanvas.mount(el, { data: input, size: "full" })).not.toThrow());
    expect(warnings).toContain("[agentic-ui] OnboardingCanvas: data.steps has 25 items; at most 20 are shown, the rest are cut");
    expect(warnings).toContain("[agentic-ui] OnboardingCanvas: data.steps[1].title is missing");
    expect(warnings).toContain("[agentic-ui] OnboardingCanvas: data.steps[2].cta.href is not a safe URL (http, https, mailto, tel or a path); it is dropped");
    const issues = validate("OnboardingCanvas", input);
    expect(issues.map((i) => `[agentic-ui] OnboardingCanvas: ${i.path} ${i.message}`)).toEqual(warnings);
    expect(validate(OnboardingCanvas, input)).toEqual(issues);
  });

  it("shows text as text, has 20 steps at most and says how many more there are, skips the step with no title, the bad link opens nothing", async () => {
    const el = host();
    const onStepClick = vi.fn();
    await captureWarnings(() => OnboardingCanvas.mount(el, { data: bad(), onStepClick, size: "full" }));
    expect(q(step(el, "profile"), ".aui-onboarding__stepTitle").textContent).toBe("<script>alert('x')</script> Profile");
    expect(el.querySelector("script")).toBeNull();
    expect(el.querySelectorAll(".aui-onboarding__step")).toHaveLength(20); // the one without a title doesn't take a step's place
    expect(q(el, ".aui-more__rest").textContent).toBe("and 4 more");
    expect(q(el, ".aui-onboarding__count").textContent).toBe("1 of 24 done");
    expect(step(el, "invite" as string)).toBeNull();
    click(q(step(el, "calendar"), ".aui-onboarding__cta"));
    expect(onStepClick).toHaveBeenCalledTimes(1);
    expect(onStepClick.mock.calls[0]![0].step.cta).toEqual({ label: "Open integrations" });
    expect(open).not.toHaveBeenCalled();
    expect(el.querySelector('[href^="javascript"]')).toBeNull();
  });

  it("the Card is as safe, and validate() knows it", async () => {
    const el = host();
    const warnings = await captureWarnings(() => OnboardingCanvas.Card!.mount(el, { data: bad() }));
    expect(warnings).toContain("[agentic-ui] OnboardingCanvas.Card: data.steps[1].title is missing");
    expect(q(el, ".aui-canvas-card__line").textContent).toBe("1 of 24 done");
    expect(validate(OnboardingCanvas.Card!, bad())).toEqual(validate("OnboardingCanvas", bad()));
  });

  it("garbage instead of data: no throw, and no step means no finish screen", async () => {
    for (const junk of [null, 42, "x", { title: 5, steps: "no" }, { steps: [null, 3, { id: 1, title: {} }], current: 9 }, { title: "x", steps: [], current: null }]) {
      const el = host();
      await captureWarnings(() => expect(() => OnboardingCanvas.mount(el, { data: junk as never, size: "full" })).not.toThrow());
      expect(el.querySelector(".aui-onboarding__finished")).toBeNull();
      const card = host();
      await captureWarnings(() => expect(() => OnboardingCanvas.Card!.mount(card, { data: junk as never })).not.toThrow());
    }
  });

  it("validate on good data is empty", () => {
    expect(validate("OnboardingCanvas", data())).toEqual([]);
  });
});

describe("the focus after a step is done, when the app sends the next one late", () => {
  it("goes to the next step's button only when nobody took it meanwhile", () => {
    for (const left of [false, true]) {
      const el = document.body.appendChild(document.createElement("div"));
      const steps = [{ id: "a", title: "A", detail: "d", done: false }, { id: "b", title: "B", detail: "d", done: false, cta: { label: "Go" } }];
      const handle = OnboardingCanvas.mount(el, { size: "full", data: { title: "T", steps, current: "a" }, theme: { motion: "none" } });
      const done = el.querySelector<HTMLElement>(".aui-onboarding__markDone")!;
      done.focus();
      click(done);
      const chat = document.body.appendChild(document.createElement("input"));
      if (left) chat.focus();
      handle.update({ data: { title: "T", steps: steps.map((s, i) => ({ ...s, done: i === 0 })), current: "b" } });
      expect(document.activeElement).toBe(left ? chat : el.querySelector('[data-step="b"] .aui-onboarding__cta'));
    }
  });
});
