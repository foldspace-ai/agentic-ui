import { fixtures } from "../../src/components/checklist/fixtures.ts";
import type { ChecklistProps } from "../../src/components/checklist/types.ts";
import type { Example } from "./types.ts";

export const examples: Example<ChecklistProps>[] = [
  {
    id: "invoice",
    title: "Lines of an invoice",
    when: "The agent read a document and found a list. It ticks what it is sure of, and the user decides.",
    ask: "Add the materials from this invoice",
    say: "I found 9 items. I ticked the 7 I'm sure of.",
    tryIt: "Search for “ridge” and press Select: only the rows you see are ticked.",
    props: { data: fixtures.default },
  },
  {
    id: "quantities",
    title: "A number for each row",
    when: "The user decides what, and how much of it. Each row has one field, filled in with the agent's suggestion.",
    ask: "What do we need to reorder this month?",
    say: "Three of these won't last the month.",
    props: { data: fixtures.quantities },
  },
  {
    id: "invite",
    title: "A choice for each row, three at most",
    when: "There is a limit, for example the seats that are left. A row that can't be ticked says why.",
    ask: "Invite my team",
    say: "You have 3 seats left. Who should I invite?",
    props: { data: fixtures.invite },
  },
  {
    id: "some-fail",
    title: "Some rows fail",
    when: "Three contacts are in and two didn't go through. The card names the two and why, and a second try sends only those.",
    ask: "Add everyone on this sign-up sheet to our contacts",
    say: "I could read all five names. All of them are new.",
    tryIt: "Press Import 5 contacts, then press Try these 2 again.",
    props: {
      data: {
        title: "Import contacts",
        subtitle: "Sign-up sheet, open day",
        items: [
          { id: "nadia", label: "Nadia Rahman", meta: "Harbor Dental", checked: true },
          { id: "leo", label: "Leo Martin", meta: "Pine Street Books", checked: true },
          { id: "ingrid", label: "Ingrid Solberg", meta: "Northlight Studio", checked: true },
          { id: "carla", label: "Carla Reyes", meta: "Reyes Catering", checked: true },
          { id: "ben", label: "Ben Walsh", meta: "Walsh & Sons", checked: true },
        ],
        submitLabel: "Import {count} contacts",
        submitOneLabel: "Import 1 contact",
        busyLabel: "Importing…",
        doneText: "{count} contacts imported",
        doneOneText: "1 contact imported",
        cancelledText: "Nobody was added.",
      },
    },
    returns: {
      fails: [
        { id: "ingrid", label: "Ingrid Solberg", reason: "The contact list was busy" },
        { id: "ben", label: "Ben Walsh", reason: "The server took too long to answer" },
      ],
    },
  },
  {
    id: "answered",
    title: "Already answered",
    when: "The user opens yesterday's chat again. Pass the answer your app saved, and one line says what was chosen.",
    ask: "What did I add to the order?",
    say: "These three.",
    props: {
      data: fixtures.default,
      answer: { selected: ["ridge-cap", "starter", "nails"], labels: ["Ridge cap shingles", "Starter strip", "Coil nails"] },
    },
  },
];
