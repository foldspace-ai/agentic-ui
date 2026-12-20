// The words of a part: its English defaults, and what the app or the component gives instead.
import { labelText } from "../core/label.ts";
import type { LabelValue } from "../core/types.ts";

/** Some of a part's words: a string with "{name}" placeholders, or a function (for plurals). */
export type Words<T> = Partial<Record<keyof T, LabelValue>>;

/** word(key, values): one of the part's words with its placeholders filled. */
export const words = <T extends Record<string, LabelValue>>(defaults: T, given?: Words<T>) =>
  (key: keyof T, values: Record<string, unknown> = {}): string => labelText(given?.[key] ?? defaults[key], [values]);
