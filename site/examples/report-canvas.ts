import { fixtures } from "../../src/components/report-canvas/fixtures.ts";
import type { ReportCanvasProps } from "../../src/components/report-canvas/types.ts";
import type { Example } from "./types.ts";

export const examples: Example<ReportCanvasProps>[] = [
  {
    id: "monthly",
    title: "The month in one page",
    when: "Someone asks how October went. The answer comes first, then the numbers, the trend, the regions, and what to look at.",
    ask: "How did October go?",
    say: "A good month, with one thing to watch.",
    tryIt: "Press Open in app to see what your app gets.",
    props: { data: fixtures.default },
  },
  {
    id: "signups",
    title: "Only what the question needs",
    when: "Two numbers and one chart are enough here, so there is no table. The chart, the table and the findings are all optional.",
    ask: "How are sign-ups going?",
    say: "Here are the last 8 weeks on one page.",
    props: { data: fixtures.bars },
  },
  {
    id: "support",
    title: "Numbers where less is better",
    when: "Waiting time went down, and that is good news. Each number and each column says which way is good.",
    ask: "Give me the support report for this week",
    say: "Replies are faster. Only billing got slower.",
    tryIt: "Press Open support report to see what your app gets.",
    props: {
      data: {
        canvasTitle: "Support report: week 47",
        eyebrow: "Weekly report",
        title: "Support, week 47",
        summary: "Customers waited 22 minutes for a first reply, the shortest this quarter. Billing is the only topic that got slower.",
        period: "Nov 16 to Nov 22, 2026",
        updated: "just now",
        kpis: [
          { label: "New tickets", value: 318, delta: { value: 4.6, good: false, vs: "vs last week" } },
          { label: "First reply (min)", value: 22, delta: { value: -18.5, good: true, vs: "vs last week" } },
          { label: "Happy customers", value: 94, format: { style: "percent" }, delta: { value: 2.1, vs: "vs last week" } },
        ],
        chart: {
          type: "bar",
          title: "Tickets per day",
          labels: ["Mon", "Tue", "Wed", "Thu", "Fri"],
          series: [
            { name: "New", values: [74, 68, 61, 59, 56] },
            { name: "Solved", values: [62, 70, 66, 63, 60] },
          ],
        },
        table: {
          title: "By topic",
          rowLabel: "Topic",
          columns: [{ label: "Tickets", bar: true }, { label: "First reply (min)" }, { label: "Change", delta: true, upIsGood: false }],
          rows: [
            { label: "Exports", values: [96, 18, -24] },
            { label: "Billing", values: [81, 34, 12.5] },
            { label: "Sign-in", values: [74, 15, -20.1] },
            { label: "Everything else", values: [67, 21, -9.4] },
          ],
        },
        insights: [
          { tone: "positive", title: "Exports are quick again", detail: "Large exports now run in the background, and complaints about them stopped on Wednesday." },
          { tone: "negative", title: "Billing questions wait longer", detail: "Two people were out, and the month's invoices went out on Tuesday." },
        ],
        link: { label: "Open support report", href: "/reports/support?week=47" },
      },
    },
  },
];
