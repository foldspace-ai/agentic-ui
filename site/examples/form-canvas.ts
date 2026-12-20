import { fixtures } from "../../src/components/form-canvas/fixtures.ts";
import type { FormCanvasProps } from "../../src/components/form-canvas/types.ts";
import type { Example } from "./types.ts";

const vendor = fixtures.default;

export const examples: Example<FormCanvasProps>[] = [
  {
    id: "vendor",
    title: "Add a new vendor",
    when: "A long form that nobody likes to fill in. The agent wrote what it already knew and marked it; the user fills in the rest, or asks about a field.",
    ask: "Add Harbor Line Logistics as a vendor",
    say: "I filled in what I could find. A few answers are still missing.",
    tryIt: "Change a field to see what your app gets.",
    props: { data: vendor },
  },
  {
    id: "event",
    title: "Empty at the start",
    when: "Nothing is known yet. The user starts typing, or tells the agent about the event in the chat and watches the fields fill in.",
    ask: "I want to plan a customer event",
    say: "Tell me about it and I'll fill this in, or start typing.",
    tryIt: "Type a name to see what your app gets.",
    props: {
      data: {
        canvasTitle: "Plan an event",
        eyebrow: "Event request",
        title: "Plan a customer event",
        intro: "Tell me about the event and I'll fill this in, or start typing. The events team gets it when you send it.",
        sections: [
          {
            id: "basics", title: "The event", icon: "calendar",
            fields: [
              { id: "name", label: "Name", required: true, wide: true, placeholder: "Autumn customer day" },
              { id: "date", label: "Date", type: "date", required: true },
              { id: "people", label: "How many people", type: "number", required: true },
              { id: "format", label: "Format", type: "select", options: ["In person", "Online", "Both"], wide: true },
            ],
          },
          {
            id: "money", title: "Budget", icon: "dollar", description: "A guess is fine. The events team comes back with a real number.",
            fields: [
              { id: "budget", label: "Budget", type: "number", prefix: "$", format: { style: "currency" } },
              { id: "center", label: "Who pays", type: "select", required: true, options: ["Marketing", "Sales", "Customer success"] },
              { id: "notes", label: "Anything else", type: "textarea", rows: 3, placeholder: "Food, speakers, accessibility" },
            ],
          },
        ],
        submitLabel: "Send to the events team",
        busyLabel: "Sending…",
        doneTitle: "Request sent",
        doneText: "The events team answers within three working days.",
        receiptFields: ["name", "date", "people"],
      },
    },
  },
  {
    id: "submitted",
    title: "Already submitted",
    when: "The user opens the form again after it was sent. Its data says so, and it shows its last screen with the link to the record.",
    ask: "Is the Harbor Line form done?",
    say: "Yes, it was sent. Here's what happens next.",
    tryIt: "Press the button on the last screen to see what your app gets.",
    props: {
      data: {
        ...vendor,
        values: { ...vendor.values, taxId: "GB 123 4567 89", remitEmail: "accounts@harborline.example", category: "Logistics", dataAccess: "Business contact data" },
        suggested: [],
        submitted: { at: "2026-11-20T14:10:00Z", url: "/vendors/v_204" },
      },
    },
  },
];
