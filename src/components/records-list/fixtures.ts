import type { RecordsListData } from "./types.ts";
export const fixtures: Record<"default" | "tickets", RecordsListData> = {
  default: {
    title: "Deals closing this month",
    subtitle: "Your pipeline · November",
    icon: "briefcase",
    records: [
      { id: "deal_812", title: "Fleet expansion", avatar: "Acme Logistics", meta: "Acme Logistics · closes Nov 28", value: 48000, format: { style: "currency" }, status: { label: "Commit", tone: "success" }, href: "/deals/deal_812" },
      { id: "deal_794", title: "2027 renewal", avatar: "Northwind Health", meta: "Northwind Health · closes Nov 29", value: 126500, format: { style: "currency" }, status: { label: "Negotiation", tone: "primary" }, href: "/deals/deal_794" },
      { id: "deal_801", title: "EU rollout", avatar: "Globex Retail", meta: "Globex Retail · no reply in 9 days", value: 72000, format: { style: "currency" }, status: { label: "At risk", tone: "error" }, href: "/deals/deal_801" },
      { id: "deal_820", title: "Analytics add-on", avatar: "Initech", meta: "Initech · closes Nov 30", value: 18400, format: { style: "currency" }, status: { label: "Proposal" }, href: "/deals/deal_820" },
      { id: "deal_787", title: "Platform upgrade", avatar: "Umbrella Labs", meta: "Umbrella Labs · closes Nov 30", value: 33900, format: { style: "currency" }, status: { label: "Negotiation", tone: "primary" }, href: "/deals/deal_787" },
    ],
    total: 12,
    noun: "deals",
    allHref: "/deals?closing=this-month",
    footnote: "Sorted by close date",
  },
  tickets: {
    title: "Your open tickets",
    subtitle: "Oldest first",
    icon: "inbox",
    avatarShape: "circle",
    records: [
      { id: "T-4821", title: "Export to CSV times out on large reports", avatar: "Sam Patel", meta: "T-4821 · Acme Logistics · 2 h ago", status: { label: "Urgent", tone: "error" }, href: "/tickets/4821" },
      { id: "T-4817", title: "SSO sign-in loops back to the login page", avatar: "Lee Kim", meta: "T-4817 · Northwind Health · 5 h ago", status: { label: "High", tone: "warning" }, href: "/tickets/4817" },
      { id: "T-4809", title: "Invoice PDF shows the old VAT number", avatar: "Ana Silva", meta: "T-4809 · Globex Retail · yesterday", status: { label: "Waiting on customer" }, href: "/tickets/4809" },
    ],
    total: 3,
    noun: "tickets",
  },
};
