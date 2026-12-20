import { fixtures } from "../../src/components/article-canvas/fixtures.ts";
import type { ArticleCanvasProps } from "../../src/components/article-canvas/types.ts";
import type { Example } from "./types.ts";

export const examples: Example<ArticleCanvasProps>[] = [
  {
    id: "help-article",
    title: "Write a help article together",
    when: "Customers keep asking the same question. The agent writes the first version, the user changes the words in place, and publishes it.",
    ask: "Write a help article about scheduling reports",
    say: "Here's a first draft. Change anything, or tell me what to change.",
    tryIt: "Change a word or press Publish to see what your app gets.",
    props: { data: fixtures.default },
  },
  {
    id: "release-note",
    title: "A short announcement",
    when: "A few lines about what is new. Only the title and the text are needed; the place, the author and the tags can stay out.",
    ask: "Announce that exports don't time out anymore",
    say: "I kept it short. Publish it when it reads right.",
    tryIt: "Change a word or press Publish to see what your app gets.",
    props: {
      data: {
        kind: "Release note",
        icon: "star",
        title: "Exports no longer time out",
        subtitle: "Large exports now run in the background, and you get the file by email.",
        blocks: [
          { id: "what", type: "p", text: "Until now, an export of a full year could stop after two minutes. From today it **keeps running when you close the page**, and the file comes to your inbox." },
          { id: "h-do", type: "h2", text: "What you need to do" },
          { id: "do", type: "p", text: "Nothing. Export as you always did." },
          { id: "limit", type: "callout", text: "The link in the email works for *7 days*. After that, run the export again." },
        ],
      },
    },
  },
  {
    id: "published",
    title: "Already published",
    when: "The article is live and the user comes back to change it. Its data has the date and the address, so the button updates it instead of publishing a second one.",
    ask: "Open the article about scheduled reports, I want to change it",
    say: "It's already live, so your changes update it.",
    tryIt: "Change a word to see what your app gets.",
    props: { data: { ...fixtures.default, publishedAt: "2026-11-20T09:30:00Z", url: "/help/schedule-a-report" } },
  },
];
