// The development checks of defineComponent: props that look wrong and data that doesn't match the component's schema.
// Only reached behind the NODE_ENV test (see dev.ts), so production bundles drop this file and the schema checker.
import { warn } from "./dev.ts";
import { validateSchema } from "./schema-check.ts";
import { schemaRegistry } from "./schema-registry.ts";
import { viewKind } from "./state.ts";
import type { BaseProps } from "./types.ts";

export interface DevMemo { warnedBoth: boolean; lastChecked: unknown }

export function devChecks(name: string, knownLabels: Set<string>, knownParts: Set<string>, props: BaseProps<any>, data: unknown, memo: DevMemo): void {
  if (!memo.warnedBoth && props.data !== undefined && props.defaultData !== undefined) {
    memo.warnedBoth = true;
    warn(`${name}: both data and defaultData are set; data wins. Pass data (with onDataChange) or defaultData, not both.`);
  }
  for (const key of Object.keys(props.labels ?? {})) {
    if (!knownLabels.has(key)) warn(`${name}: unknown label "${key}". Known: ${[...knownLabels].join(", ")}.`);
  }
  for (const key of Object.keys(props.classNames ?? {})) {
    if (!knownParts.has(key)) warn(`${name}: unknown part "${key}" in classNames. Parts: ${[...knownParts].join(", ")}.`);
  }
  const schema = schemaRegistry.get(name);
  if (schema && data !== undefined && data !== memo.lastChecked && viewKind(props.state) === "ready") {
    memo.lastChecked = data;
    for (const issue of validateSchema(schema, data)) warn(`${name}: ${issue.path} ${issue.message}`);
  }
}
