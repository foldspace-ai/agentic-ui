// The React fixture app for OnboardingCanvas and Confirm (bundled against React 18 and React 19), StrictMode on.
// Imports the built package, like an app.
import * as React from "react";
import { createRoot } from "react-dom/client";
import { Confirm, OnboardingCanvas, ThemeProvider } from "../../../dist/react.js";
import { fixtures as confirm } from "../../../src/components/confirm/fixtures.ts";
import { fixtures as onboarding } from "../../../src/components/onboarding-canvas/fixtures.ts";

const w = window as unknown as Record<string, unknown>;
const logs: string[] = [];
const steps: unknown[] = [];
const submits: unknown[] = [];
const changes: string[] = [];
for (const level of ["error", "warn"] as const) {
  const original = console[level];
  console[level] = (...args: unknown[]) => { logs.push(`${level}: ${args.map(String).join(" ")}`); original(...args); };
}
const e = React.createElement;

function Guide() {
  // Controlled: the app owns the steps; a tick comes back through onDataChange.
  const [data, setData] = React.useState({ ...onboarding.default, current: "project" });
  return e(OnboardingCanvas, {
    data, size: "full",
    onDataChange: (d: { data: typeof data; reason: string }) => { changes.push(d.reason); setData(d.data); },
    onStepClick: (d: unknown): false => { steps.push(d); return false; },
  });
}

const app = (show: boolean) => e(React.StrictMode, null, show && e(ThemeProvider, { theme: { motion: "none" } },
  e(Guide),
  e(Confirm, { data: confirm.default, locale: "en-US", onSubmit: (r: unknown) => new Promise<void>((done) => { submits.push(r); setTimeout(done, 50); }) })));
const container = document.getElementById("app")!;
const root = createRoot(container);
root.render(app(true));
Object.assign(w, {
  reactVersion: React.version, logs, steps, submits, changes,
  hide: () => root.render(app(false)),
  unmount: () => root.unmount(),
});
