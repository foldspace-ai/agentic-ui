import { fixtures } from "../../src/components/comparison/fixtures.ts";
import type { ComparisonProps } from "../../src/components/comparison/types.ts";
import type { Example } from "./types.ts";

export const examples: Example<ComparisonProps>[] = [
  {
    id: "plans",
    title: "Which plan is right for us?",
    when: "The agent shows the plans side by side and says which one fits and why. The user chooses right there, and the agent waits for it.",
    ask: "Which plan is right for us?",
    say: "Here they are side by side, with the one I'd take.",
    tryIt: "Press Choose under a plan, or Keep my current plan, to see what your app gets.",
    props: { data: fixtures.default },
  },
  {
    id: "quotes",
    title: "Two offers, nothing to press",
    when: "The user wants to understand, not decide yet. The better value in each row stands out, and what is the same is kept quiet.",
    ask: "Compare the two freight quotes for T-4821",
    say: "Both reach Rotterdam. Acme costs more and is two days faster.",
    props: { data: fixtures.quotes },
  },
  {
    id: "laptops",
    title: "Only what is different",
    when: "Long lists are mostly the same. Start with the rows that differ; the user can show the others.",
    ask: "Which laptop should the new starters get?",
    say: "These are the ones in your catalog. I only show what differs.",
    tryIt: "Press Open the catalog to see what your app gets.",
    props: {
      data: {
        title: "Laptops for the new starters",
        subtitle: "From your company catalog",
        icon: "list",
        items: [
          { id: "light", name: "Light 13", price: "$1,150" },
          { id: "pro", name: "Pro 14", price: "$1,890" },
          { id: "max", name: "Pro 16", price: "$2,480" },
        ],
        rows: [
          { label: "Weight", values: { light: 1.2, pro: 1.6, max: 2.1 }, format: { digits: 1 }, unit: "kg", better: "lower" },
          { label: "Memory", values: { light: 16, pro: 32, max: 32 }, unit: "GB", better: "higher" },
          { label: "Battery", values: { light: 14, pro: 17, max: 19 }, unit: "h", better: "higher" },
          { label: "In stock", values: { light: true, pro: true, max: false } },
          { label: "Warranty", values: { light: "3 years", pro: "3 years", max: "3 years" } },
          { label: "Docking station", values: { light: true, pro: true, max: true } },
        ],
        onlyDifferences: true,
        link: { label: "Open the catalog", href: "/catalog/laptops" },
      },
    },
  },
  {
    id: "answered",
    title: "Already answered",
    when: "The user opens yesterday's chat again. Pass the answer your app saved, and one line says what was chosen.",
    ask: "What did we choose yesterday?",
    say: "You already picked a plan.",
    props: { data: fixtures.default, answer: { chosen: "team", label: "Team" } },
  },
];
