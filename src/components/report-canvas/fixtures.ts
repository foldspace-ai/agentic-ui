import type { ReportCanvasData } from "./types.ts";

export const fixtures: Record<"default" | "bars", ReportCanvasData> = {
  default: {
    canvasTitle: "Revenue report: October 2026",
    eyebrow: "Monthly report",
    title: "Revenue, October 2026",
    summary: "MRR grew 6.2% to $482,300 and beat target for the fourth month in a row. Churn is the one number moving the wrong way.",
    period: "Oct 1 to Oct 31, 2026",
    updated: "8 min ago",
    kpis: [
      { label: "MRR", value: 482300, format: { style: "currency" }, delta: { value: 6.2, vs: "vs Sep" }, trend: [402, 411, 418, 431, 440, 452, 454, 482] },
      { label: "New customers", value: 128, delta: { value: 14, vs: "vs Sep" }, trend: [88, 97, 92, 104, 101, 110, 112, 128] },
      { label: "Net revenue retention", value: 108.4, format: { style: "percent" }, delta: { value: 1.1, vs: "vs Sep" }, trend: [104, 105, 105, 106, 107, 107, 107.2, 108.4] },
      { label: "Churned MRR", value: 9850, format: { style: "currency" }, delta: { value: 18, good: false, vs: "vs Sep" }, trend: [6.1, 6.4, 6.2, 7, 7.4, 8.1, 8.3, 9.85] },
    ],
    chart: {
      type: "line",
      title: "Monthly recurring revenue",
      labels: ["Nov", "Dec", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct"],
      series: [
        { name: "MRR", values: [361000, 368500, 377200, 381900, 392400, 402100, 411300, 418600, 431200, 440900, 454100, 482300] },
        { name: "Target", values: [360000, 370000, 380000, 390000, 400000, 410000, 420000, 430000, 438000, 446000, 452000, 460000], compare: true },
      ],
      format: { style: "currency" },
    },
    table: {
      title: "MRR by region",
      rowLabel: "Region",
      columns: [
        { label: "Customers" },
        { label: "MRR", format: { style: "currency" }, bar: true },
        { label: "Change", delta: true },
      ],
      rows: [
        { label: "North America", values: [1612, 228400, 5.8] },
        { label: "Western Europe", values: [902, 121900, 7.1] },
        { label: "UK and Ireland", values: [388, 54300, 3.9] },
        { label: "Asia Pacific", values: [344, 41700, 16.4] },
        { label: "Nordics", values: [161, 22600, 2.2] },
        { label: "Latin America", values: [128, 13400, -1.5] },
      ],
      limit: 5,
    },
    insights: [
      { tone: "positive", title: "Enterprise upgrades drove most of the growth", detail: "Nine enterprise accounts upgraded and added $18,400 MRR, 65% of this month's net new." },
      { tone: "negative", title: "Churn rose for the third month in a row", detail: "Churned MRR is up 18% vs September, mostly Starter accounts in their first 90 days." },
      { tone: "neutral", title: "Asia Pacific is now your fourth-largest region", detail: "It passed the Nordics after three new annual contracts." },
    ],
    link: { label: "Open in app", href: "/reports/revenue?month=2026-10" },
  },
  bars: {
    title: "Sign-ups, last 8 weeks",
    period: "Sep 7 to Nov 1, 2026",
    updated: "just now",
    kpis: [
      { label: "Sign-ups", value: 2140, delta: { value: 9.4, vs: "vs prior 8 weeks" } },
      { label: "Activated", value: 46.2, format: { style: "percent" }, delta: { value: -1.8, vs: "vs prior 8 weeks" } },
    ],
    chart: {
      type: "bar",
      title: "Sign-ups per week",
      labels: ["W37", "W38", "W39", "W40", "W41", "W42", "W43", "W44"],
      series: [
        { name: "This year", values: [212, 238, 251, 246, 268, 281, 302, 342] },
        { name: "Last year", values: [190, 201, 214, 222, 219, 240, 251, 262], compare: true },
      ],
    },
    insights: [
      { tone: "positive", title: "Week 44 was your best week this year" },
      { tone: "negative", title: "Fewer new users finish setup on day one" },
    ],
  },
};
