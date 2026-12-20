// Numbers and dates with Intl, in the component's resolved locale.
import type { FormatApi, NumberFormat } from "./types.ts";

const STYLES = new Set(["currency", "percent", "compact", "number"]);

/** timeZone: dates in it, not in the reader's (the server doesn't know theirs, and must draw what the browser draws first). */
export function createFormat(locale: string, timeZone?: string): FormatApi {
  const loc = safeLocale(locale);
  const zone = timeZone ? { timeZone } : {};
  // One formatter per format: making one costs far more than using it, and a table or an axis has many numbers.
  const made = new Map<string, Intl.NumberFormat>();
  const formatter = (opts: Intl.NumberFormatOptions): Intl.NumberFormat => {
    const key = JSON.stringify(opts);
    let f = made.get(key);
    if (!f) made.set(key, (f = new Intl.NumberFormat(loc, opts)));
    return f;
  };
  /** Money with no cents once it is rounded to the currency's own. Without `digits` it is "$52,000", and the rest "$4.40". */
  const whole = (value: number, currency: string) => Number.isInteger(value)
    || Number.isInteger(Number(value.toFixed(formatter({ style: "currency", currency }).resolvedOptions().maximumFractionDigits)));
  const number = (value: number, format: NumberFormat | undefined, short: boolean): string => {
    if (typeof value !== "number" || Number.isNaN(value)) return String(value ?? "–");
    // The format comes from data: anything wrong in it is dropped (Intl throws on a bad digits or currency).
    const f = (format && typeof format === "object" ? format : {}) as Record<string, unknown>;
    const style = typeof f.style === "string" && STYLES.has(f.style) ? f.style : "number";
    const currency = typeof f.currency === "string" && /^[a-z]{3}$/i.test(f.currency) ? f.currency : "USD";
    const digits = short ? 3 : Number.isInteger(f.digits) && (f.digits as number) >= 0 && (f.digits as number) <= 20 ? (f.digits as number) : undefined;
    const opts: Intl.NumberFormatOptions = style === "currency" ? { style: "currency", currency, ...(digits !== undefined ? { maximumFractionDigits: digits } : whole(value, currency) && { maximumFractionDigits: 0 }) }
      : style === "percent" ? { style: "percent", maximumFractionDigits: digits ?? 1 }
      : style === "compact" ? { notation: "compact", maximumFractionDigits: digits ?? 1 }
      : { maximumFractionDigits: digits ?? 0 };
    if (short) Object.assign(opts, { notation: "compact", minimumFractionDigits: 0 });
    try {
      return formatter(opts).format(style === "percent" ? value / 100 : value);
    } catch {
      try {
        return formatter({ maximumFractionDigits: digits ?? 0 }).format(value);
      } catch {
        return String(value);
      }
    }
  };
  return {
    number: (value, format) => number(value, format, false),
    short: (value, format) => number(value, format, true),
    date(value: string | number | Date, options: object = {}): string {
      const d = value instanceof Date ? value : new Date(value);
      if (Number.isNaN(d.getTime())) return String(value);
      const { time = false, year, ...intl } = options as { time?: boolean; year?: boolean | string } & Intl.DateTimeFormatOptions;
      if (Object.keys(intl).length || typeof year === "string") return new Intl.DateTimeFormat(loc, { ...zone, ...intl, ...(typeof year === "string" ? { year } : {}) } as Intl.DateTimeFormatOptions).format(d);
      const showYear = year ?? d.getFullYear() !== new Date().getFullYear();
      return new Intl.DateTimeFormat(loc, {
        ...zone, month: "short", day: "numeric", ...(showYear ? { year: "numeric" } : {}), ...(time ? { hour: "numeric", minute: "2-digit" } : {}),
      }).format(d);
    },
    relative(value: string | number | Date): string {
      const d = value instanceof Date ? value : new Date(value);
      if (Number.isNaN(d.getTime())) return String(value);
      const rtf = new Intl.RelativeTimeFormat(loc, { numeric: "auto" });
      const steps: [Intl.RelativeTimeFormatUnit, number][] = [["second", 60], ["minute", 60], ["hour", 24], ["day", 7], ["week", 4.35], ["month", 12], ["year", Infinity]];
      let v = (d.getTime() - Date.now()) / 1000;
      for (const [unit, size] of steps) {
        const r = Math.round(v);
        if (Math.abs(r) < size) return rtf.format(r, unit);
        v /= size;
      }
      return this.date(d);
    },
  };
}

/** A locale Intl accepts; a bad tag falls back to the runtime's default instead of throwing. */
function safeLocale(locale: string): string | undefined {
  try {
    return Intl.getCanonicalLocales(locale)[0];
  } catch {
    return undefined;
  }
}
