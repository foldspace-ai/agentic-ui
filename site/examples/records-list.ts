import { fixtures } from "../../src/components/records-list/fixtures.ts";
import type { RecordsListProps } from "../../src/components/records-list/types.ts";
import type { Example } from "./types.ts";

export const examples: Example<RecordsListProps>[] = [
  {
    id: "deals",
    title: "Deals closing this month",
    when: "The agent found more than one record. Five are on a page, each opens in your app, and Show all leads to the full list in your app.",
    ask: "Which deals close this month?",
    say: "These come first. Open one to see the details.",
    tryIt: "Press a deal, or Show all 12 deals, to see what your app gets.",
    props: { data: fixtures.default },
  },
  {
    id: "tickets",
    title: "Tickets, by person",
    when: "Records people know by who sent them. The initials are the person's, not the ticket's, and the status says what is urgent.",
    ask: "What's waiting for me in support?",
    say: "Your open tickets, the oldest first.",
    tryIt: "Press a ticket to see what your app gets.",
    props: { data: fixtures.tickets },
  },
  {
    id: "files",
    title: "Files, with an icon",
    when: "Nobody's initials make sense here, so each row starts with an icon.",
    ask: "Which contracts end soon?",
    say: "I found these in your shared folder.",
    tryIt: "Press a file to see what your app gets.",
    props: {
      data: {
        title: "Contracts that end this quarter",
        subtitle: "From your shared folder",
        icon: "doc",
        records: [
          { id: "doc_71", title: "Office lease, 4th floor", meta: "Signed Jan 2024 · ends Dec 31", icon: "building", status: { label: "Notice due", tone: "error" }, href: "/files/doc_71" },
          { id: "doc_64", title: "Cleaning services", meta: "Signed Dec 2025 · ends Dec 15", icon: "doc", status: { label: "Renews by itself", tone: "warning" }, href: "/files/doc_64" },
          { id: "doc_58", title: "Courier agreement", meta: "Signed Nov 2025 · ends Nov 30", icon: "doc", status: { label: "Renewed", tone: "success" }, href: "/files/doc_58" },
        ],
        noun: "contracts",
      },
    },
  },
  {
    id: "nothing",
    title: "Nothing found",
    when: "The search ran and found nothing. Say it in your own words, so it doesn't look like something broke.",
    ask: "Are any of my deals at risk?",
    say: "I looked through your pipeline.",
    props: {
      data: {
        title: "Deals at risk",
        subtitle: "Your pipeline · November",
        icon: "briefcase",
        records: [],
        noun: "deals",
        emptyText: "None of your deals is at risk right now.",
      },
    },
  },
];
