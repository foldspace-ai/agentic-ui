/**
 * In the page (page.addInitScript): window.lines(range) is how many lines a text is on. Two pieces are on one line when
 * the middle of one is within the other, not when their tops are the same: in a right-to-left number the sign and the
 * digits are pieces of their own. Firefox also gives the invisible direction marks a piece: 0px wide, on the baseline.
 */
export const countLines = () => {
  (window as any).lines = (range: Range) => {
    const lines: DOMRect[] = [];
    for (const r of range.getClientRects()) {
      const middle = r.top + r.height / 2;
      if (r.width && !lines.some((l) => l.top < middle && middle < l.bottom)) lines.push(r);
    }
    return lines.length;
  };
};
