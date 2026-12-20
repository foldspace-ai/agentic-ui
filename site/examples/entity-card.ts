import { fixtures } from "../../src/components/entity-card/fixtures.ts";
import type { EntityCardProps } from "../../src/components/entity-card/types.ts";
import type { Example } from "./types.ts";

export const examples: Example<EntityCardProps>[] = [
  {
    id: "account",
    title: "Look up an account",
    when: "Someone asks about one customer. The card has the six facts they would open the account for, and the way to the account itself.",
    ask: "Tell me about Acme Logistics",
    say: "Here's the account at a glance.",
    tryIt: "Press Open account to see what your app gets.",
    props: { data: fixtures.default },
  },
  {
    id: "contact",
    title: "A person",
    when: "Who do I talk to there? A round picture or initials, and the email and the phone number are links.",
    ask: "Who do I talk to at Acme?",
    say: "Priya is your best contact there.",
    tryIt: "Press Open contact to see what your app gets.",
    props: { data: fixtures.contact },
  },
  {
    id: "order",
    title: "A thing, not a company",
    when: "An order, a project, an asset: any record with a status and a few facts. Everything but the name and the fields is optional.",
    ask: "Where is order 5531?",
    say: "I found it. This is where it stands.",
    tryIt: "Press Track the delivery to see what your app gets.",
    props: {
      data: {
        id: "ord_5531",
        kind: "Order",
        name: "Order 5531",
        subtitle: "Placed Nov 18 · 3 items",
        status: { label: "On its way", tone: "primary" },
        fields: [
          { label: "Total", value: 1284.5, format: { style: "currency", digits: 2 }, icon: "dollar" },
          { label: "Arrives", value: "Nov 25", icon: "calendar", hint: "in 2 days" },
          { label: "Paid with", value: "Invoice, net 30", icon: "doc" },
          { label: "Packed", value: "2 of 3 boxes", meter: 66, icon: "list" },
        ],
        links: [{ id: "track", label: "Track the delivery", href: "/orders/5531/delivery", primary: true }],
      },
    },
  },
];
