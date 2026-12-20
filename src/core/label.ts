// A label's text, shared by the live components (ctx.label) and the React server skeletons. No DOM.

/** A label value as text: a string with "{0}" / "{name}" placeholders filled from args, or a function called with them. */
export function labelText(v: unknown, args: unknown[]): string {
  if (typeof v === "function") return String(v(...args));
  const params = args[0] && typeof args[0] === "object" ? (args[0] as Record<string, unknown>) : undefined;
  return String(v).replace(/\{(\w+)\}/g, (m, name: string) =>
    params && name in params ? String(params[name]) : /^\d+$/.test(name) && args[+name] !== undefined ? String(args[+name]) : m);
}
