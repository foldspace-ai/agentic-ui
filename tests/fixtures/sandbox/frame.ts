// Inside the sandboxed frame: mounts the component named by ?c= with its fixture and posts each main-action callback.
import { Confirm, KpiTiles, OnboardingCanvas } from "../../../src/index.ts";
import { fixtures as kpi } from "../../../src/components/kpi-tiles/fixtures.ts";
import { fixtures as confirm } from "../../../src/components/confirm/fixtures.ts";
import { fixtures as onboarding } from "../../../src/components/onboarding-canvas/fixtures.ts";

const c = new URLSearchParams(location.search).get("c");
const root = document.getElementById("root")!;
const post = (name: string) => parent.postMessage({ t: "event", name }, "*");
const still = { theme: { motion: "none" as const } };
const guide = { ...onboarding.default, current: "project" }; // a step the user marks done

if (c === "kpi") KpiTiles.mount(root, { data: kpi.default, ...still, onLinkClick: () => { post("linkClick"); return false; } });
else if (c === "confirm") Confirm.mount(root, { data: confirm.default, ...still, onSubmit: () => post("submit"), onCancel: () => post("cancel") });
else if (c === "confirm-destructive") Confirm.mount(root, { data: confirm.destructive, ...still, onSubmit: () => post("submit") });
else if (c === "confirm-retry") {
  // The app's own work: onSubmit fails once, then takes a moment; onCancel takes a moment.
  let tries = 0;
  const later = (name: string) => new Promise<void>((r) => setTimeout(() => { post(name); r(); }, 150));
  Confirm.mount(root, {
    data: confirm.default, ...still,
    onSubmit: () => { post("submit"); return ++tries === 1 ? Promise.reject(new Error("Card declined")) : later("submitted"); },
    onCancel: () => { post("cancel"); return later("cancelled"); },
  });
} else if (c === "onboarding") {
  const handle = OnboardingCanvas.mount(root, { data: guide, ...still, onDataChange: ({ data }) => { post("dataChange"); handle.update({ data }); } });
  // The page (an agent's host) renames a step: new data while the user reads another one.
  addEventListener("message", (e) => {
    if (e.data?.t !== "rename") return;
    const d = handle.props.data!;
    handle.update({ data: { ...d, steps: d.steps.map((s) => (s.id === e.data.id ? { ...s, title: e.data.title } : s)) } });
  });
}
else if (c === "onboarding-card") OnboardingCanvas.Card.mount(root, { data: guide, ...still, onOpen: () => post("open") });
parent.postMessage({ t: "rendered" }, "*");
