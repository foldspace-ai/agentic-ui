import type { Outcome } from "../../src/core/types.ts";

/**
 * One live example on a component's page: a real case of an app, not a list of props. The page draws it, and writes its
 * code (React, HTML, JavaScript) and its data from `props`, so the code can't say something else than what runs.
 *
 * A component's examples are in site/examples/<its folder in src/components>.ts, which exports `examples`. Three to five, the
 * most typical one first (the overview shows it too), and up to two more of an answer that went wrong (`returns`). A component without that file is shown with its default example.
 */
export interface Example<P> {
  /** In the page's address (#add-seats) and the frame's. Lowercase words and dashes. */
  id: string;
  /** The case, in a few words: "Delete, with a word to type". */
  title: string;
  /** One line: when an app shows this. */
  when: string;
  /** What the user asked, in their words. One short line: it is above the component in the agent's chat. */
  ask: string;
  /** The agent's one line before the component. It fits the data and doesn't repeat what the component already says. */
  say: string;
  /** The component's props as plain JSON: `data`, and what else the case needs (a saved answer, a locale). No functions. */
  props: { data: NonNullable<P extends { data?: infer D } ? D : never> } & Omit<P, "data" | "defaultData" | `on${string}` | "redact">;
  /** What to press to see what the app gets. With it, the place where that shows is on the page from the start. */
  tryIt?: string;
  /**
   * What the app answers, when the example is about that: the server doesn't reply, or only a part went through. Plain JSON:
   * the live example answers with it, and the code on the page returns it. `retry` is the answer to "Try these again",
   * `check` the one to "Check for me".
   *
   * Where the user picks the rows (Checklist), a fixed "5 of 7" is wrong after one more tick. Give the rows that `fails`
   * instead: the answer is worked out from the rows that were sent, and a second try goes through.
   */
  returns?: { submit: Exclude<Outcome, void>; retry?: Exclude<Outcome, void>; check?: Exclude<Outcome, void> } | { fails: { id: string; label: string; reason: string }[] };
}
