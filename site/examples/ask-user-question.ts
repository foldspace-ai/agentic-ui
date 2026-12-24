import { fixtures } from "../../src/components/ask-user-question/fixtures.ts";
import type { AskUserQuestionProps } from "../../src/components/ask-user-question/types.ts";
import type { Example } from "./types.ts";

export const examples: Example<AskUserQuestionProps>[] = [
  {
    id: "report",
    title: "Three short questions",
    when: "The agent can't start without a period, a split and a format. Each question has its own page, and choosing goes on to the next.",
    ask: "Build me a revenue report",
    say: "Happy to. Three things first.",
    tryIt: "Press 1 to 4 on the keyboard or choose with the mouse, and press Submit on the last one to see what your app gets.",
    props: { data: fixtures.default },
  },
  {
    id: "one",
    title: "One question",
    when: "A single thing is missing. The user picks a likely answer or writes their own, and Submit sends it.",
    ask: "Assign the new accounts",
    say: "There are 14 of them.",
    tryIt: "Type a name under Other and press Enter.",
    props: { data: fixtures.single },
  },
  {
    id: "several",
    title: "Several answers",
    when: "More than one option can be right. They toggle, and the user's own words go along with them.",
    ask: "Keep me posted on my accounts",
    say: "I can do that.",
    tryIt: "Choose two or three and press Submit.",
    props: { data: fixtures.several },
  },
  {
    id: "answered",
    title: "Already answered",
    when: "The user opens yesterday's chat again. Pass the answer your app saved, and every question shows what was said.",
    ask: "What did I ask you for yesterday?",
    say: "A revenue report. This is what you told me.",
    props: {
      data: fixtures.default,
      answer: { answers: [{ header: "Period", selected: ["This month"] }, { header: "Split", selected: ["By plan"], otherText: "By sales region" }, { header: "Format", skipped: true }] },
    },
  },
];
