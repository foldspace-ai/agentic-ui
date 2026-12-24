import type { AskUserQuestionData } from "./types.ts";
export const fixtures: Record<"default" | "single" | "several", AskUserQuestionData> = {
  default: {
    questions: [
      {
        header: "Period", question: "Which period should the report cover?",
        options: [
          { label: "Last 7 days", description: "Mon, Nov 23 to Sun, Nov 29" },
          { label: "This month", description: "Nov 1 until today" },
          { label: "This quarter", description: "Oct 1 until today" },
        ],
      },
      {
        header: "Split", question: "How should I split the revenue?", multiSelect: true,
        options: [
          { label: "By plan", description: "Starter, Team and Business" },
          { label: "By country", description: "The ten largest, the rest together" },
          { label: "By account owner" },
        ],
      },
      { header: "Format", question: "What do you need it as?", options: [{ label: "A chart" }, { label: "A table" }, { label: "Both" }] },
    ],
  },
  single: {
    questions: [{
      header: "Owner", question: "Who should own the new accounts?",
      options: [
        { label: "Dana Ortiz", description: "Has 12 open accounts in this region" },
        { label: "Sam Patel", description: "Has 4, and speaks German" },
        { label: "Split them evenly" },
      ],
    }],
  },
  several: {
    questions: [{
      header: "Alerts", question: "What should I tell you about?", multiSelect: true,
      options: [
        { label: "Failed payments", description: "As they happen" },
        { label: "New sign-ups", description: "Once a day" },
        { label: "Accounts at risk", description: "Every Monday" },
        { label: "Reached limits" },
      ],
    }],
  },
};
