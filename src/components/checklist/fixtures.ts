import type { ChecklistData } from "./types.ts";

export const fixtures: Record<"default" | "quantities" | "invite", ChecklistData> = {
  default: {
    title: "Add to the order",
    subtitle: "From the invoice you sent",
    items: [
      { id: "ridge-cap", label: "Ridge cap shingles", meta: "42 ft", checked: true },
      { id: "drip-edge", label: "Drip edge, white", meta: "120 ft", checked: true },
      { id: "water-shield", label: "Ice and water shield", meta: "3 rolls", checked: true },
      { id: "underlayment", label: "Synthetic underlayment", meta: "4 rolls", checked: true },
      { id: "pipe-boot", label: "Pipe boot, 3 in", meta: "2 pcs", disabled: true, reason: "Not in the price list" },
      { id: "starter", label: "Starter strip", meta: "110 ft", checked: true },
      { id: "nails", label: "Coil nails", meta: "2 boxes", checked: true },
      { id: "flashing", label: "Step flashing", meta: "30 pcs" },
      { id: "vent", label: "Ridge vent", meta: "40 ft", checked: true },
    ],
    submitLabel: "Add {count} items",
    submitOneLabel: "Add 1 item",
    busyLabel: "Adding…",
    doneText: "{count} items added",
    doneOneText: "1 item added",
    cancelledText: "Nothing was added.",
  },
  quantities: {
    title: "What should we reorder?",
    note: "I ticked what runs out this month, with the amount you usually order.",
    value: { type: "number", label: "Quantity", min: 1, max: 500 },
    items: [
      { id: "cups", label: "Paper cups, 250 ml", meta: "80 left", checked: true, value: 200 },
      { id: "lids", label: "Lids", meta: "60 left", checked: true, value: 200 },
      { id: "napkins", label: "Napkins", meta: "900 left", value: 100 },
      { id: "filters", label: "Coffee filters", meta: "12 left", checked: true, value: 50 },
    ],
    submitLabel: "Reorder {count}",
    doneText: "{count} products reordered",
    doneOneText: "1 product reordered",
  },
  invite: {
    title: "Invite the team",
    max: 3,
    value: { type: "select", label: "Role", options: [{ value: "member", label: "Member" }, { value: "admin", label: "Admin" }, { value: "viewer", label: "Viewer" }] },
    items: [
      { id: "priya", label: "Priya Raman", checked: true, value: "admin" },
      { id: "tom", label: "Tom Alvarez", value: "member" },
      { id: "grace", label: "Grace Kim", value: "member" },
      { id: "noah", label: "Noah Fischer", disabled: true, reason: "Already a member" },
      { id: "dana", label: "Dana Ortiz", value: "viewer" },
    ],
    submitLabel: "Invite {count}",
    doneText: "{count} people invited",
    doneOneText: "1 person invited",
  },
};
