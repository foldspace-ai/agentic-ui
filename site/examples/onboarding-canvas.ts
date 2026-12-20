import { fixtures } from "../../src/components/onboarding-canvas/fixtures.ts";
import type { OnboardingCanvasProps } from "../../src/components/onboarding-canvas/types.ts";
import type { Example } from "./types.ts";

const guide = fixtures.default;

export const examples: Example<OnboardingCanvasProps>[] = [
  {
    id: "workspace",
    title: "Set up a new workspace",
    when: "A new customer is two steps in. The guide stays open beside the chat and shows the step they are on.",
    ask: "Help me set up my workspace",
    say: "Let's do it together. You're two steps in.",
    tryIt: "Press the current step's button to see what your app gets.",
    props: { data: guide },
  },
  {
    id: "first-import",
    title: "Your own words",
    when: "A guide for one feature instead of the whole product: its own badge, its own ending, and steps the user ticks off.",
    ask: "How do I bring my contacts in?",
    say: "Three short steps. I'll stay with you.",
    tryIt: "Press a button on the current step to see what your app gets.",
    props: {
      data: {
        canvasTitle: "Import your contacts",
        eyebrow: "First import",
        title: "Bring your contacts in",
        intro: "Three steps, about six minutes. Your old list stays as it is.",
        steps: [
          { id: "export", title: "Export your list", detail: "In your old tool, export the contacts as a CSV file. One file for everything is fine.", minutes: 2, done: false, cta: { label: "Show me how", href: "#export" } },
          { id: "upload", title: "Upload the file", detail: "Drop the file on the import page. I'll match the columns and show you what I wasn't sure about.", minutes: 1, done: false, cta: { label: "Open the import page", href: "#import" } },
          { id: "check", title: "Check ten contacts", detail: "Look at ten of them before everyone starts working with the list.", minutes: 3, done: false, cta: { label: "Open contacts", href: "#contacts" } },
        ],
        current: "export",
        doneTitle: "Your contacts are in",
        doneText: "Ask me to split them into segments when you're ready.",
      },
    },
  },
  {
    id: "finished",
    title: "Every step done",
    when: "The last step was just done. With room beside the chat the guide ends on its own screen, and its button tells your app to close it.",
    ask: "What's left in the setup?",
    say: "Nothing, that was the last step.",
    props: {
      data: {
        ...guide,
        steps: guide.steps.map((s) => ({ ...s, done: true })),
        current: null,
        doneText: "Your team's first project is live. Ask me when you want to set up more.",
      },
    },
  },
];
