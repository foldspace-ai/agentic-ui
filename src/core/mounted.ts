// What a component on the page tells startTesting() (src/testing/start.ts). It is on the root itself under a Symbol.for key, so
// one copy of the library finds the components of another: the app's bundle has one, and the page may load a second.
import type { ScreenState } from "./types.ts";

export interface Mounted {
  screen(): ScreenState;
  /** Tells of a control whether its value is secret. */
  secrets(): (el: Element) => boolean;
  title(): unknown;
  testId(): string | undefined;
}

const KEY = Symbol.for("@foldspace_npm/agentic-ui:mounted");
type Root = Element & { [KEY]?: Mounted };

export const markMounted = (root: Element, of: Mounted): void => void ((root as Root)[KEY] = of);
export const mountedAt = (root: Element): Mounted | undefined => (root as Root)[KEY];
