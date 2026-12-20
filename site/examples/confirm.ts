import { fixtures } from "../../src/components/confirm/fixtures.ts";
import type { ConfirmProps } from "../../src/components/confirm/types.ts";
import type { Example } from "./types.ts";

export const examples: Example<ConfirmProps>[] = [
  {
    id: "add-seats",
    title: "Add seats to a plan",
    when: "The agent is about to change what the customer pays. The user sees the seats and the price before and after, and decides.",
    ask: "Add 5 more seats to our plan",
    say: "This changes what you pay, so please check it first.",
    tryIt: "Press Add 5 seats or Cancel to see what your app gets.",
    props: { data: fixtures.default },
  },
  {
    id: "delete",
    title: "Delete, with a word to type",
    when: "A change nobody can undo. The button stays off until the user types the word, so one quick click deletes nothing.",
    ask: "Delete the automations we don't use",
    say: "I can't undo this one. Please check what goes away.",
    props: { data: fixtures.destructive },
  },
  {
    id: "send",
    title: "Send something to many people",
    when: "Nothing has a before and after, but it reaches others. One sentence says what happens, one line says how far it goes.",
    ask: "Send the October update to our customers",
    say: "It's ready. This is who gets it.",
    props: {
      data: {
        title: "Send the October update",
        subtitle: "Email · from you",
        icon: "mail",
        summary: "The update goes out now, with the three changes we wrote together.",
        impact: "312 customers get it. 9 who unsubscribed don't.",
        impactIcon: "users",
        confirmLabel: "Send to 312 customers",
        busyLabel: "Sending…",
        cancelLabel: "Not yet",
        done: { title: "Sent to 312 customers", text: "I'll tell you tomorrow how many opened it." },
        cancelledText: "Not sent. The draft is still here.",
      },
    },
  },
  {
    id: "answered",
    title: "Already answered",
    when: "The user opens yesterday's chat again. Pass the answer your app saved, and the card shows what was decided instead of asking twice.",
    ask: "Did we add the seats?",
    say: "Yes, you approved it.",
    props: { data: fixtures.default, answer: { confirmed: true } },
  },
  {
    id: "access",
    title: "A change of access",
    when: "What is new and what goes away each have their own tag, so the user sees what a role gives before it is given.",
    ask: "Make Dana an admin",
    say: "This gives Dana more access. Is that right?",
    props: {
      data: {
        title: "Make Dana an admin",
        subtitle: "Sales workspace",
        icon: "shield",
        summary: "Dana can manage people and billing from now on.",
        changes: [
          { field: "Role", from: "Member", to: "Admin" },
          { field: "Billing", to: "Can edit" },
          { field: "Approval for exports", from: "Needed" },
        ],
        impact: "Dana gets an email about it.",
        impactIcon: "mail",
        confirmLabel: "Make admin",
        busyLabel: "Saving…",
        done: { title: "Dana is an admin" },
        cancelledText: "Cancelled. Dana is still a member.",
      },
    },
  },
  {
    id: "no-answer",
    title: "The server doesn't answer",
    when: "The payment was sent, and no answer came back. A second try could pay twice, so the card offers to check, and nothing else.",
    ask: "Pay the September invoice from our print shop",
    say: "It's due on Friday. This is the one.",
    tryIt: "Press Pay $4,180.00, then press Check for me.",
    props: {
      data: {
        title: "Pay invoice 1083",
        subtitle: "Print shop · due Friday",
        icon: "dollar",
        summary: "The full amount goes out today.",
        changes: [
          { field: "Operating account", from: 22_640, to: 18_460, format: { style: "currency", currency: "USD" } },
        ],
        impact: "It arrives in one or two working days.",
        confirmLabel: "Pay $4,180.00",
        busyLabel: "Paying…",
        done: { title: "Invoice paid", text: "The receipt is in your inbox." },
        cancelledText: "Not paid. It is still due on Friday.",
      },
    },
    returns: {
      submit: { status: "unknown", message: "The bank didn't answer. Check before you try again, so it isn't paid twice." },
      check: { status: "done" },
    },
  },
  {
    id: "two-fail",
    title: "Two of seven fail",
    when: "Five people were removed and two weren't. The card names the two and why, and a second try is only for those.",
    ask: "Take away access from everyone who left this year",
    say: "Seven people left, and all of them can still sign in.",
    tryIt: "Press Remove 7 people, then press Try these 2 again.",
    props: {
      data: {
        title: "Remove 7 people",
        subtitle: "Main workspace",
        icon: "users",
        summary: "Ada Cole, Finn Berg, Iris Wong, Jon Reed, Maya Stein, Omar Diaz and Ruth Lane can't sign in from now on.",
        changes: [{ field: "People", from: 48, to: 41 }],
        impact: "Their files stay, and you own them.",
        confirmLabel: "Remove 7 people",
        busyLabel: "Removing…",
        done: { title: "7 people removed" },
        cancelledText: "Nobody was removed.",
      },
    },
    returns: {
      submit: {
        status: "partial", done: 5, total: 7,
        failed: [
          { id: "jon", label: "Jon Reed", reason: "The directory was busy" },
          { id: "ruth", label: "Ruth Lane", reason: "The directory took too long to answer" },
        ],
      },
      retry: { status: "done" },
    },
  },
];
