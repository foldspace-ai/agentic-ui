import { fixtures } from "../../src/components/job-progress/fixtures.ts";
import type { JobProgressProps } from "../../src/components/job-progress/types.ts";
import type { Example } from "./types.ts";

// Set times, so a finished job says how long it took and not how long the page was open.
const took = { startedAt: "2026-11-23T09:00:00Z", finishedAt: "2026-11-23T09:04:10Z" };

export const examples: Example<JobProgressProps>[] = [
  {
    id: "import",
    title: "An import that is running",
    when: "Something that takes minutes. The user sees how far it is and what comes next; you send the data again each time it moves.",
    ask: "Import my November contacts",
    say: "It's running. You can keep working, I'll tell you when it's done.",
    tryIt: "Press Cancel import, then stop it, to see what your app gets.",
    props: { data: { ...fixtures.default, cancelable: true } },
  },
  {
    id: "done",
    title: "Finished",
    when: "The same card once the job is done: what came out of it, and the way to the result.",
    ask: "Is my import finished?",
    say: "Yes, all of it went in.",
    tryIt: "Press Open contacts to see what your app gets.",
    props: { data: { ...fixtures.done, ...took } },
  },
  {
    id: "partial",
    title: "Finished, but not everything",
    when: "12 rows didn't make it. The card says why, and has a file with those rows, so nobody has to look for them.",
    ask: "Did all my contacts go in?",
    say: "Almost. A few rows need your help.",
    tryIt: "Press Download error report to see what your app gets.",
    props: { data: { ...fixtures.partial, ...took } },
  },
  {
    id: "failed",
    title: "It stopped",
    when: "The job broke in the middle. Say what went wrong and what is already in, so the user knows if it is safe to start again.",
    ask: "What happened to my import?",
    say: "It stopped before the end. This is what's in and what isn't.",
    props: { data: { ...fixtures.failed, ...took } },
  },
  {
    id: "invoices",
    title: "With the time left",
    when: "Your app knows how long it takes, so the card says it. Without that it says nothing: it never guesses.",
    ask: "Send the November invoices",
    say: "I'm sending them now.",
    props: {
      data: {
        title: "Sending the invoices",
        subtitle: "November · 86 customers",
        icon: "mail",
        status: "running",
        done: 52,
        total: 86,
        unit: "invoices",
        etaSeconds: 40,
        cancelable: true,
        steps: [
          { id: "make", label: "Make the PDFs", status: "done", detail: "86 files" },
          { id: "send", label: "Send the emails", status: "running", detail: "52 of 86" },
          { id: "mark", label: "Mark them as sent", status: "pending" },
        ],
      },
    },
  },
];
