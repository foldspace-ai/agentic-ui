import { fixtures } from "../../src/components/picker/fixtures.ts";
import type { PickerProps } from "../../src/components/picker/types.ts";
import type { Example } from "./types.ts";

export const examples: Example<PickerProps>[] = [
  {
    id: "time",
    title: "Pick a time",
    when: "The agent found six free slots. Short options fit in two columns, and one press is quicker than typing a date.",
    ask: "Book my onboarding call",
    say: "These times are free. Which one works for you?",
    tryIt: "Pick a time and press Book it to see what your app gets.",
    props: { data: fixtures.slots },
  },
  {
    id: "plan",
    title: "One of a few, with a reason",
    when: "The agent recommends one and says why. An option that isn't possible stays in the list and says what stands in the way.",
    ask: "I want to change our plan",
    say: "I'd take the one I marked. You can change it later.",
    tryIt: "Pick a plan and press Continue to see what your app gets.",
    props: { data: fixtures.default },
  },
  {
    id: "reviewers",
    title: "Several people",
    when: "Up to three can be chosen, and the agent already suggested one. With more than six options there is a search.",
    ask: "Who should review the pricing page?",
    say: "It needs two approvals. I already picked one person.",
    tryIt: "Choose one or two more and press Request review to see what your app gets.",
    props: { data: fixtures.reviewers },
  },
  {
    id: "answered",
    title: "Already answered",
    when: "The user opens yesterday's chat again. Pass the answer your app saved, and one line says what was chosen.",
    ask: "When is my onboarding call?",
    say: "This is the time you picked.",
    props: { data: fixtures.slots, answer: { selected: ["wed-09"], labels: ["09:00"] } },
  },
  {
    id: "account",
    title: "Which one do you mean?",
    when: "The user said \"the Globex one\" and there are three. Asking is better than guessing.",
    ask: "Open the Globex account",
    say: "I found three. Which one do you mean?",
    props: {
      data: {
        title: "Which account do you mean?",
        icon: "building",
        options: [
          { id: "acc_311", label: "Globex Retail", avatar: "GR", description: "Berlin · owner Dana Ortiz" },
          { id: "acc_318", label: "Globex Freight", avatar: "GF", description: "Rotterdam · owner Sam Patel" },
          { id: "acc_402", label: "Globex Labs", avatar: "GL", description: "Lyon · no owner yet" },
        ],
        submitLabel: "Use this account",
        cancelLabel: "None of these",
        receiptLabel: "Working on",
        cancelledText: "None of these. Tell me more about the account.",
      },
    },
  },
  {
    id: "no-answer",
    title: "The server doesn't answer",
    when: "The choice was sent, and no answer came back. It may have worked, so the card says it doesn't know, and looks it up before anybody tries again.",
    ask: "Can my order come later this week?",
    say: "The carrier can do these three days.",
    tryIt: "Pick a day and press Move delivery, then press Check for me.",
    props: {
      data: {
        title: "Pick a new delivery day",
        subtitle: "Order 10482 · 2 boxes",
        icon: "calendar",
        options: [
          { id: "dec-03", label: "Thu, Dec 3", description: "Between 8:00 and 12:00", badge: "Soonest" },
          { id: "dec-04", label: "Fri, Dec 4", description: "Between 13:00 and 17:00" },
          { id: "dec-05", label: "Sat, Dec 5", description: "Between 9:00 and 13:00", meta: "+$6" },
        ],
        submitLabel: "Move delivery",
        busyLabel: "Moving…",
        receiptLabel: "Delivery moved to",
      },
    },
    returns: {
      submit: { status: "unknown", message: "The carrier didn't answer. Check before you try again, so it isn't moved twice." },
      check: { status: "done" },
    },
  },
];
