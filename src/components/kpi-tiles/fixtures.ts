import type { KpiTilesData } from "./types.ts";
export const fixtures: Record<"default", KpiTilesData> = {
  default: {
    title: "Pipeline this quarter",
    subtitle: "Q4 · updated 2 min ago",
    metrics: [
      { label: "Open pipeline", value: 1284000, format: { style: "currency" }, delta: { value: 12.4, vs: "vs Q3" }, trend: [40, 42, 41, 47, 52, 50, 58, 61, 66] },
      { label: "Win rate", value: 31.5, format: { style: "percent" }, delta: { value: -2.1, vs: "vs Q3" }, trend: [36, 35, 35, 34, 33, 34, 32, 31, 31.5] },
      { label: "Deals closing", value: 23, delta: { value: 0, vs: "same as Q3" }, trend: [20, 22, 21, 23, 22, 23, 24, 23, 23] },
      { label: "Avg. cycle (days)", value: 38, delta: { value: -8.2, good: true, vs: "faster" }, trend: [46, 45, 44, 43, 41, 40, 40, 39, 38] },
    ],
    footnote: "Owner: you · 4 teams",
    link: { label: "Open report", href: "/reports/pipeline" },
  },
};
