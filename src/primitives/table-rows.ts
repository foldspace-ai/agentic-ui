// The rows of a table an article or a canvas holds (internal: ArticleCanvas and CustomCanvas).

/** The most rows shown; the rest stay in the data. */
export const MAX_ROWS = 100;
/** Text, or a number the agent sent as one. */
const words = (v: unknown): string => (typeof v === "string" ? v.replace(/\r\n?/g, "\n") : typeof v === "number" && Number.isFinite(v) ? String(v) : "");

/** Rows that are all as long as the longest; what isn't a row is dropped. [] when there is no cell. */
export function readRows(raw: unknown): string[][] {
  const rows = (Array.isArray(raw) ? raw.slice(0, MAX_ROWS) : []).filter(Array.isArray).map((r: unknown[]) => r.map(words));
  const width = Math.max(0, ...rows.map((r) => r.length));
  return width ? rows.map((r) => [...r, ...Array<string>(width - r.length).fill("")]) : [];
}
/** The rows as they go back to the app: with the ones that weren't shown. */
export const allRows = (rows: string[][], raw: unknown): string[][] => [...rows, ...(Array.isArray(raw) ? (raw as string[][]).slice(MAX_ROWS) : [])];
/** "row:column" of a cell. */
export const placeIn = (cell: string): [number, number] => cell.split(":").map(Number) as [number, number];
/** The rows with one cell changed. */
export const setCell = (rows: string[][], cell: string, value: string): string[][] => {
  const [r, c] = placeIn(cell);
  return rows.map((row, n) => (n === r ? row.map((x, m) => (m === c ? value : x)) : row));
};
