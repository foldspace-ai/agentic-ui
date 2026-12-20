// The primitives gallery and every component in every state, for keyboard / axe / touch checks and the screenshot sheet.
// ?mode=light|dark  ?dir=rtl  ?only=kpi|primitives|confirm|onboarding
import { KpiTiles } from "../../../src/components/kpi-tiles/index.ts";
import { Confirm } from "../../../src/components/confirm/index.ts";
import { fixtures as confirmFixtures } from "../../../src/components/confirm/fixtures.ts";
import { OnboardingCanvas, type OnboardingCanvasProps } from "../../../src/components/onboarding-canvas/index.ts";
import type { Component } from "../../../src/core/types.ts";
import { fixtures as onboardingFixtures } from "../../../src/components/onboarding-canvas/fixtures.ts";
import { fixtures } from "../../../src/components/kpi-tiles/fixtures.ts";
import { applyTheme } from "../../../src/core/theme.ts";
import { h } from "../../../src/core/dom.ts";
import * as P from "../../../src/primitives/index.ts";

const q = new URLSearchParams(location.search);
const mode = (q.get("mode") ?? "light") as "light" | "dark";
const dir = q.get("dir") === "rtl" ? "rtl" : "ltr";
document.documentElement.dir = dir;
document.documentElement.lang = dir === "rtl" ? "he-IL" : "en-US";
applyTheme(document.documentElement, { mode, motion: "none" });
const only = q.get("only");
const app = document.getElementById("app")!;
const section = (id: string, title: string, ...kids: Node[]) => {
  const s = h("section", { id, class: "demo" }, h("h2", {}, title), ...kids);
  app.append(s);
  return s;
};

const show = (name: string) => !only || only === name;

if (show("kpi")) {
  const kpi = (id: string, props: object) => {
    const box = h("div", { id });
    section(`kpi-${id}`, `KpiTiles: ${id}`, box);
    KpiTiles.mount(box, { data: fixtures.default, ...props });
  };
  kpi("ready", {});
  kpi("loading", { state: "loading" });
  kpi("empty", { state: { kind: "empty", title: "No deals yet", text: "Add a deal to see numbers.", icon: "briefcase", action: { label: "Add deal", onClick() {} } } });
  kpi("error", { state: { kind: "error", title: "Couldn't load the pipeline", text: "The CRM didn't answer.", details: "503 · request 8f2", retry() {} } });
}

if (show("confirm")) {
  const confirm = (id: string, props: object) => {
    const box = h("div", { id: `confirm-${id}` });
    section(`confirm-${id}-demo`, `Confirm: ${id}`, box);
    Confirm.mount(box, { data: confirmFixtures.default, onSubmit: () => new Promise<void>(() => {}), ...props });
  };
  confirm("ready", {});
  confirm("destructive", { data: confirmFixtures.destructive });
  confirm("loading", { state: "loading" });
  confirm("empty", { state: { kind: "empty", title: "Nothing to change", text: "The plan already has 25 seats.", icon: "check", action: { label: "Open billing", onClick() {} } } });
  confirm("error", { data: { title: "Change seats", summary: "" }, state: { kind: "error", title: "Couldn't preview the change", text: "Billing didn't answer. Your plan is unchanged.", details: "502 · request 77", retry() {} } });
}

if (show("onboarding")) {
  const guide = (id: string, props: object, C: Component<OnboardingCanvasProps> = OnboardingCanvas) => {
    const box = h("div", { id: `onboarding-${id}` });
    section(`onboarding-${id}-demo`, `OnboardingCanvas: ${id}`, box);
    C.mount(box, { data: onboardingFixtures.default, onStepClick: () => false, ...props });
  };
  guide("ready", {});
  guide("project", { data: undefined, defaultData: { ...onboardingFixtures.default, current: "project" } });
  guide("finished", { data: { ...onboardingFixtures.default, steps: onboardingFixtures.default.steps.map((s) => ({ ...s, done: true })), current: null } });
  guide("loading", { state: "loading", data: { title: "Set up your workspace" } });
  guide("empty", { state: { kind: "empty", icon: "check", title: "Nothing to set up", text: "Your admin already set up this workspace.", action: { label: "Close guide", onClick() {} } } });
  guide("error", { state: { kind: "error", title: "Couldn't load your setup steps", text: "Nothing changed.", details: "500 · request 9", retry() {} } });
  guide("card", {}, OnboardingCanvas.Card);
}

if (show("primitives")) {
  // Every primitive inside one .aui root, as a component would use them.
  const root = h("div", { class: "aui", id: "primitives" });
  const card = P.Card({ icon: "sparkle", title: "Primitives", subtitle: "Every building block", body: h("div", { class: "grid" },
    h("div", { class: "row" },
      P.Button({ label: "Primary", variant: "primary", icon: "check" }),
      P.Button({ label: "Ghost", variant: "ghost" }),
      P.Button({ label: "Danger", variant: "danger" }),
      P.Button({ label: "Link", variant: "link", iconEnd: "chevron" }),
      P.Button({ label: "Busy", variant: "primary", busy: true }),
      P.IconButton({ icon: "pencil", label: "Edit" }),
      P.IconButton({ icon: "star", label: "Favorite", pressed: true })),
    P.TextField({ label: "Company", value: "Acme", hint: "As it appears on invoices" }),
    P.TextField({ label: "Email", type: "email", value: "not-an-email", error: "Enter a valid email" }),
    P.Textarea({ label: "Notes", value: "Two seats for now." }),
    P.Select({ label: "Plan", value: "pro", options: [{ value: "free", label: "Free" }, { value: "pro", label: "Pro" }, { value: "team", label: "Team" }] }),
    P.Toggle({ label: "Email me a weekly summary", hint: "Every Monday", checked: true }),
    P.Checkbox({ label: "I agree to the terms", checked: true }),
    h("div", { class: "row" }, P.Badge({ label: "Active", tone: "success" }), P.Badge({ label: "At risk", tone: "warning" }), P.Badge({ label: "Churned", tone: "error" }), P.Badge({ label: "Agent", tone: "primary" }), P.Badge({ label: "Draft" })),
    h("div", { class: "row" }, P.Chip({ label: "This week", selected: true }), P.Chip({ label: "This month" }), P.Chip({ label: "Owner: me", icon: "user" })),
    h("div", { class: "row" }, P.Avatar({ name: "Dana Ortiz" }), P.Avatar({ name: "Lee Park", shape: "square", size: 40 }), P.Icon("calendar", 20, "Calendar"), P.Spinner({ label: "Loading" })),
    P.ProgressBar({ value: 60, label: "Upload", valueText: "60%" }),
    P.ProgressBar({ value: 2, max: 5, segments: 5, label: "Setup", valueText: "2 of 5 done" }),
    P.Sparkline([3, 5, 4, 8, 7, 9], { label: "Signups trend" }),
    P.Skeleton.lines(2),
    P.EmptyState({ title: "No invoices", text: "Nothing is overdue.", action: { label: "Create invoice", onClick() {} } }),
    P.ErrorState({ title: "Couldn't save", text: "The server said no.", details: "500", retry() {} })) });
  root.append(card);
  section("prims", "Primitives", root);
}
(window as unknown as { ready: boolean }).ready = true;
