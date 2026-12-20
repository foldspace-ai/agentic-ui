import { fixtures } from "../../src/components/wizard/fixtures.ts";
import type { WizardProps } from "../../src/components/wizard/types.ts";
import type { Example } from "./types.ts";

export const examples: Example<WizardProps>[] = [
  {
    id: "webhook",
    title: "Set up a webhook",
    when: "A setup with too many questions for one form. Three small steps, then every answer on one page before anything is created.",
    ask: "Set up a webhook for our events",
    say: "Three small steps, and a last look before I create it.",
    tryIt: "Fill in the steps and press Create webhook to see what your app gets.",
    props: { data: fixtures.default },
  },
  {
    id: "weekly-report",
    title: "A report every week",
    when: "Most of it has a good default, so the user goes through it with Next. Options with a line of explanation become cards.",
    ask: "Send me a sales report every week",
    say: "I chose what most people take. Change what you like.",
    tryIt: "Go through the two steps and press Schedule report to see what your app gets.",
    props: {
      data: {
        title: "Weekly sales report",
        subtitle: "Sent by email",
        icon: "mail",
        steps: [
          {
            id: "what", title: "What's in it",
            fields: [
              { id: "name", label: "Name", value: "Weekly sales", required: true },
              {
                id: "detail", label: "How much detail", type: "choice", value: "short",
                options: [
                  { value: "short", label: "Short", description: "Four numbers and what changed" },
                  { value: "full", label: "Full", description: "With a table for each team" },
                ],
              },
            ],
          },
          {
            id: "when", title: "When and to whom",
            fields: [
              { id: "day", label: "Day", type: "select", value: "mon", options: [{ value: "mon", label: "Monday, 8:00" }, { value: "fri", label: "Friday, 16:00" }] },
              { id: "to", label: "Send it to", type: "checks", required: true, value: ["me"], options: [{ value: "me", label: "You" }, { value: "team", label: "Your team" }, { value: "lead", label: "Your manager" }] },
              { id: "skip", label: "Skip weeks with no sales", type: "toggle", value: false },
            ],
          },
        ],
        submitLabel: "Schedule report",
        busyLabel: "Scheduling…",
        cancelLabel: "Cancel the report",
        cancelledText: "Cancelled. No report is scheduled.",
        receipt: { title: "Report scheduled", subtitle: "The first one comes on Monday", fields: ["name", "day", "to"], link: { label: "Open schedule", href: "/reports/scheduled" } },
      },
    },
  },
  {
    id: "answered",
    title: "Already answered",
    when: "The user opens yesterday's chat again. Pass the answer your app saved, and the card shows what was created instead of starting over.",
    ask: "Did the webhook get created?",
    say: "Yes, with the answers you gave.",
    props: {
      data: fixtures.default,
      answer: { approved: true, values: { name: "Deal sync", url: "https://api.acme.example/hooks/deals", events: ["deal.created", "deal.won"], format: "json", retries: "3", sign: true } },
    },
  },
];
