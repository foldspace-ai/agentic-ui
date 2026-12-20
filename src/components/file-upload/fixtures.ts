import type { FileUploadData } from "./types.ts";

export const fixtures: Record<"default" | "template" | "photo", FileUploadData> = {
  default: {
    title: "Files for the report",
    accept: ".pdf,.png,.csv",
    maxSize: 20_000_000,
    maxFiles: 5,
  },
  template: {
    title: "Your price list",
    subtitle: "One row per product",
    note: "I read the name, the unit and the price. Empty rows are fine.",
    accept: ".csv,.xlsx",
    maxSize: 5_000_000,
    maxFiles: 1,
    template: { label: "Download the template", href: "/templates/price-list.csv" },
    submitLabel: "Read the list",
    busyLabel: "Reading…",
    doneText: "Price list added",
  },
  photo: {
    title: "A photo of the damage",
    note: "Stand about two meters away, so the whole area is in the picture.",
    accept: "image/*",
    maxSize: 12_000_000,
    maxFiles: 3,
  },
};
