// Test helpers (independent of the library's own color code, so a bug there can't hide here).

function rgb(color: string): [number, number, number] {
  const c = color.trim().toLowerCase();
  let m = /^#([0-9a-f]{3})$/.exec(c);
  if (m) return [...m[1]!].map((x) => parseInt(x + x, 16)) as [number, number, number];
  m = /^#([0-9a-f]{6})/.exec(c);
  if (m) return [0, 2, 4].map((i) => parseInt(m![1]!.slice(i, i + 2), 16)) as [number, number, number];
  const n = /^rgba?\(([^)]+)\)$/.exec(c);
  if (n) return n[1]!.split(/[ ,/]+/).slice(0, 3).map(Number) as [number, number, number];
  throw new Error(`can't read color ${color}`);
}

function luminance(color: string): number {
  const [r, g, b] = rgb(color).map((x) => {
    const s = x / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio. */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

/** Collects console.warn calls for the duration of fn. */
export async function captureWarnings(fn: () => unknown | Promise<unknown>): Promise<string[]> {
  const original = console.warn;
  const seen: string[] = [];
  console.warn = (...args: unknown[]) => { seen.push(args.map(String).join(" ")); };
  try { await fn(); } finally { console.warn = original; }
  return seen;
}

export function click(el: Element | null | undefined): void {
  if (!el) throw new Error("nothing to click");
  el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, composed: true }));
}

export const tick = () => new Promise<void>((r) => setTimeout(r, 0));
