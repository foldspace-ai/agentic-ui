// A compact validator for the JSON Schema subset gen-schemas produces from each component's Data type.
// Not a JSON Schema engine: type, properties, required, items, min/maxItems, enum, const, anyOf/oneOf, $ref,
// minimum/maximum, minLength, and format "safe-url".
import { safeUrl } from "./dom.ts";

import type { Schema } from "./schema-registry.ts";

export interface Issue { path: string; message: string }
export type { Schema };

const article: Record<string, string> = {
  string: "a string", number: "a number", integer: "an integer", boolean: "a boolean", object: "an object", array: "an array", null: "null",
};
const kindOf = (v: unknown) => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v);

function typeMatches(type: string, v: unknown): boolean {
  switch (type) {
    case "integer": return typeof v === "number" && Number.isInteger(v);
    case "number": return typeof v === "number" && Number.isFinite(v);
    case "object": return v !== null && typeof v === "object" && !Array.isArray(v);
    case "array": return Array.isArray(v);
    case "null": return v === null;
    default: return typeof v === type;
  }
}

const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} or ${xs.at(-1)}`);

export function validateSchema(root: Schema, data: unknown, base = "data"): Issue[] {
  const issues: Issue[] = [];
  const resolve = (s: Schema): Schema => {
    let cur = s;
    for (let i = 0; cur?.$ref && i < 20; i++) {
      const path = String(cur.$ref).replace(/^#\//, "").split("/");
      cur = path.reduce<any>((o, k) => o?.[decodeURIComponent(k)], root) ?? {};
    }
    return cur ?? {};
  };

  const check = (schema: Schema, v: unknown, path: string, out: Issue[]): void => {
    const s = resolve(schema);
    const add = (message: string): void => { out.push({ path, message }); };
    if (v === undefined) return add("is missing");
    const branches: Schema[] | undefined = s.anyOf ?? s.oneOf;
    if (branches) {
      const tries = branches.map((b) => { const o: Issue[] = []; check(b, v, path, o); return o; });
      if (tries.some((t) => t.length === 0)) return;
      const sameType = branches.findIndex((b) => {
        const r = resolve(b);
        const types = r.type ? [].concat(r.type) : r.const !== undefined ? [kindOf(r.const)] : [];
        return types.some((t) => typeMatches(t, v));
      });
      if (sameType >= 0) return void out.push(...tries[sameType]!);
      const names = branches.flatMap((b) => { const r = resolve(b); return r.type ? [].concat(r.type) : r.const !== undefined ? [JSON.stringify(r.const)] : []; });
      return add(`should be ${list([...new Set(names)].map((t) => article[t] ?? t))}, got ${kindOf(v)}`);
    }
    if (s.type) {
      const types: string[] = [].concat(s.type);
      if (!types.some((t) => typeMatches(t, v))) return add(`should be ${list(types.map((t) => article[t] ?? t))}, got ${kindOf(v)}`);
    }
    if (s.const !== undefined && v !== s.const) return add(`should be ${JSON.stringify(s.const)}`);
    if (s.enum && !s.enum.includes(v)) return add(`should be one of ${s.enum.map((e: unknown) => JSON.stringify(e)).join(", ")}`);
    if (typeof v === "number") {
      if (s.minimum != null && v < s.minimum) add(`should be at least ${s.minimum}`);
      if (s.maximum != null && v > s.maximum) add(`should be at most ${s.maximum}`);
    }
    if (typeof v === "string") {
      if (s.minLength != null && v.length < s.minLength) add(s.minLength === 1 ? "should not be empty" : `should have at least ${s.minLength} characters`);
      if (s.format === "safe-url" && safeUrl(v) == null) add("is not a safe URL (http, https, mailto, tel or a path); it is dropped");
    }
    if (Array.isArray(v)) {
      if (s.maxItems != null && v.length > s.maxItems) add(`has ${v.length} items; at most ${s.maxItems} are shown, the rest are cut`);
      if (s.minItems != null && v.length < s.minItems) add(`has ${v.length} item${v.length === 1 ? "" : "s"}; at least ${s.minItems} ${s.minItems === 1 ? "is" : "are"} needed`);
      if (s.items) v.slice(0, s.maxItems ?? v.length).forEach((item, i) => check(s.items, item, `${path}[${i}]`, out));
    }
    if (typeMatches("object", v) && (s.properties || s.required)) {
      const obj = v as Record<string, unknown>;
      for (const key of s.required ?? []) if (obj[key] === undefined) out.push({ path: `${path}.${key}`, message: "is missing" });
      for (const [key, sub] of Object.entries<Schema>(s.properties ?? {})) if (obj[key] !== undefined) check(sub, obj[key], `${path}.${key}`, out);
    }
  };

  check(root, data, base, issues);
  return issues;
}
