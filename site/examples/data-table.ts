import { fixtures } from "../../src/components/data-table/fixtures.ts";
import type { DataTableProps } from "../../src/components/data-table/types.ts";
import type { Example } from "./types.ts";

export const examples: Example<DataTableProps>[] = [
  {
    id: "invoices",
    title: "Unpaid invoices",
    when: "Who owes us money? All 23 rows are in the card: the user sorts them and turns the pages without asking the agent again.",
    ask: "Who still owes us money?",
    say: "23 invoices are open. The table has all of them.",
    props: { data: fixtures.default },
  },
  {
    id: "campaigns",
    title: "Compare by numbers",
    when: "A few things measured the same way. The best one is on top, and one press on a header sorts by another number.",
    ask: "Which campaign worked best this quarter?",
    say: "Search ads brought the most leads. Sort by any other number.",
    tryIt: "Press Open campaigns to see what your app gets.",
    props: {
      data: {
        title: "Campaigns this quarter",
        subtitle: "Oct 1 to Nov 23 · 6 campaigns",
        icon: "bars",
        columns: [
          { id: "name", label: "Campaign" },
          { id: "leads", label: "Leads", type: "number" },
          { id: "cost", label: "Cost per lead", type: "currency", format: { style: "currency", digits: 2 } },
          { id: "won", label: "Won", type: "number", format: { style: "percent" } },
        ],
        rows: [
          { name: "Autumn webinar", leads: 412, cost: 18.4, won: 9.2 },
          { name: "Search ads", leads: 655, cost: 41.75, won: 6.1 },
          { name: "Partner newsletter", leads: 188, cost: 9.9, won: 11.4 },
          { name: "Trade show", leads: 96, cost: 127.3, won: 14.6 },
          { name: "Customer referrals", leads: 74, cost: 0, won: 22.8 },
          { name: "Video series", leads: 231, cost: 33.2, won: null },
        ],
        sortBy: "leads",
        pageSize: 6,
        link: { label: "Open campaigns", href: "/campaigns?quarter=q4" },
      },
    },
  },
  {
    id: "stock",
    title: "A short table",
    when: "Five rows or fewer: no pages, only the rows. The color of a status is yours to choose.",
    ask: "What are we running out of?",
    say: "These are low in the main warehouse.",
    props: {
      data: {
        title: "Running low",
        subtitle: "Main warehouse",
        icon: "list",
        columns: [
          { id: "item", label: "Item" },
          { id: "left", label: "Left", type: "number" },
          { id: "next", label: "Next delivery", type: "date" },
          { id: "status", label: "Status", type: "status", tones: { "Out of stock": "error", Low: "warning" } },
        ],
        rows: [
          { item: "Label rolls, 100 mm", left: 0, next: "2026-11-27", status: "Out of stock" },
          { item: "Shipping boxes, M", left: 140, next: "2026-12-01", status: "Low" },
          { item: "Packing tape", left: 36, next: null, status: "Low" },
        ],
        sortBy: "left",
        sortDir: "asc",
      },
    },
  },
];
