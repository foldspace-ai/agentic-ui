import type { ChartData } from "./types.ts";
export const fixtures: Record<"default" | "stacked" | "donut", ChartData> = {
  default: {
    type: "line",
    title: "Revenue by month",
    subtitle: "Jan to Nov 2026 · all plans",
    labels: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov"],
    series: [
      { name: "2026", values: [118400, 124900, 131200, 128700, 139500, 146800, 152300, 149900, 161700, 172400, 184200] },
      { name: "2025", values: [96200, 99800, 104500, 108100, 111900, 115300, 118700, 121400, 126900, 131800, 138600], compare: true },
    ],
    format: { style: "currency" },
    headline: { value: 184200, label: "Revenue in November", delta: 32.9, vs: "vs Nov 2025" },
    footnote: "Excludes refunds",
    link: { label: "Open report", href: "/reports/revenue?by=month" },
  },
  stacked: {
    type: "bar",
    stacked: true,
    title: "Signups by channel",
    subtitle: "Last 8 weeks",
    labels: ["Sep 29", "Oct 6", "Oct 13", "Oct 20", "Oct 27", "Nov 3", "Nov 10", "Nov 17"],
    series: [
      { name: "Organic", values: [412, 438, 451, 470, 462, 495, 521, 548] },
      { name: "Paid", values: [210, 236, 198, 254, 281, 266, 302, 318] },
      { name: "Referral", values: [88, 94, 101, 97, 112, 126, 131, 149] },
      { name: "Last year", values: [610, 640, 655, 690, 705, 720, 760, 790], compare: true },
    ],
    headline: { value: 1015, label: "Signups, week of Nov 17", delta: 6.4, vs: "vs the week before" },
  },
  donut: {
    type: "donut",
    title: "Accounts by plan",
    subtitle: "Paying accounts · November",
    labels: ["Pro", "Business", "Starter", "Enterprise", "Legacy"],
    series: [{ name: "Accounts", values: [1046, 684, 438, 312, 96] }],
    headline: { label: "Paying accounts", delta: 4.8, vs: "vs October" },
    link: { label: "Open accounts", href: "/accounts?status=paying" },
  },
};
