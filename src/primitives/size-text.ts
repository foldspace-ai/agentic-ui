// File sizes as a person reads them.
const UNITS = ["byte", "kilobyte", "megabyte", "gigabyte"] as const;

/** In the locale: "8.4 MB". of: how much of it is done, in the same unit: "5.4". */
export function sizes(bytes: number, locale: string | undefined, of = 0): { size: string; done: string } {
  const step = Math.min(UNITS.length - 1, bytes < 1 ? 0 : Math.floor(Math.log10(bytes) / 3));
  const write = (options: Intl.NumberFormatOptions, n: number) => {
    const all = { maximumFractionDigits: step > 1 ? 1 : 0, ...options };
    try { return new Intl.NumberFormat(locale, all).format(n); } catch { return new Intl.NumberFormat(undefined, all).format(n); }
  };
  const unit = 1000 ** step;
  // "980 B" where a locale's short name is "980 byte".
  return { size: step ? write({ style: "unit", unit: UNITS[step], unitDisplay: "short" }, bytes / unit) : `${write({}, bytes)} B`, done: write({}, (bytes * of) / unit) };
}
