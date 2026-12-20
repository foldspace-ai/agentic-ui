// defineComponent: mount / update / destroy, data ownership, events, labels, locale and dir, surface, state, classes.
// Uses a small test-only component ("Steps") because KpiTiles is read-only and has no user state.
import { describe, expect, it, vi } from "vitest";
import { defineComponent, nextSize, SIZE } from "../../src/core/define.ts";
import { h, patch } from "../../src/core/dom.ts";
import { renderState } from "../../src/core/state.ts";
import { applyTheme } from "../../src/core/theme.ts";
import type { BaseProps } from "../../src/core/types.ts";
import { captureWarnings, click, tick } from "./helpers.ts";

interface StepsData { title: string; steps: { id: string; title: string; done: boolean }[] }
interface StepsProps extends BaseProps<StepsData> {
  onStepClick?(detail: { step: string }): void | false;
}
const expanded = new WeakMap<HTMLElement, Set<string>>();

const schema = {
  $ref: "#/definitions/StepsData",
  definitions: {
    StepsData: {
      type: "object", required: ["title", "steps"],
      properties: {
        title: { type: "string" },
        steps: { type: "array", maxItems: 5, items: { type: "object", required: ["id", "title", "done"],
          properties: { id: { type: "string" }, title: { type: "string" }, done: { type: "boolean" } } } },
      },
    },
  },
};

const renders = vi.fn();
const Steps = defineComponent<StepsData, never, StepsProps>({
  name: "Steps", tag: "aui-steps", block: "steps", kind: "canvas",
  meta: { title: "Steps", whenToUse: "", whenNotToUse: "", mobile: "same" },
  parts: ["root", "title", "step", "toggle", "progress"],
  labels: { progress: "{done} of {total} done", toggle: "Mark {title} done" },
  events: {
    stepClick: { detail: "{ step: string }", cancelable: true, doc: "A step was clicked." },
  },
  reports: [{ from: "onDataChange", means: "changed", result: "the steps" }],
  render(ctx) {
    renders(ctx);
    if (ctx.view !== "ready") return renderState(ctx, { icon: "list", title: ctx.data?.title });
    const open = expanded.get(ctx.root) ?? new Set<string>();
    expanded.set(ctx.root, open);
    const steps = ctx.data.steps;
    // View state (which step is open) is the component's own: it redraws itself, the same patch as a full render.
    const paint = () => patch(ctx.root,
      h("h3", { class: ctx.part("title") }, ctx.data.title),
      h("p", { class: ctx.part("progress") }, ctx.label("progress", { done: steps.filter((s) => s.done).length, total: steps.length })),
      h("ul", {}, steps.map((s) => h("li", { key: s.id, class: ctx.part("step"), "data-state": s.done ? "done" : "todo", "data-expanded": open.has(s.id) || null },
        h("button", { type: "button", class: "open", onclick: () => { open.add(s.id); paint(); ctx.emit("stepClick", { step: s.id }); } }, s.title),
        h("button", { type: "button", class: ctx.part("toggle"), "aria-label": ctx.label("toggle", { title: s.title }),
          onclick: () => ctx.setData({ ...ctx.data, steps: steps.map((x) => x.id === s.id ? { ...x, done: !x.done } : x) }, "step-toggle") }, "✓")))));
    paint();
  },
}, schema);

const data = (): StepsData => ({ title: "Set up", steps: [{ id: "a", title: "Connect", done: true }, { id: "b", title: "Invite", done: false }] });
const host = () => { const el = document.createElement("div"); document.body.append(el); return el; };

describe("mount, update, destroy", () => {
  it("mounts into the element with a root carrying aui classes, update merges props, destroy is safe twice", () => {
    const el = host();
    const handle = Steps.mount(el, { data: data(), className: "mine" });
    const root = el.firstElementChild as HTMLElement;
    expect(root.classList.contains("aui")).toBe(true);
    expect(root.classList.contains("aui-steps")).toBe(true);
    expect(root.classList.contains("mine")).toBe(true);
    expect(root.querySelector(".aui-steps__title")!.textContent).toBe("Set up");
    handle.update({ labels: { progress: "{done}/{total}" } });
    expect(root.querySelector(".aui-steps__progress")!.textContent).toBe("1/2");
    expect(handle.props.className).toBe("mine"); // kept
    handle.update({ data: { title: "New", steps: [] } }); // replaced whole
    expect(root.querySelector(".aui-steps__title")!.textContent).toBe("New");
    handle.destroy();
    handle.destroy();
    expect(el.childNodes.length).toBe(0);
  });

  it("the cleanup render() returns runs before the next draw, and with true only when the component is removed", () => {
    const cleanups = vi.fn();
    const C = defineComponent<StepsData, never, StepsProps>({ ...Steps.def, name: "Cleanups", tag: "aui-cleanups", render: () => cleanups }, schema);
    const handle = C.mount(host(), { data: data() });
    expect(cleanups).not.toHaveBeenCalled();
    handle.update({ data: { ...data(), title: "New" } });
    expect(cleanups.mock.calls.map(([removed]) => removed ?? false)).toEqual([false]);
    handle.destroy();
    handle.destroy();
    expect(cleanups.mock.calls.map(([removed]) => removed ?? false)).toEqual([false, true]);
  });

  it("update() keeps the DOM of rows with the same id (focus stays) and view state survives", () => {
    const el = host();
    const handle = Steps.mount(el, { data: data() });
    click(el.querySelector('[data-state="todo"] .open'));
    const row = el.querySelector('li[data-expanded]')!;
    const btn = row.querySelector<HTMLButtonElement>(".open")!;
    btn.focus();
    handle.update({ data: { ...data(), title: "Agent edit" } });
    expect(el.querySelector('li[data-expanded]')).toBe(row);
    expect(document.activeElement).toBe(btn);
  });
});

describe("data: controlled vs uncontrolled", () => {
  it("controlled (data): a user change only fires onDataChange; the app's data wins", () => {
    const el = host();
    const onDataChange = vi.fn();
    Steps.mount(el, { data: data(), onDataChange });
    click(el.querySelector('[data-state="todo"] .aui-steps__toggle'));
    expect(onDataChange).toHaveBeenCalledTimes(1);
    expect(onDataChange.mock.calls[0]![0].reason).toBe("step-toggle");
    expect(onDataChange.mock.calls[0]![0].data.steps[1].done).toBe(true);
    expect(el.querySelectorAll('[data-state="done"]').length).toBe(1); // not changed until the app passes it back
  });

  it("uncontrolled (defaultData): the component keeps the change and still reports it", () => {
    const el = host();
    const onDataChange = vi.fn();
    Steps.mount(el, { defaultData: data(), onDataChange });
    click(el.querySelector('[data-state="todo"] .aui-steps__toggle'));
    expect(el.querySelectorAll('[data-state="done"]').length).toBe(2);
    expect(onDataChange).toHaveBeenCalledTimes(1);
  });

  it("data + defaultData: a dev warning, data wins", async () => {
    const el = host();
    const warnings = await captureWarnings(() => Steps.mount(el, { data: data(), defaultData: { title: "Other", steps: [] } }));
    expect(warnings.some((w) => w.includes("Steps") && w.includes("data") && w.includes("defaultData"))).toBe(true);
    expect(el.querySelector(".aui-steps__title")!.textContent).toBe("Set up");
  });
});

describe("events", () => {
  it("one map makes both: on<Name>(detail) and aui-<kebab> with the same detail; it bubbles and is composed", () => {
    const el = host();
    const onStepClick = vi.fn();
    const seen: CustomEvent[] = [];
    document.body.addEventListener("aui-step-click", (e) => seen.push(e as CustomEvent));
    Steps.mount(el, { data: data(), onStepClick });
    click(el.querySelector(".open"));
    expect(onStepClick).toHaveBeenCalledTimes(1);
    expect(seen).toHaveLength(1);
    // The very same object, not a copy: a handler can compare, or keep a reference, either way.
    expect(onStepClick.mock.calls[0]).toHaveLength(1);
    expect(onStepClick.mock.calls[0]![0]).toBe(seen[0]!.detail);
    expect(seen[0]!.detail).toEqual({ step: "a" });
    expect(seen[0]!.composed).toBe(true);
    expect(seen[0]!.cancelable).toBe(true);
  });

  it("onDataChange gets one argument, exactly the event's detail { data, reason }, like every callback", () => {
    const el = host();
    const onDataChange = vi.fn();
    let eventDetail: unknown;
    el.addEventListener("aui-data-change", (e) => { eventDetail = (e as CustomEvent).detail; });
    Steps.mount(el, { data: data(), onDataChange });
    click(el.querySelector(".aui-steps__toggle"));
    expect(onDataChange.mock.calls[0]).toHaveLength(1);
    expect(onDataChange.mock.calls[0]![0]).toBe(eventDetail);
    expect(Object.keys(eventDetail as object).sort()).toEqual(["data", "reason"]);
  });

  it("emit returns false when prevented: by preventDefault() or a callback returning false", () => {
    const results: boolean[] = [];
    const Probe = defineComponent<StepsData, never, StepsProps>({
      ...Steps.def, name: "Probe", tag: "aui-probe",
      render(ctx) { patch(ctx.root, h("button", { onclick: () => results.push(ctx.emit("stepClick", { step: "x" })) }, "go")); },
    });
    const el = host();
    const handle = Probe.mount(el, { data: data(), onStepClick: () => false });
    click(el.querySelector("button"));
    handle.update({ onStepClick: () => undefined });
    el.addEventListener("aui-step-click", (e) => e.preventDefault(), { once: true });
    click(el.querySelector("button"));
    click(el.querySelector("button"));
    expect(results).toEqual([false, false, true]);
  });

  it("onReady fires once, when first shown in ready", async () => {
    const el = host();
    const onReady = vi.fn();
    const handle = Steps.mount(el, { data: data(), state: "loading", onReady });
    expect(onReady).not.toHaveBeenCalled();
    handle.update({ state: "ready" });
    handle.update({ data: data() });
    await tick();
    expect(onReady).toHaveBeenCalledTimes(1);
  });
});

describe("labels", () => {
  it("defaults with {placeholders}, overridable by string or function, in visible and screen-reader text", () => {
    const el = host();
    Steps.mount(el, { data: data(), labels: { toggle: (p: { title: string }) => `Fertig: ${p.title}`, progress: "{done} von {total}" } });
    expect(el.querySelector(".aui-steps__progress")!.textContent).toBe("1 von 2");
    expect(el.querySelector(".aui-steps__toggle")!.getAttribute("aria-label")).toBe("Fertig: Connect");
  });

  it("an unknown label or part key is a dev warning", async () => {
    const warnings = await captureWarnings(() => Steps.mount(host(), { data: data(), labels: { nope: "x" }, classNames: { nopart: "y" } }));
    expect(warnings.some((w) => w.includes('label "nope"'))).toBe(true);
    expect(warnings.some((w) => w.includes('part "nopart"'))).toBe(true);
  });
});

describe("classes, style, state attributes", () => {
  it("classNames go on the named parts, className and style on the root, data-state on parts", () => {
    const el = host();
    Steps.mount(el, { data: data(), classNames: { root: "r", step: "my-step", title: "my-title" }, className: "c", style: { color: "red" } });
    const root = el.firstElementChild as HTMLElement;
    expect(root.classList.contains("r")).toBe(true);
    expect(root.classList.contains("c")).toBe(true);
    expect(root.style.color).toBe("red");
    expect(el.querySelector(".aui-steps__title")!.classList.contains("my-title")).toBe(true);
    expect(el.querySelectorAll(".aui-steps__step.my-step")).toHaveLength(2);
    expect(el.querySelector('.my-step[data-state="done"]')).not.toBeNull();
    expect(root.getAttribute("data-state")).toBe("ready");
  });

  it("a string style is applied through the CSSOM", () => {
    const el = host();
    Steps.mount(el, { data: data(), style: "margin-top: 4px; --aui-primary: #7c3aed" });
    const root = el.firstElementChild as HTMLElement;
    expect(root.style.marginTop).toBe("4px");
    expect(root.style.getPropertyValue("--aui-primary")).toBe("#7c3aed");
  });
});

describe("locale and dir", () => {
  it("default: nearest [lang] and [dir], crossing a shadow root; props win", () => {
    const outer = host();
    outer.setAttribute("lang", "he-IL");
    outer.setAttribute("dir", "rtl");
    const shadowHost = document.createElement("div");
    outer.append(shadowHost);
    const shadow = shadowHost.attachShadow({ mode: "open" });
    const el = document.createElement("div");
    shadow.append(el);
    Steps.mount(el, { data: data() });
    const ctx = renders.mock.calls.at(-1)![0];
    expect(ctx.locale).toBe("he-IL");
    expect(ctx.dir).toBe("rtl");
    Steps.mount(host(), { data: data(), locale: "fr-FR", dir: "ltr" });
    const ctx2 = renders.mock.calls.at(-1)![0];
    expect(ctx2.locale).toBe("fr-FR");
    expect(ctx2.dir).toBe("ltr");
  });

  it("with no [lang] anywhere: navigator.language", () => {
    Steps.mount(host(), { data: data() });
    expect(renders.mock.calls.at(-1)![0].locale).toBe(navigator.language);
  });

  it("explicit dir and locale are set on the root", () => {
    const el = host();
    Steps.mount(el, { data: data(), dir: "rtl", locale: "he-IL" });
    const root = el.firstElementChild as HTMLElement;
    expect(root.getAttribute("dir")).toBe("rtl");
    expect(root.getAttribute("lang")).toBe("he-IL");
  });
});

describe("size", () => {
  it("auto: a card is full from 640px, with 40px hysteresis", () => {
    expect(SIZE).toEqual({ card: 640, canvas: 520, hysteresis: 40 });
    expect(nextSize(undefined, 412)).toBe("compact"); // a chat
    expect(nextSize(undefined, 552)).toBe("compact"); // the widest chat column
    expect(nextSize(undefined, 639)).toBe("compact");
    expect(nextSize(undefined, 640)).toBe("full");
    expect(nextSize("full", 630)).toBe("full");
    expect(nextSize("full", 619)).toBe("compact");
    expect(nextSize("compact", 650)).toBe("compact");
    expect(nextSize("compact", 660)).toBe("full");
  });

  it("auto: a canvas, which stands beside the chat, is full from 520px", () => {
    expect(nextSize(undefined, 519, SIZE.canvas)).toBe("compact");
    expect(nextSize(undefined, 520, SIZE.canvas)).toBe("full");
  });

  it("a size the app sets goes to ctx and data-size", () => {
    const el = host();
    Steps.mount(el, { data: data(), size: "compact" });
    expect((el.firstElementChild as HTMLElement).getAttribute("data-size")).toBe("compact");
    expect(renders.mock.calls.at(-1)![0].size).toBe("compact");
  });

  it("without a layout (hidden, or no layout engine) it is full", () => {
    const el = host();
    Steps.mount(el, { data: data() });
    expect((el.firstElementChild as HTMLElement).getAttribute("data-size")).toBe("full");
  });
});

describe("theme prop", () => {
  it("the component's theme wins over the nearest scope; the scope wins over :root", () => {
    applyTheme(document.documentElement, { primary: "#111111" });
    const scope = host();
    applyTheme(scope, { primary: "#222222" });
    const el = document.createElement("div");
    scope.append(el);
    Steps.mount(el, { data: data(), theme: { primary: "#333333" } });
    expect((el.firstElementChild as HTMLElement).style.getPropertyValue("--aui-primary")).toBe("#333333");
  });
});

describe("states", () => {
  it("loading: role=status, aria-busy and the loading label; data-state=loading", () => {
    const el = host();
    Steps.mount(el, { data: data(), state: "loading", labels: { loading: "Loading steps…" } });
    const root = el.firstElementChild as HTMLElement;
    expect(root.getAttribute("data-state")).toBe("loading");
    const status = el.querySelector('[role="status"]')!;
    expect(status.getAttribute("aria-busy")).toBe("true");
    expect(status.textContent).toContain("Loading steps…");
  });

  it("empty with title, text and an action", () => {
    const el = host();
    const onClick = vi.fn();
    Steps.mount(el, { state: { kind: "empty", title: "No steps", text: "Add one", action: { label: "Add step", onClick } } });
    expect((el.firstElementChild as HTMLElement).getAttribute("data-state")).toBe("empty");
    expect(el.textContent).toContain("No steps");
    expect(el.textContent).toContain("Add one");
    click([...el.querySelectorAll("button")].find((b) => b.textContent === "Add step"));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("error with title, text, details and retry: one click calls retry once and onRetry once", async () => {
    const el = host();
    const retry = vi.fn();
    const onRetry = vi.fn();
    Steps.mount(el, { onRetry, state: { kind: "error", title: "Couldn't load steps", text: "The server said no.", details: "HTTP 503 req-1", retry } });
    expect(el.querySelector('[role="alert"]')).not.toBeNull();
    expect(el.textContent).toContain("Couldn't load steps");
    expect(el.textContent).toContain("The server said no.");
    expect(el.querySelector("details pre")!.textContent).toBe("HTTP 503 req-1");
    const btn = [...el.querySelectorAll("button")].find((b) => b.textContent!.includes("Try again"))!;
    click(btn);
    click(btn); // second click while busy is ignored
    await tick();
    expect(retry).toHaveBeenCalledTimes(1);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

describe("bad data never throws", () => {
  it("dev warning with the component and the JSON path", async () => {
    const el = host();
    const bad = { title: "x", steps: [{ id: "a", title: "A", done: false }, { id: "b", done: "no" }] };
    const warnings = await captureWarnings(() => Steps.mount(el, { data: bad as never }));
    expect(warnings.some((w) => w.includes("Steps: data.steps[1].title is missing"))).toBe(true);
    expect(warnings.some((w) => w.includes("Steps: data.steps[1].done should be a boolean, got string"))).toBe(true);
  });

  it("no warnings in production", async () => {
    process.env.NODE_ENV = "production";
    try {
      const warnings = await captureWarnings(() => Steps.mount(host(), { data: { title: 1 } as never, defaultData: data() }));
      expect(warnings).toEqual([]);
    } finally {
      process.env.NODE_ENV = "development";
    }
  });

  it("a render that throws is caught: the root shows the error state, nothing escapes", async () => {
    const Broken = defineComponent({ ...Steps.def, name: "Broken", tag: "aui-broken", render() { throw new Error("boom"); } });
    const el = host();
    await captureWarnings(() => expect(() => Broken.mount(el, {})).not.toThrow());
    expect((el.firstElementChild as HTMLElement).getAttribute("data-state")).toBe("error");
  });
});
