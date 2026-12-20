import { fixtures } from "../../src/components/kpi-tiles/fixtures.ts";
import type { KpiTilesProps } from "../../src/components/kpi-tiles/types.ts";
import type { Example } from "./types.ts";

export const examples: Example<KpiTilesProps>[] = [
  {
    id: "pipeline",
    title: "How is the quarter going?",
    when: "Someone asks how sales are doing: the four numbers that answer it, each against last quarter, with a link to the full report.",
    ask: "How is the quarter going?",
    say: "The pipeline is growing, but you win a little less.",
    tryIt: "Press Open report to see what your app gets.",
    props: { data: fixtures.default },
  },
  {
    id: "support",
    title: "Numbers where less is better",
    when: "Open tickets or waiting time going up is bad news. Say so with good: false, and the change is red instead of green.",
    ask: "How is support doing today?",
    say: "Here's today next to last Tuesday.",
    props: {
      data: {
        title: "Support today",
        subtitle: "Compared with last Tuesday",
        icon: "message",
        metrics: [
          { label: "Open tickets", value: 48, delta: { value: 14.3, good: false, vs: "vs last week" }, trend: [35, 38, 36, 40, 42, 45, 48] },
          { label: "First reply (min)", value: 22, delta: { value: -18.5, good: true, vs: "faster" }, trend: [31, 30, 27, 28, 25, 24, 22] },
          { label: "Solved today", value: 63, delta: { value: 8.6, vs: "vs last week" }, trend: [52, 55, 58, 54, 60, 61, 63] },
        ],
      },
    },
  },
  {
    id: "plan-usage",
    title: "Two numbers, as text",
    when: "The answer is how much of the plan is used. A value can be a text, shown as you write it, and the change and the trend are optional.",
    ask: "How much of our plan is left?",
    say: "This is what you've used so far.",
    props: {
      data: {
        title: "What your plan has left",
        subtitle: "Team plan · renews Dec 1",
        icon: "users",
        metrics: [
          { label: "Seats", value: "20 of 25" },
          { label: "Storage", value: "148 of 200 GB" },
        ],
      },
    },
  },
  {
    id: "german",
    title: "In the user's language",
    when: "Your data is in the user's language; locale writes the numbers and the money the way they read them.",
    ask: "Wie war der Umsatz im Oktober?",
    say: "Hier sind die wichtigsten Zahlen.",
    props: {
      locale: "de-DE",
      data: {
        title: "Umsatz im Oktober",
        subtitle: "Alle Teams",
        metrics: [
          { label: "Umsatz", value: 284500, format: { style: "currency", currency: "EUR" }, delta: { value: 6.2, vs: "ggü. September" }, trend: [231, 240, 238, 251, 262, 268, 284] },
          { label: "Neue Kunden", value: 1240, delta: { value: 3.8, vs: "ggü. September" }, trend: [1090, 1120, 1105, 1160, 1195, 1240] },
          { label: "Abschlussquote", value: 31.5, format: { style: "percent" }, delta: { value: -1.4, vs: "ggü. September" }, trend: [34, 33, 33, 32, 32, 31.5] },
        ],
      },
    },
  },
];
