// The name of a control, for a test or an agent that tests the page: the same in every language and look, so nobody has to
// find a button by its words or its classes. startTesting() (src/testing) presses and fills in by these names.

/**
 * What pressing it does. input: changes only what is on the screen. commit: sends or changes something, so a test needs a
 * permission for it. leave: goes to another page.
 */
export type ControlKind = "input" | "commit" | "leave";

export const CONTROL = "data-fs-control", KIND = "data-fs-kind";

/** ("row", "Lead 7", "open") → "row:lead-7:open". Another alphabet's letters go by their number, so two ids in Hebrew stay apart. */
export const controlName = (...parts: unknown[]): string => parts.map((p) => String(p).toLowerCase().replace(/[^\0-\x7f]/gu, (c) => `u${c.codePointAt(0)!.toString(16)}`).replace(/[^a-z0-9_:-]/g, "-")).join(":");

/** The attributes of a control, to spread into h(). A name is unique in its card or canvas. */
export const control = (kind: ControlKind, ...name: unknown[]): Record<string, string> => ({ [CONTROL]: controlName(...name), [KIND]: kind });
