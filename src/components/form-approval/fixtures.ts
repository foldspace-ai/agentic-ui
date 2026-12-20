import type { FormApprovalData } from "./types.ts";
export const fixtures: Record<"default", FormApprovalData> = {
  default: {
    title: "New deal",
    subtitle: "Acme Logistics · from today's call",
    note: "I drafted this from your call notes. Check the highlighted fields, then create the deal.",
    fields: [
      { id: "name", label: "Deal name", value: "Acme Logistics: fleet expansion", aiFilled: true, required: true, wide: true },
      { id: "amount", label: "Amount", type: "number", value: 48000, prefix: "$", aiFilled: true, required: true, format: { style: "currency" } },
      {
        id: "stage", label: "Stage", type: "select", value: "proposal", aiFilled: true, required: true,
        options: [{ value: "discovery", label: "Discovery" }, { value: "proposal", label: "Proposal" }, { value: "negotiation", label: "Negotiation" }, { value: "won", label: "Closed won" }],
      },
      { id: "close", label: "Close date", type: "date", required: true, hint: "Not mentioned on the call" },
      { id: "owner", label: "Owner", type: "select", value: "me", options: [{ value: "me", label: "You" }, { value: "sam", label: "Sam Patel" }, { value: "lee", label: "Lee Kim" }] },
      { id: "contact", label: "Primary contact", type: "email", value: "dana@acme.example", aiFilled: true, wide: true },
      { id: "next", label: "Next step", type: "textarea", rows: 2, aiFilled: true, value: "Send revised pricing for 40 extra vehicles by Friday. Dana loops in procurement." },
    ],
    submitLabel: "Create deal",
    busyLabel: "Creating…",
    receipt: { title: "Deal created", subtitle: "Added to your pipeline · just now", fields: ["name", "amount", "stage", "close"], link: { label: "Open deal", href: "/deals/D-1042" } },
  },
};
