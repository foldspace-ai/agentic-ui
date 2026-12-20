import type { FormCanvasData } from "./types.ts";

const TERMS = [{ value: "net15", label: "Net 15" }, { value: "net30", label: "Net 30" }, { value: "net45", label: "Net 45" }, { value: "net60", label: "Net 60" }];

export const fixtures: Record<"default", FormCanvasData> = {
  default: {
    canvasTitle: "New vendor",
    title: "New vendor onboarding",
    intro: "Add Harbor Line Logistics as a vendor. I filled in what I found on their website and in your email thread. Fill in the rest, or ask me about any field.",
    sections: [
      {
        id: "company", title: "Company", icon: "building", description: "The vendor's legal details, as on their invoices.",
        fields: [
          { id: "legalName", label: "Legal name", required: true, wide: true },
          { id: "website", label: "Website", type: "url", placeholder: "company.com" },
          { id: "country", label: "Country", type: "select", required: true, options: ["United States", "United Kingdom", "Germany", "Netherlands", "Canada"] },
          { id: "taxId", label: "Tax ID", required: true, hint: "EIN, VAT or company number" },
          { id: "size", label: "Company size", type: "select", options: ["1–50", "51–200", "201–1,000", "1,000+"] },
        ],
      },
      {
        id: "contact", title: "Primary contact", icon: "user", description: "Who you talk to about orders and invoices.",
        fields: [
          { id: "contactName", label: "Full name", required: true },
          { id: "contactRole", label: "Role" },
          { id: "contactEmail", label: "Email", type: "email", required: true },
          { id: "contactPhone", label: "Phone", type: "tel", placeholder: "+44 20 7946 0000" },
        ],
      },
      {
        id: "payment", title: "Payment", icon: "dollar",
        fields: [
          { id: "terms", label: "Payment terms", type: "select", required: true, options: TERMS },
          { id: "currency", label: "Currency", type: "select", required: true, options: ["USD", "GBP", "EUR", "CAD"] },
          { id: "spend", label: "Expected yearly spend", type: "number", prefix: "$", format: { style: "currency" } },
          { id: "remitEmail", label: "Remittance email", type: "email", required: true, hint: "Where payment notices go" },
          { id: "billingAddress", label: "Billing address", type: "textarea", rows: 2 },
        ],
      },
      {
        id: "risk", title: "Risk and compliance", icon: "shield", description: "Decides whether security review is needed.",
        fields: [
          { id: "category", label: "Category", type: "select", required: true, options: ["Software", "Professional services", "Logistics", "Hardware", "Facilities"] },
          { id: "dataAccess", label: "Access to your data", type: "select", required: true, options: ["None", "Business contact data", "Customer data", "Employee data"] },
          { id: "notes", label: "Notes for the reviewer", type: "textarea", rows: 3, placeholder: "Anything the procurement team should know" },
        ],
      },
    ],
    values: {
      legalName: "Harbor Line Logistics Ltd.",
      website: "harborline.example",
      country: "United Kingdom",
      contactName: "Priya Raman",
      contactRole: "Account manager",
      contactEmail: "priya.raman@harborline.example",
      terms: "net30",
      currency: "GBP",
    },
    suggested: ["legalName", "website", "country", "contactName", "contactEmail", "terms", "currency"],
    submitLabel: "Submit vendor",
    busyLabel: "Submitting…",
    doneTitle: "Vendor submitted",
    doneText: "Procurement reviews new vendors within two working days. The agent can still read the form, but can't change it.",
    receiptFields: ["legalName", "country", "terms", "category"],
  },
};
