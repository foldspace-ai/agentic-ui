import { fixtures } from "../../src/components/form-approval/fixtures.ts";
import type { FormApprovalProps } from "../../src/components/form-approval/types.ts";
import type { Example } from "./types.ts";

export const examples: Example<FormApprovalProps>[] = [
  {
    id: "new-deal",
    title: "Create a deal from a call",
    when: "The agent filled in what it heard and marked it as suggested. The user fixes what is wrong, adds the date, and only then is the deal created.",
    ask: "Create a deal from today's call with Acme",
    say: "I filled in what I heard. Please check it before I create it.",
    tryIt: "Pick a close date and press Create deal to see what your app gets.",
    props: { data: fixtures.default },
  },
  {
    id: "edit-contact",
    title: "Change a record",
    when: "An edit instead of a new record: the fields have today's values, and only the one the agent changed is marked.",
    ask: "Priya has a new title, can you update it?",
    say: "I changed one field. Save it if it's right.",
    tryIt: "Press Save changes to see what your app gets.",
    props: {
      data: {
        title: "Update Priya Raman",
        subtitle: "Contact · Acme Logistics",
        icon: "user",
        note: "Priya's email signature has a new job title. The rest is as you saved it.",
        fields: [
          { id: "role", label: "Job title", value: "VP Operations", aiFilled: true, required: true, wide: true },
          { id: "email", label: "Email", type: "email", value: "priya@acme.example", required: true },
          { id: "phone", label: "Phone", value: "+1 312 555 0148" },
        ],
        submitLabel: "Save changes",
        busyLabel: "Saving…",
        cancelledText: "Cancelled. Priya's contact is as it was.",
        receipt: { title: "Contact updated", fields: ["role", "email"], link: { label: "Open contact", href: "/contacts/con_2291" } },
      },
    },
  },
  {
    id: "time-off",
    title: "A short request",
    when: "Three fields and a note. The user said the dates in the chat, so there is almost nothing left to type.",
    ask: "I need a few days off",
    say: "I put in the dates you gave me. Anything to add?",
    tryIt: "Press Send request to see what your app gets.",
    props: {
      data: {
        title: "Time off",
        subtitle: "14 days left this year",
        icon: "calendar",
        fields: [
          { id: "from", label: "First day", type: "date", value: "2026-12-21", aiFilled: true, required: true },
          { id: "to", label: "Last day", type: "date", value: "2026-12-30", aiFilled: true, required: true },
          { id: "kind", label: "Kind", type: "select", value: "vacation", options: [{ value: "vacation", label: "Vacation" }, { value: "sick", label: "Sick leave" }, { value: "unpaid", label: "Unpaid" }], wide: true },
          { id: "note", label: "Note for your manager", type: "textarea", rows: 2, placeholder: "Who covers for you?" },
        ],
        submitLabel: "Send request",
        busyLabel: "Sending…",
        receipt: { title: "Request sent", subtitle: "Your manager gets an email", fields: ["from", "to", "kind"] },
      },
    },
  },
  {
    id: "answered",
    title: "Already answered",
    when: "The user opens yesterday's chat again. Pass the answer your app saved, and the card shows the receipt instead of the form.",
    ask: "Did you create the Acme deal?",
    say: "Yes, after you approved it.",
    props: {
      data: fixtures.default,
      answer: { approved: true, values: { name: "Acme Logistics: fleet expansion", amount: 48000, stage: "proposal", close: "2026-12-18", owner: "me", contact: "dana@acme.example", next: "Send revised pricing by Friday." } },
    },
  },
  {
    id: "no-answer",
    title: "The server doesn't answer",
    when: "The refund was sent, and no answer came back. A second try could pay twice, so the card offers to check, and nothing else.",
    ask: "Refund the double charge for Kestrel Foods",
    say: "I found it: the same invoice was paid twice.",
    tryIt: "Press Send refund, then press Check for me.",
    props: {
      data: {
        title: "Refund",
        subtitle: "Kestrel Foods · invoice 2291",
        icon: "dollar",
        fields: [
          { id: "amount", label: "Amount", type: "number", value: 240, prefix: "$", aiFilled: true, required: true, format: { style: "currency" } },
          { id: "reason", label: "Reason", type: "select", value: "double", aiFilled: true, required: true, options: [{ value: "double", label: "Charged twice" }, { value: "returned", label: "Returned" }, { value: "other", label: "Something else" }] },
          { id: "note", label: "Note to the customer", type: "textarea", rows: 2, value: "Sorry about the double charge. The money is back on your card in a few days.", aiFilled: true },
        ],
        submitLabel: "Send refund",
        busyLabel: "Sending…",
        receipt: { title: "Refund sent", fields: ["amount", "reason"] },
      },
    },
    returns: {
      submit: { status: "unknown", message: "The payment provider didn't answer. Check before you try again, so it isn't paid twice." },
      check: { status: "done" },
    },
  },
  {
    id: "two-fail",
    title: "Two of seven fail",
    when: "Five invites went out and two didn't. The card names the two and why, and a second try sends only those.",
    ask: "Invite the design team to the workspace",
    say: "All seven are on the team's page. Choose what they can do.",
    tryIt: "Press Send 7 invites, then press Try these 2 again.",
    props: {
      data: {
        title: "Invite 7 people",
        icon: "users",
        note: "Ana Ruiz, Joe Hart, Lee Kim, Mei Lin, Nia Okafor, Sam Patel and Tom Becker.",
        fields: [
          { id: "role", label: "Role", type: "select", value: "member", aiFilled: true, required: true, options: [{ value: "viewer", label: "Viewer" }, { value: "member", label: "Member" }, { value: "admin", label: "Admin" }] },
          { id: "project", label: "First project", value: "Website redesign", aiFilled: true },
        ],
        submitLabel: "Send 7 invites",
        busyLabel: "Sending…",
        receipt: { title: "7 invites sent", fields: ["role", "project"] },
      },
    },
    returns: {
      submit: {
        status: "partial", done: 5, total: 7,
        failed: [
          { id: "nia", label: "Nia Okafor", reason: "The mail server was busy" },
          { id: "tom", label: "Tom Becker", reason: "The address took too long to answer" },
        ],
      },
      retry: { status: "done" },
    },
  },
];
