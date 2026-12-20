import type { TimelineData } from "./types.ts";
export const fixtures: Record<"default", TimelineData> = {
  default: {
    title: "EU rollout · Globex Retail",
    subtitle: "Deal activity · $72,000 · Negotiation",
    icon: "briefcase",
    events: [
      { id: "ev_311", kind: "comment", actor: "Dana Ortiz", action: "left a comment", at: "2026-11-20T14:46:00Z", detail: "Legal signed off on the DPA. Procurement still owes us the PO number; they said Thursday." },
      { id: "ev_310", kind: "email", actor: "Sam Patel", action: "emailed Erin Walsh", at: "2026-11-20T12:50:00Z", detail: "Revised order form for the EU rollout (v3)", link: { label: "Open email", href: "/emails/ev_310" } },
      { id: "ev_309", kind: "status", actor: "Dana Ortiz", action: "moved the deal to Negotiation", at: "2026-11-20T12:05:00Z", changes: [{ field: "Stage", from: "Proposal", to: "Negotiation" }] },
      { id: "ev_305", kind: "updated", actor: "Dana Ortiz", action: "updated 2 fields", at: "2026-11-19T14:40:00Z", changes: [{ field: "Amount", from: "$64,000", to: "$72,000" }, { field: "Close date", from: "Dec 12", to: "Nov 30" }] },
      { id: "ev_302", kind: "call", actor: "Sam Patel", action: "logged a call with Erin Walsh", at: "2026-11-19T12:15:00Z", detail: "32 min. Walked through the Berlin and Lyon rollout. Erin wants the EU data residency terms in writing before legal review.", link: { label: "Open call notes", href: "/calls/ev_302" } },
      { id: "ev_298", kind: "system", action: "at-risk flag cleared after Globex Retail replied", at: "2026-11-18T14:02:00Z" },
      { id: "ev_296", kind: "email", actor: "Erin Walsh", action: "replied to Sam Patel", at: "2026-11-17T12:48:00Z", detail: "Re: EU rollout pricing" },
      { id: "ev_291", kind: "comment", actor: "Lee Kim", action: "left a comment", at: "2026-11-16T14:20:00Z", detail: "Looping in solutions engineering for the SSO question." },
      { id: "ev_288", kind: "updated", actor: "Sam Patel", action: "changed the owner", at: "2026-11-15T12:05:00Z", changes: [{ field: "Owner", from: "Lee Kim", to: "Dana Ortiz" }] },
      { id: "ev_280", kind: "created", actor: "Lee Kim", action: "created the deal", at: "2026-11-11T13:30:00Z", changes: [{ field: "Amount", to: "$64,000" }, { field: "Stage", to: "Discovery" }] },
      { id: "ev_279", kind: "system", action: "lead assigned to Lee Kim by the EMEA routing rule", at: "2026-11-11T13:12:00Z" },
    ],
    link: { label: "Open deal", href: "/deals/deal_801" },
  },
};
