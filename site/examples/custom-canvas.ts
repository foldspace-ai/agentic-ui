import { fixtures } from "../../src/components/custom-canvas/fixtures.ts";
import type { CustomCanvasProps } from "../../src/components/custom-canvas/types.ts";
import type { Example } from "./types.ts";

export const examples: Example<CustomCanvasProps>[] = [
  {
    id: "move-plan",
    title: "A plan you write together",
    when: "None of the other canvases fits. The agent builds the page from five kinds of blocks, and the user edits it, ticks things off and decides.",
    ask: "Help me plan the move to Frankfurt",
    say: "I put a plan together from your settings. Change what you want.",
    tryIt: "Tick a step or press Mark as ready to see what your app gets.",
    props: { data: fixtures.default },
  },
  {
    id: "meeting",
    title: "Notes after a meeting",
    when: "Who was there, what was decided, who does what. The user corrects the notes in place before they are shared.",
    ask: "Write up my kickoff with Globex",
    say: "Here are the notes. Correct them before you share them.",
    tryIt: "Press Share with the team to see what your app gets.",
    props: {
      data: {
        canvasTitle: "Notes: kickoff",
        eyebrow: "Meeting notes",
        title: "Kickoff with Globex Retail",
        subtitle: "Nov 20, 45 minutes. I wrote this from the recording.",
        blocks: [
          { id: "facts", type: "keyValue", items: [
            { id: "there", label: "There", value: "Erin Walsh, Dana Ortiz, Sam Patel" },
            { id: "goal", label: "Goal", value: "Berlin and Lyon live before March" },
          ] },
          { id: "h-decided", type: "heading", text: "What was decided" },
          { id: "decided", type: "text", editable: true, text: "Berlin goes first, with 40 people. Lyon follows two weeks later if nothing big comes up.\n\nThe data stays in the EU from the first day." },
          { id: "h-next", type: "heading", text: "Who does what" },
          { id: "next", type: "checklist", items: [
            { id: "terms", label: "Send the data terms in writing", hint: "Sam, by Friday" },
            { id: "list", label: "Send the list of people in Berlin", hint: "Erin, by Tuesday" },
            { id: "call", label: "Book the next call", hint: "Dana", done: true },
          ] },
        ],
        buttons: [{ id: "share", label: "Share with the team", primary: true }],
      },
    },
  },
  {
    id: "health-check",
    title: "The result of a check",
    when: "The agent looked through the settings and reports what it found. Nothing to edit here: each note has the color of how bad it is.",
    ask: "Is our workspace safe?",
    say: "Mostly. I checked the settings, and a few need a look.",
    tryIt: "Press Fix the two problems to see what your app gets.",
    props: {
      data: {
        eyebrow: "Security check",
        title: "Your workspace is mostly safe",
        subtitle: "12 settings checked just now.",
        status: { label: "2 to fix", tone: "warning" },
        blocks: [
          { id: "two-step", type: "callout", tone: "error", text: "3 admins sign in without a second step. Anyone with their password can change your billing." },
          { id: "links", type: "callout", tone: "warning", text: "Public links never end. 18 of them are older than a year." },
          { id: "backup", type: "callout", tone: "success", text: "Backups run every night, and the last one was tested on Nov 16." },
          { id: "more", type: "keyValue", items: [
            { id: "ok", label: "Fine as they are", value: "10 settings" },
            { id: "last", label: "Last check", value: "Oct 21, with 4 problems" },
          ] },
        ],
        buttons: [{ id: "later", label: "Remind me next week" }, { id: "fix", label: "Fix the two problems", primary: true }],
        footnote: "Nothing changes until you press the button.",
      },
    },
  },
];
