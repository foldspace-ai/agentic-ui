import type { JobProgressData, JobStep } from "./types.ts";

const steps: JobStep[] = [
  { id: "read", label: "Read the file", status: "done", detail: "3,000 rows, 14 columns" },
  { id: "map", label: "Match columns", status: "done", detail: "14 of 14 mapped" },
  { id: "dedupe", label: "Merge duplicates", status: "done", detail: "214 merged into existing contacts" },
  { id: "import", label: "Import contacts", status: "running", detail: "1,240 of 3,000" },
  { id: "list", label: "Add to the Q4 webinar list", status: "pending" },
  { id: "notify", label: "Notify contact owners", status: "pending" },
];
const job = { subtitle: "contacts-november.csv · to the Q4 webinar list", icon: "users", total: 3000, unit: "rows", jobNoun: "import" } as const;
const link = { label: "Open contacts", href: "https://app.example.com/contacts?list=q4-webinar" };
const ended: Record<string, string> = { import: "3,000 imported", list: "3,000 added", notify: "6 owners emailed" };

export const fixtures: Record<"default" | "done" | "partial" | "failed", JobProgressData> = {
  default: { ...job, title: "Importing contacts", status: "running", done: 1240, steps },
  done: {
    ...job, title: "Contacts imported", status: "done", done: 3000, link,
    summary: "3,000 contacts are in the Q4 webinar list. 214 were merged into contacts you already had.",
    steps: steps.map((s): JobStep => ({ ...s, status: "done", detail: ended[s.id] ?? s.detail })),
  },
  partial: {
    ...job, title: "Contacts imported", status: "partial", done: 3000, failed: 12, link,
    summary: "12 rows have a missing or invalid email. Fix them from the error report, or retry them as they are.",
    failures: [118, 409, 533, 702, 918, 1204, 1377, 1650, 1911, 2036, 2480, 2755].map((n, i) => ({ id: `row-${n}`, label: `Row ${n.toLocaleString("en-US")}`, reason: i % 3 ? "No email address" : "The email isn't valid" })),
    reportHref: "data:text/csv;charset=utf-8,row%2Cemail%2Cerror%0A118%2C%2Cmissing%20email%0A409%2Cdana%40acme%2Cinvalid%20email%0A",
    steps: [
      ...steps.slice(0, 3),
      { id: "import", label: "Import contacts", status: "done", detail: "2,988 imported", failed: 12 },
      { id: "list", label: "Add to the Q4 webinar list", status: "done", detail: "2,988 added" },
      { id: "notify", label: "Notify contact owners", status: "skipped", detail: "The file has no owner column" },
    ],
  },
  failed: {
    ...job, title: "Import stopped", status: "failed", done: 1240,
    error: "The CRM stopped answering after 1,240 rows. Those rows are in; nothing else changed.",
    steps: [
      ...steps.slice(0, 3),
      { id: "import", label: "Import contacts", status: "failed", detail: "CRM timed out at row 1,241" },
      { id: "list", label: "Add to the Q4 webinar list", status: "pending" },
      { id: "notify", label: "Notify contact owners", status: "pending" },
    ],
  },
};
