// name → JSON Schema, filled by defineComponent. Tiny on purpose: the checker that reads it (schema-check.ts) is only
// bundled with validate() and the development checks.
export type Schema = Record<string, any>;
export const schemaRegistry = new Map<string, Schema>();
