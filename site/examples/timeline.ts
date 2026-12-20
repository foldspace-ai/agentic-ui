import { fixtures } from "../../src/components/timeline/fixtures.ts";
import type { TimelineProps } from "../../src/components/timeline/types.ts";
import type { Example } from "./types.ts";

export const examples: Example<TimelineProps>[] = [
  {
    id: "deal",
    title: "What happened on this deal?",
    when: "Someone comes back from a week off. The newest is on top, day by day, with what changed and who changed it.",
    ask: "What happened on the Globex deal while I was away?",
    say: "This is the history, the newest first.",
    tryIt: "Press Open email or Open deal to see what your app gets.",
    props: { data: fixtures.default },
  },
  {
    id: "ticket",
    title: "A support ticket",
    when: "A short history that fits without Show earlier: what the customer wrote, what your team did, what your system did.",
    ask: "What's the story with ticket 4821?",
    say: "Here's everything that happened so far.",
    tryIt: "Press Open ticket to see what your app gets.",
    props: {
      data: {
        title: "Export to CSV times out",
        subtitle: "Ticket 4821 · Acme Logistics",
        icon: "inbox",
        events: [
          { id: "t_5", kind: "status", actor: "Lee Kim", action: "solved the ticket", at: "2026-11-21T15:20:00Z", changes: [{ field: "Status", from: "In progress", to: "Solved" }] },
          { id: "t_4", kind: "comment", actor: "Sam Patel", action: "replied", at: "2026-11-21T14:55:00Z", detail: "Works now, the whole year came through in under a minute. Thank you!" },
          { id: "t_3", kind: "comment", actor: "Lee Kim", action: "replied", at: "2026-11-21T13:10:00Z", detail: "Large exports now run in the background and you get an email with the file. Can you try again?" },
          { id: "t_2", kind: "system", action: "Priority set to Urgent: 3 customers reported the same problem", at: "2026-11-20T12:30:00Z" },
          { id: "t_1", kind: "created", actor: "Sam Patel", action: "opened the ticket", at: "2026-11-20T12:05:00Z", detail: "The export stops after two minutes when I pick a full year." },
        ],
        link: { label: "Open ticket", href: "/tickets/4821" },
      },
    },
  },
  {
    id: "access",
    title: "Who changed what",
    when: "A question about settings, not about sales. Each event says the old value and the new one, and the footer says how far back it goes.",
    ask: "Who changed our access settings?",
    say: "These are the changes, with the old and the new value.",
    props: {
      data: {
        title: "Access changes",
        subtitle: "Sales workspace",
        icon: "shield",
        events: [
          { id: "a_3", kind: "updated", actor: "Dana Ortiz", action: "changed Lee Kim's role", at: "2026-11-19T13:40:00Z", changes: [{ field: "Role", from: "Member", to: "Admin" }] },
          { id: "a_2", kind: "updated", actor: "Dana Ortiz", action: "changed the sign-in rules", at: "2026-11-12T14:15:00Z", changes: [{ field: "Two-step sign-in", from: "Optional", to: "Required" }, { field: "Session length", from: "30 days", to: "7 days" }] },
          { id: "a_1", kind: "system", action: "2 people without a sign-in for 90 days were removed", at: "2026-11-03T12:00:00Z" },
        ],
        footnote: "Last 30 days",
      },
    },
  },
];
