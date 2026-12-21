// The sequence lives on the document (a Symbol.for key, so it isn't enumerable and every copy finds the same one): two
// copies or versions of the library on one page never hand out the same id. Called at render, never on import.
const KEY = Symbol.for("@foldspace_npm/agentic-ui:ids");
let n = 0;
/** A document-unique id for label/for and aria-* wiring. */
export const uid = (prefix = "aui") => {
  const doc = typeof document !== "undefined" ? (document as unknown as Record<symbol, number | undefined>) : undefined;
  const next = doc ? (doc[KEY] = (doc[KEY] ?? 0) + 1) : ++n;
  return `${prefix}-${next.toString(36)}`;
};
