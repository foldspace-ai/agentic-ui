// The React fixture app (bundled twice: against React 18 and React 19). Imports the built package, like an app.
import * as React from "react";
import { createRoot } from "react-dom/client";
import { KpiTiles, ThemeProvider } from "../../../dist/react.js";
import { fixtures } from "../../../src/components/kpi-tiles/fixtures.ts";

const w = window as unknown as Record<string, unknown>;
const logs: string[] = [];
const clicks: unknown[] = [];
let readies = 0;
for (const level of ["error", "warn"] as const) {
  const original = console[level];
  console[level] = (...args: unknown[]) => { logs.push(`${level}: ${args.map(String).join(" ")}`); original(...args); };
}
const e = React.createElement;
const app = (show: boolean) => e(React.StrictMode, null, show && e(ThemeProvider, { theme: { motion: "none" } },
  e(KpiTiles, { data: fixtures.default, locale: "en-US", onReady: () => { readies++; }, onLinkClick: (d: { href: string }): false => { clicks.push(d); return false; } })));
const container = document.getElementById("app")!;
const root = createRoot(container);
root.render(app(true));
Object.assign(w, {
  reactVersion: React.version, logs, clicks,
  readies: () => readies,
  hide: () => root.render(app(false)),
  unmount: () => root.unmount(),
});
