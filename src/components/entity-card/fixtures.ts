import type { EntityCardData } from "./types.ts";
export const fixtures: Record<"default" | "contact", EntityCardData> = {
  default: {
    id: "acc_10482",
    kind: "Account",
    name: "Acme Logistics",
    subtitle: "Freight and logistics · Chicago, IL",
    status: { label: "Active customer", tone: "success" },
    fields: [
      { label: "ARR", value: 184000, format: { style: "currency" }, icon: "dollar", hint: "+18% this year" },
      { label: "Plan", value: "Enterprise", icon: "star", hint: "annual" },
      { label: "Seats", value: "240 of 250", icon: "users", hint: "96% used", meter: 96, tone: "warning" },
      { label: "Renews", value: "Mar 14, 2027", icon: "calendar", hint: "in 108 days" },
      { label: "Health score", value: 82, icon: "shield", hint: "of 100", meter: 82, tone: "success" },
      { label: "Website", value: "acme.example", icon: "globe", href: "https://acme.example" },
    ],
    tags: ["Logistics", "Multi-region", "Priority support"],
    owner: { name: "Dana Ortiz", role: "Account owner" },
    links: [{ id: "open", label: "Open account", href: "/accounts/acc_10482" }],
  },
  contact: {
    id: "con_2291",
    kind: "Contact",
    name: "Priya Raman",
    subtitle: "VP Operations · Acme Logistics",
    avatarShape: "circle",
    status: { label: "Champion", tone: "primary" },
    fields: [
      { label: "Email", value: "priya@acme.example", icon: "mail", href: "mailto:priya@acme.example", wide: true },
      { label: "Phone", value: "+1 312 555 0148", icon: "phone", href: "tel:+13125550148" },
      { label: "Last contact", value: "3 days ago", icon: "clock", hint: "call" },
      { label: "Open deals", value: 2, icon: "briefcase", hint: "$174,000" },
      { label: "Time zone", value: "Central", icon: "globe", hint: "UTC-6" },
    ],
    links: [{ id: "email", label: "Email", icon: "mail", href: "mailto:priya@acme.example" }, { id: "open", label: "Open contact", primary: true, href: "/contacts/con_2291" }],
  },
};
