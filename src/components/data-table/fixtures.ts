import type { DataTableData, TableCell } from "./types.ts";

const invoice = (customer: string, due: string, amount: number, status: string): Record<string, TableCell> => ({ customer, due, amount, status });

export const fixtures: Record<"default", DataTableData> = {
  default: {
    title: "Unpaid invoices",
    subtitle: "23 invoices · $289,850 outstanding",
    icon: "doc",
    columns: [
      { id: "customer", label: "Customer" },
      { id: "due", label: "Due", type: "date" },
      { id: "amount", label: "Amount", type: "currency" },
      { id: "status", label: "Status", type: "status", tones: { Overdue: "error", "Due soon": "warning", "Partly paid": "primary" } },
    ],
    rows: [
      invoice("Acme Logistics", "2026-10-28", 12400, "Overdue"),
      invoice("Northwind Health", "2026-11-02", 38250, "Overdue"),
      invoice("Globex Retail", "2026-11-09", 6800, "Overdue"),
      invoice("Initech", "2026-11-14", 21000, "Partly paid"),
      invoice("Umbrella Labs", "2026-11-18", 4950, "Overdue"),
      invoice("Vandelay Imports", "2026-11-21", 15600, "Overdue"),
      invoice("Bluebird Dental", "2026-11-27", 2340, "Due soon"),
      invoice("Summit Freight", "2026-11-29", 9875, "Due soon"),
      invoice("Riverbend Clinics", "2026-11-30", 27400, "Due soon"),
      invoice("Copperline Energy", "2026-12-02", 11200, "Due soon"),
      invoice("Harbor & Pine", "2026-12-03", 3150, "Due soon"),
      invoice("Lumen Analytics", "2026-12-05", 18900, "Sent"),
      invoice("Oakridge Schools", "2026-12-08", 7420, "Sent"),
      invoice("Brightpath Travel", "2026-12-10", 5600, "Partly paid"),
      invoice("Fernway Foods", "2026-12-12", 13300, "Sent"),
      invoice("Ironclad Security", "2026-12-15", 9100, "Sent"),
      invoice("Meridian Legal", "2026-12-17", 4275, "Sent"),
      invoice("Northstar Media", "2026-12-19", 22500, "Sent"),
      invoice("Pinecrest Realty", "2026-12-22", 3880, "Sent"),
      invoice("Quill Publishing", "2026-12-28", 6150, "Sent"),
      invoice("Redwood Robotics", "2027-01-04", 31700, "Sent"),
      invoice("Silverline Telecom", "2027-01-09", 8640, "Sent"),
      invoice("Tidewater Marine", "2027-01-15", 5420, "Sent"),
    ],
    sortBy: "due",
    sortDir: "asc",
  },
};
