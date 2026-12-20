import { fixtures } from "../../src/components/chart/fixtures.ts";
import type { ChartProps } from "../../src/components/chart/types.ts";
import type { Example } from "./types.ts";

export const examples: Example<ChartProps>[] = [
  {
    id: "revenue",
    title: "This year against last year",
    when: "Someone asks how revenue is doing. The line is this year, the dashed one is last year, and the number above says where it stands now.",
    ask: "How is revenue doing this year?",
    say: "It's growing, and it's ahead of last year every month.",
    tryIt: "Press Open report to see what your app gets.",
    props: { data: fixtures.default },
  },
  {
    id: "signups",
    title: "Where signups come from",
    when: "A total and what it is made of, week by week. Each bar is one week, split by channel, with last year's total behind it.",
    ask: "Where do our signups come from?",
    say: "Here are the last 8 weeks, by channel.",
    props: { data: fixtures.stacked },
  },
  {
    id: "plans",
    title: "How the plans split",
    when: "Parts of one whole, up to five of them. With more, the small ones are added up as Other.",
    ask: "How many accounts are on each plan?",
    say: "This is the split in November.",
    tryIt: "Press Open accounts to see what your app gets.",
    props: { data: fixtures.donut },
  },
  {
    id: "costs",
    title: "When up is bad",
    when: "Costs went up. Say so with good: false, and the change is red instead of green.",
    ask: "How much more do we pay for the cloud?",
    say: "14.4% more than in October. Servers are most of it.",
    props: {
      data: {
        type: "bar",
        title: "Cloud costs by month",
        subtitle: "Jun to Nov 2026 · all projects",
        labels: ["Jun", "Jul", "Aug", "Sep", "Oct", "Nov"],
        series: [
          { name: "Servers", values: [8200, 8450, 8600, 9100, 9350, 10900] },
          { name: "Storage", values: [2100, 2180, 2260, 2400, 2520, 2680] },
        ],
        format: { style: "currency" },
        headline: { value: 13580, label: "Costs in November", delta: 14.4, good: false, vs: "vs October" },
        footnote: "Before credits",
      },
    },
  },
];
