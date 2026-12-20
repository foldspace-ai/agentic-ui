import { fixtures } from "../../src/components/table-canvas/fixtures.ts";
import type { TableCanvasData, TableCanvasProps } from "../../src/components/table-canvas/types.ts";
import type { Example } from "./types.ts";

const contacts = fixtures.default;

const prices: TableCanvasData = {
  canvasTitle: "New prices",
  eyebrow: "Price list",
  title: "Prices from January 1",
  intro: "I raised every price by 4% and rounded it. Change what you want before it goes live.",
  noun: ["price", "prices"],
  submitLabel: "Publish {n} prices",
  columns: [
    { id: "sku", label: "Code", required: true, unique: true, width: 110 },
    { id: "product", label: "Product", required: true },
    { id: "old", label: "Price now", type: "number" },
    { id: "price", label: "New price", type: "number", required: true },
    { id: "unit", label: "Sold by", type: "select", options: ["Piece", "Box", "Pallet"] },
  ],
  rows: [
    { id: "p1", sku: "BX-100", product: "Shipping box, S", old: "1.20", price: "1.25", unit: "Piece" },
    { id: "p2", sku: "BX-200", product: "Shipping box, M", old: "1.80", price: "1.85", unit: "Piece" },
    { id: "p3", sku: "BX-300", product: "Shipping box, L", old: "2.60", price: "2.70", unit: "Piece" },
    { id: "p4", sku: "TP-010", product: "Packing tape", old: "24.00", price: "25.00", unit: "Box" },
    { id: "p5", sku: "LB-055", product: "Label rolls, 100 mm", old: "38.50", price: "40.00", unit: "Box" },
    { id: "p6", sku: "WR-001", product: "Stretch wrap", old: "310.00", price: "322.00", unit: "Pallet" },
  ],
};

/** The last screen says "imported" unless you give it your own word. */
const labels = { submitted: "{count} {noun} published" };

export const examples: Example<TableCanvasProps>[] = [
  {
    id: "import",
    title: "Clean up a list before it goes in",
    when: "A file with 24 contacts, and some have a missing email or a country written differently. What needs a fix is marked; the user fixes it, or asks the agent to.",
    ask: "Import the leads from the trade show",
    say: "A few rows need a fix first. I marked them.",
    tryIt: "Change a cell to see what your app gets.",
    props: { data: contacts },
  },
  {
    id: "prices",
    title: "Check what the agent prepared",
    when: "Nothing is wrong here. The agent worked out the new prices, and the user looks them over and changes two before they go live.",
    ask: "Raise our prices by 4% from January",
    say: "I worked them out. Check them before they go live.",
    tryIt: "Press Publish 6 prices to see what your app gets.",
    props: { data: prices, labels },
  },
  {
    id: "submitted",
    title: "Already sent",
    when: "The user opens the table again after the rows went in. Its data says so, and it shows its last screen with the link to them.",
    ask: "Are the new prices in?",
    say: "Yes, you sent them. They start on January 1.",
    tryIt: "Press the button on the last screen to see what your app gets.",
    props: { data: { ...prices, submitted: { count: 6, at: "2026-11-23T10:00:00Z", url: "/prices?from=2027-01-01" } }, labels },
  },
];
