// validate(): what is wrong with a component's data, as { path, message } with JSON paths ("data.metrics[1].label").
// The same list the development warnings print. Works in production: it brings its own schemas and checker. Driven by the JSON Schema generated from each component's Data type.
import { schemas } from "./schemas.gen.ts";
import { validateSchema, type Issue } from "./schema-check.ts";
import { schemaRegistry } from "./schema-registry.ts";
import type { Component } from "./types.ts";

export type { Issue } from "./schema-check.ts";

export function validate(component: string | Component<any>, data: unknown): Issue[] {
  const name = typeof component === "string" ? component : component?.name;
  const schema = schemaRegistry.get(name) ?? (schemas as Record<string, object>)[name];
  if (!schema) return [{ path: "", message: `Unknown component "${name}"` }];
  return validateSchema(schema, data);
}
