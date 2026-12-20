// How much room the numbers need, without measuring: CSS does the rest with the font's own "0" (the ch unit).

/**
 * A text's width in "0"s, at the wide end of common fonts. The first rule that matches a character counts.
 * Escapes, not the characters: a bundler keeps a regex as written, and a page without a charset would misread it.
 */
const width = (text: string) => {
  let sum = 0;
  for (const c of text) {
    sum += /[\p{Cf}\p{Mn}]/u.test(c) ? 0 // direction marks
      : /[-\s.,:;'\u2019/()\u066b\u066c]/.test(c) ? 0.67 // less than half a "0", and a whole one in a monospace font (less the letter spacing)
      : /[%MWmw]/.test(c) ? 1.57
      : c > "\u2e7f" ? 1.77 // Chinese, Japanese, Korean
      : /[\p{Lu}+\u2212\u20aa]/u.test(c) ? 1.17
      : 0.97;
  }
  return sum;
};

/** Text without a digit isn't a number: a long one ends in "…", with the whole text as its title. */
export const isText = (value: string): boolean => !/\p{Nd}/u.test(value);
/** An endless number, too long for a small card at 16px: it takes more than one line. */
export const wraps = (value: string): boolean => width(value) > 20 && !isText(value);

/**
 * The widest number's width in "0"s: every tile takes its size from it. From 10 on it can change how many tiles fit in
 * a row; whole there, so the server's classes (aui-kpi--n10 …) say the same. An endless one: one tile per row, all at 16px.
 */
export const room = (values: string[]): number => {
  const n = Math.max(1, ...values.map((v) => (isText(v) ? 0 : width(v))));
  return n > 20 ? 99 : n > 9.5 ? Math.ceil(n - 0.25) : n; // the widths are on the safe side already
};
