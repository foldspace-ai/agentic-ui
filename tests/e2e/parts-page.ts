// A page with one part (src/primitives) in an .aui root, from the built files, as an app would use it alone.
import type { Page } from "@playwright/test";

export interface PartPage { mode?: "light" | "dark"; dir?: "ltr" | "rtl"; width?: number; lang?: string }

/** Runs `code` (it returns the part's element; P is window.AgenticUI, calls an array to push to) and puts the result between two buttons. */
export async function openPart(page: Page, code: string, { mode = "light", dir = "ltr", width = 412, lang = "en-US" }: PartPage = {}): Promise<void> {
  await page.goto("/tests/fixtures/frame-typing/index.html");
  await page.setContent(`<!doctype html><html lang="${lang}" dir="${dir}"><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>Part</title></head>
    <body style="margin: 8px; background: ${mode === "dark" ? "#14171d" : "#fff"}"><main><button id="before">Before</button>
    <div id="box" style="max-width: ${width}px"><div class="aui" id="app"></div></div><button id="after">After</button></main></body></html>`);
  await page.addStyleTag({ path: "dist/agentic-ui.css" });
  await page.addScriptTag({ path: "dist/cdn/agentic-ui.js" });
  await page.evaluate(`{ const P = AgenticUI, calls = (window.calls = []);
    P.applyTheme(document.documentElement, { mode: "${mode}", motion: "none" });
    const part = (() => { ${code} })(), card = document.createElement("div"); card.className = "aui-card";
    // A receipt is the card itself.
    document.getElementById("app").append(part.matches(".aui-receipt, .aui-canvas-card") ? part : (card.append(part), card)); } void 0`);
}

export const calls = (page: Page) => page.evaluate(() => (window as unknown as { calls: unknown[] }).calls);

const LIST = `(n) => { const ul = document.createElement("ul"); ul.style.cssText = "margin: 0; padding: 0; list-style: none";
  for (let i = 1; i <= n; i++) { const li = ul.appendChild(document.createElement("li")); li.textContent = "Ridge cap shingles, bundle " + i; li.style.padding = "8px 0"; } return ul; }`;

const FILES = `[{ id: "a", name: "site-photo-1.png", size: 2100000, status: "done" }, { id: "b", name: "inspection.pdf", size: 8400000, status: "uploading", progress: .64 },
  { id: "c", name: "sensor-export-of-the-whole-building-2026-12-17.csv", size: 1900000 }, { id: "d", name: "walkthrough.mov", status: "failed", retry: false, note: "Videos can't be read. Add a photo or a PDF instead." },
  { id: "e", name: "plan", size: 980, status: "failed", note: "The upload stopped." }]`;

const PEOPLE = `[{ value: "dana", label: "Dana Ortiz", hint: "Finance, replies in about 2 h" }, { value: "marcus", label: "Marcus Reed", hint: "Legal, replies in about 1 day" }, { value: "priya", label: "Priya Raman", hint: "Security, out until Monday", disabled: true },
  { value: "tom", label: "Tom Alvarez", hint: "Finance" }, { value: "grace", label: "Grace Kim", hint: "Legal" }, { value: "noah", label: "Noah Fischer" }, { value: "zoe", label: "Zoë Adams" }]`;

/** Each part in each state worth a look: the code that returns its element. */
export const PARTS: Record<string, Record<string, string>> = {
  ShowMore: {
    closed: `return P.ShowMore({ label: "Materials", total: 24, rows: ${LIST} });`,
    open: `return P.ShowMore({ label: "Materials", total: 24, notShown: 12, open: true, rows: ${LIST} });`,
  },
  Receipt: {
    done: `return P.Receipt({ title: "7 items added", text: "Order #1042 now has 21 items.", link: { label: "Open", href: "/orders/1042" } });`,
    unknown: `return P.Receipt({ status: "unknown", title: "We don't know if it was saved", text: "The server didn't answer. Check the deals list before trying again, so it isn't created twice.",
      actions: [P.Button({ label: "Check for me", variant: "primary" }), P.Button({ label: "Open deals" })] });`,
    failed: `return P.Receipt({ status: "failed", title: "Not sent", text: "The address doesn't exist." });`,
    cancelled: `return P.Receipt({ status: "cancelled", title: "Cancelled", text: "Nothing was added." });`,
    long: `return P.Receipt({ title: "Donaudampfschifffahrtsgesellschaftskapitänsmützenabzeichen hinzugefügt", text: "https://example.com/a/very/long/address/that/has/no/place/to/break/in/it/at/all/1234567890",
      link: { label: "Open the order", onClick() {} } });`,
  },
  CanvasCard: {
    closed: `return P.CanvasCard({ title: "Revenue, October 2026", line: "Oct 1 to Oct 31, 2026", onOpen: () => calls.push("open") });`,
    open: `return P.CanvasCard({ title: "Set up your workspace", line: "2 of 5 done", open: true, onOpen: () => calls.push("open") });`,
    long: `return P.CanvasCard({ title: "Donaudampfschifffahrtsgesellschaftskapitänsmützenabzeichen, October 2026", line: "14 of 2,000 rows need a fix before they can be imported into the workspace", onOpen() {} });`,
    loading: `return P.CanvasCard({ title: "", loading: true });`,
  },
  SearchField: {
    empty: `return P.SearchField({ label: "Search 9 items" });`,
    typed: `return P.SearchField({ label: "Search 9 items", value: "ridge", found: 2, total: 9 });`,
    error: `return P.SearchField({ label: "Search 9 items", value: "ridge", error: "The search didn't answer. Try again in a moment." });`,
    off: `return P.SearchField({ label: "Search 9 items", disabled: true });`,
  },
  FileDrop: {
    empty: `return P.FileDrop({ label: "Files for the report", hint: "PDF, PNG or CSV, up to 20 MB each", onFiles() {} });`,
    files: `return P.FileDrop({ label: "Files for the report", hint: "Up to 20 MB each", files: ${FILES}, onFiles() {}, onRemove() {}, onRetry() {} });`,
    longHint: `return P.FileDrop({ label: "Files for the report", hint: "PDF, PNG, JPG, WebP, HEIC, CSV, XLSX or DOCX, up to 20 MB each and 100 MB together", files: ${FILES}.slice(0, 1), onFiles() {}, onRemove() {} });`,
    error: `return P.FileDrop({ label: "Files for the report", hint: "PDF, PNG or CSV, up to 20 MB each", error: "Add at least one file.", onFiles() {} });`,
    over: `const el = P.FileDrop({ label: "Files for the report", hint: "PDF, PNG or CSV, up to 20 MB each", onFiles() {} }); el.setAttribute("data-over", ""); return el;`,
    full: `return P.FileDrop({ label: "Files for the report", full: true, files: ${FILES}.slice(0, 3), onFiles() {}, onRemove() {} });`,
    off: `return P.FileDrop({ label: "Files for the report", disabled: true, files: ${FILES}.slice(0, 1), onFiles() {} });`,
  },
  Combobox: {
    closed: `return P.Combobox({ label: "Owner", value: "marcus", required: true, hint: "Who follows up with the customer", options: ${PEOPLE} });`,
    empty: `return P.Combobox({ label: "Owner", placeholder: "Search people", options: ${PEOPLE} });`,
    error: `return P.Combobox({ label: "Owner", placeholder: "Search people", error: "Choose an owner.", options: ${PEOPLE} });`,
  },
  DateRange: {
    set: `return P.DateRange({ label: "Period", from: "2026-12-01", to: "2026-12-17", hint: "Up to a year back" });`,
    wrong: `return P.DateRange({ label: "Period", from: "2026-12-10", to: "2026-12-02", required: true });`,
    error: `return P.DateRange({ label: "Period", error: "Choose a period." });`,
    off: `return P.DateRange({ label: "Period", from: "2026-12-01", disabled: true });`,
  },
  Tabs: {
    counts: `return P.Tabs({ label: "Invoices", selected: "open", tabs: [{ id: "all", label: "All", count: 143 }, { id: "open", label: "Open", count: 12 }, { id: "late", label: "Late", disabled: true }], panel: (id) => "The rows of " + id });`,
    many: `return P.Tabs({ label: "Report", tabs: ["Overview", "Materials", "Measurements", "Photos", "Labor", "Documents", "History"].map((label) => ({ id: label, label })), panel: (id) => id });`,
  },
  Pager: {
    middle: `return P.Pager({ label: "Invoices", page: 2, total: 143 });`,
    last: `return P.Pager({ label: "Invoices", page: 12346, total: 123456 });`,
    one: `return P.Pager({ label: "Invoices", page: 1, total: 7 });`,
    busy: `return P.Pager({ label: "Invoices", page: 2, total: 143, busy: true });`,
  },
  BeforeAfter: {
    all: `return P.BeforeAfter({ changes: [{ label: "Plan", from: "Starter", to: "Business" }, { label: "Price a month", from: 49, to: 129.5, format: { style: "currency", currency: "USD", digits: 2 } }, { label: "Backups", from: "Daily" }, { label: "Coupon", to: "SPRING-2026" }] });`,
    long: `return P.BeforeAfter({ changes: [{ label: "Donaudampfschifffahrtsgesellschaftskapitänsmützenabzeichen", from: "https://example.com/a/very/long/address/that/has/no/place/to/break", to: "The customer asked for a call back on Thursday before ten, not by email" }] });`,
  },
  DownloadButton: {
    idle: `return P.DownloadButton({ label: "Download CSV", filename: "invoices.csv", content: "a" });`,
    busy: `const el = P.DownloadButton({ label: "Download CSV", filename: "invoices.csv", content: () => new Promise(() => {}) }); el.querySelector("button").click(); return el;`,
    failed: `const el = P.DownloadButton({ label: "Download the report", filename: "report.pdf", content: () => { throw 0; } }); el.querySelector("button").click(); return el;`,
  },
};
