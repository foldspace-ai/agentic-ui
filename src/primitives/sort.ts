// The order of a table's rows (internal: DataTable, ReportCanvas).
export type Dir = "asc" | "desc";

function collator(locale: string | undefined): Intl.Collator {
  const options = { numeric: true, sensitivity: "base" } as const;
  try { return new Intl.Collator(locale, options); } catch { return new Intl.Collator(undefined, options); }
}

/** The places of the keys, in order: numbers by size, texts by the locale. No key is last either way; equal ones stay as they were. */
export function sortOrder(keys: readonly (string | number | undefined)[], dir: Dir, locale?: string): number[] {
  const text = collator(locale);
  return keys.map((_, i) => i).sort((a, b) => {
    const x = keys[a], y = keys[b];
    if (x === undefined || y === undefined) return x === y ? a - b : x === undefined ? 1 : -1;
    const d = typeof x === "number" && typeof y === "number" ? x - y : text.compare(String(x), String(y));
    return (dir === "asc" ? d : -d) || a - b;
  });
}
